use chrono::Utc;
use rusqlite::{params, Connection, OptionalExtension};
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::Mutex;
use uuid::Uuid;

const MIGRATION: &str = include_str!("../../migrations/001_offline.sql");

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Operation {
    pub id: String,
    pub kind: String,
    pub method: String,
    pub path: String,
    pub payload: serde_json::Value,
    pub idempotency_key: String,
    pub status: String,
    pub attempts: i64,
    pub last_error: Option<String>,
    pub created_at: String,
    pub next_attempt_at: String,
    pub confirmed_at: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default, PartialEq, Eq)]
pub struct SyncCounts {
    pub pending: i64,
    pub synced: i64,
    pub failed: i64,
    pub conflicts: i64,
}

#[derive(Debug, Clone)]
pub struct NewOperation {
    pub kind: String,
    pub method: String,
    pub path: String,
    pub payload: serde_json::Value,
    pub idempotency_key: Option<String>,
}

pub struct Database {
    conn: Mutex<Connection>,
}

impl Database {
    pub fn open(path: &Path) -> Result<Self, String> {
        if let Some(parent) = path.parent() {
            fs::create_dir_all(parent).map_err(|e| format!("create data dir: {e}"))?;
        }
        let conn = Connection::open(path).map_err(|e| format!("open database: {e}"))?;
        conn.execute_batch(
            "PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000; PRAGMA foreign_keys=ON;",
        )
        .map_err(|e| format!("configure database: {e}"))?;
        conn.execute_batch(MIGRATION)
            .map_err(|e| format!("migrate database: {e}"))?;
        Ok(Self {
            conn: Mutex::new(conn),
        })
    }

    pub fn path(&self) -> PathBuf {
        PathBuf::from(self.conn.lock().unwrap().path().unwrap_or_default())
    }

    pub fn enqueue(&self, input: NewOperation) -> Result<Operation, String> {
        let mut conn = self.conn.lock().unwrap();
        let tx = conn
            .transaction()
            .map_err(|e| format!("transaction: {e}"))?;
        let op = insert_operation(&tx, input)?;
        tx.commit().map_err(|e| format!("commit: {e}"))?;
        Ok(op)
    }

    /// Order creation and its outbox row commit together; a crash cannot leave one without the other.
    pub fn enqueue_order(&self, input: NewOperation, local_id: &str) -> Result<Operation, String> {
        let mut conn = self.conn.lock().unwrap();
        let tx = conn
            .transaction()
            .map_err(|e| format!("transaction: {e}"))?;
        let op = insert_operation(&tx, input)?;
        tx.execute(
            "INSERT INTO local_orders (id, payload, status, created_at) VALUES (?1, ?2, 'pending', ?3)",
            params![local_id, op.payload.to_string(), op.created_at],
        )
        .map_err(|e| format!("insert local order: {e}"))?;
        tx.commit().map_err(|e| format!("commit: {e}"))?;
        Ok(op)
    }

    pub fn mark_order_confirmed(&self, local_id: &str) -> Result<(), String> {
        let conn = self.conn.lock().unwrap();
        conn.execute(
            "UPDATE local_orders SET status='synced', confirmed_at=?1 WHERE id=?2",
            params![Utc::now().to_rfc3339(), local_id],
        )
        .map_err(|e| format!("confirm order: {e}"))?;
        Ok(())
    }

    pub fn local_orders(&self) -> Result<Vec<serde_json::Value>, String> {
        let conn = self.conn.lock().unwrap();
        let mut stmt = conn
            .prepare("SELECT id, payload, status, created_at, confirmed_at FROM local_orders ORDER BY created_at DESC LIMIT 200")
            .map_err(|e| format!("prepare: {e}"))?;
        let rows = stmt
            .query_map([], |row| {
                Ok(serde_json::json!({
                    "id": row.get::<_, String>(0)?,
                    "payload": serde_json::from_str::<serde_json::Value>(&row.get::<_, String>(1)?).unwrap_or_default(),
                    "status": row.get::<_, String>(2)?,
                    "createdAt": row.get::<_, String>(3)?,
                    "confirmedAt": row.get::<_, Option<String>>(4)?,
                }))
            })
            .map_err(|e| format!("query: {e}"))?;
        rows.collect::<Result<Vec<_>, _>>()
            .map_err(|e| format!("rows: {e}"))
    }

    pub fn pending(&self, limit: i64) -> Result<Vec<Operation>, String> {
        let conn = self.conn.lock().unwrap();
        let mut stmt = conn
            .prepare(
                "SELECT id, kind, method, path, payload, idempotency_key, status, attempts,
                        last_error, created_at, next_attempt_at, confirmed_at
                 FROM offline_operations
                 WHERE status IN ('pending','retry')
                   AND next_attempt_at <= ?1
                 ORDER BY created_at ASC LIMIT ?2",
            )
            .map_err(|e| format!("prepare: {e}"))?;
        let now = Utc::now().to_rfc3339();
        let rows = stmt
            .query_map(params![now, limit], map_operation)
            .map_err(|e| format!("query: {e}"))?;
        rows.collect::<Result<Vec<_>, _>>()
            .map_err(|e| format!("rows: {e}"))
    }

    pub fn list(&self, limit: i64) -> Result<Vec<Operation>, String> {
        let conn = self.conn.lock().unwrap();
        let mut stmt = conn
            .prepare(
                "SELECT id, kind, method, path, payload, idempotency_key, status, attempts,
                        last_error, created_at, next_attempt_at, confirmed_at
                 FROM offline_operations ORDER BY created_at DESC LIMIT ?1",
            )
            .map_err(|e| format!("prepare: {e}"))?;
        let rows = stmt
            .query_map(params![limit], map_operation)
            .map_err(|e| format!("query: {e}"))?;
        rows.collect::<Result<Vec<_>, _>>()
            .map_err(|e| format!("rows: {e}"))
    }

    pub fn resolve(
        &self,
        id: &str,
        status: &str,
        error: Option<&str>,
        retry_at: Option<String>,
    ) -> Result<(), String> {
        let conn = self.conn.lock().unwrap();
        let confirmed = if status == "synced" {
            Some(Utc::now().to_rfc3339())
        } else {
            None
        };
        conn.execute(
            "UPDATE offline_operations SET status=?1, last_error=?2, attempts=attempts+1,
                    next_attempt_at=COALESCE(?3, next_attempt_at), confirmed_at=COALESCE(?4, confirmed_at)
             WHERE id=?5",
            params![status, error, retry_at, confirmed, id],
        )
        .map_err(|e| format!("resolve: {e}"))?;
        Ok(())
    }

    pub fn counts(&self) -> Result<SyncCounts, String> {
        let conn = self.conn.lock().unwrap();
        let mut stmt = conn
            .prepare("SELECT status, COUNT(*) FROM offline_operations GROUP BY status")
            .map_err(|e| format!("prepare: {e}"))?;
        let rows = stmt
            .query_map([], |row| {
                Ok((row.get::<_, String>(0)?, row.get::<_, i64>(1)?))
            })
            .map_err(|e| format!("query: {e}"))?;
        let mut counts = SyncCounts::default();
        for row in rows {
            let (status, count) = row.map_err(|e| format!("row: {e}"))?;
            match status.as_str() {
                "pending" | "retry" => counts.pending += count,
                "synced" => counts.synced += count,
                "conflict" => counts.conflicts += count,
                "failed" => counts.failed += count,
                _ => {}
            }
        }
        Ok(counts)
    }

    pub fn remove(&self, id: &str) -> Result<(), String> {
        let conn = self.conn.lock().unwrap();
        conn.execute("DELETE FROM offline_operations WHERE id=?1", params![id])
            .map_err(|e| format!("remove operation: {e}"))?;
        Ok(())
    }

    pub fn clear(&self) -> Result<(), String> {
        let conn = self.conn.lock().unwrap();
        conn.execute_batch("DELETE FROM offline_operations; DELETE FROM local_orders;")
            .map_err(|e| format!("clear offline data: {e}"))?;
        Ok(())
    }

    pub fn retry(&self, id: Option<&str>) -> Result<(), String> {
        let conn = self.conn.lock().unwrap();
        match id {
            Some(id) => conn.execute(
                "UPDATE offline_operations SET status='pending', next_attempt_at=?1 WHERE id=?2",
                params![Utc::now().to_rfc3339(), id],
            ),
            None => conn.execute(
                "UPDATE offline_operations SET status='pending', next_attempt_at=?1 WHERE status IN ('retry','failed')",
                params![Utc::now().to_rfc3339()],
            ),
        }
        .map_err(|e| format!("retry: {e}"))?;
        Ok(())
    }

    pub fn state_get(&self, key: &str) -> Result<Option<String>, String> {
        let conn = self.conn.lock().unwrap();
        conn.query_row(
            "SELECT value FROM app_state WHERE key=?1",
            params![key],
            |row| row.get(0),
        )
        .optional()
        .map_err(|e| format!("get state: {e}"))
    }

    pub fn state_set(&self, key: &str, value: &str) -> Result<(), String> {
        let conn = self.conn.lock().unwrap();
        conn.execute(
            "INSERT INTO app_state (key, value, updated_at) VALUES (?1, ?2, ?3)
             ON CONFLICT(key) DO UPDATE SET value=excluded.value, updated_at=excluded.updated_at",
            params![key, value, Utc::now().to_rfc3339()],
        )
        .map_err(|e| format!("set state: {e}"))?;
        Ok(())
    }
}

fn insert_operation(conn: &Connection, input: NewOperation) -> Result<Operation, String> {
    let now = Utc::now().to_rfc3339();
    let id = Uuid::new_v4().to_string();
    let key = input
        .idempotency_key
        .unwrap_or_else(|| Uuid::new_v4().to_string());
    let payload = input.payload.to_string();
    let hash = hex::encode(Sha256::digest(payload.as_bytes()));
    conn.execute(
        "INSERT INTO offline_operations
            (id, kind, method, path, payload, idempotency_key, payload_hash, status,
             attempts, created_at, next_attempt_at)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, 'pending', 0, ?8, ?8)",
        params![
            id,
            input.kind,
            input.method,
            input.path,
            payload,
            key,
            hash,
            now
        ],
    )
    .map_err(|e| {
        if e.to_string().contains("UNIQUE constraint failed") {
            "duplicate operation: identical request is already queued".to_string()
        } else {
            format!("insert operation: {e}")
        }
    })?;
    Ok(Operation {
        id,
        kind: input.kind,
        method: input.method,
        path: input.path,
        payload: serde_json::from_str(&payload).unwrap_or_default(),
        idempotency_key: key,
        status: "pending".into(),
        attempts: 0,
        last_error: None,
        created_at: now.clone(),
        next_attempt_at: now,
        confirmed_at: None,
    })
}

fn map_operation(row: &rusqlite::Row<'_>) -> rusqlite::Result<Operation> {
    Ok(Operation {
        id: row.get(0)?,
        kind: row.get(1)?,
        method: row.get(2)?,
        path: row.get(3)?,
        payload: serde_json::from_str::<serde_json::Value>(&row.get::<_, String>(4)?)
            .unwrap_or_default(),
        idempotency_key: row.get(5)?,
        status: row.get(6)?,
        attempts: row.get(7)?,
        last_error: row.get(8)?,
        created_at: row.get(9)?,
        next_attempt_at: row.get(10)?,
        confirmed_at: row.get(11)?,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    fn db() -> Database {
        Database::open(Path::new(&format!(
            "{}/db-{}.sqlite",
            std::env::temp_dir().display(),
            Uuid::new_v4()
        )))
        .unwrap()
    }

    fn op(kind: &str, payload: &str) -> NewOperation {
        NewOperation {
            kind: kind.into(),
            method: "POST".into(),
            path: "/api/v1/orders".into(),
            payload: serde_json::from_str(payload).unwrap(),
            idempotency_key: None,
        }
    }

    #[test]
    fn enqueue_assigns_idempotency_key_and_counts_pending() {
        let db = db();
        let created = db.enqueue(op("order", r#"{"total":100}"#)).unwrap();
        assert!(!created.idempotency_key.is_empty());
        assert_eq!(created.status, "pending");
        assert_eq!(db.counts().unwrap().pending, 1);
    }

    #[test]
    fn duplicate_payload_cannot_be_enqueued_twice() {
        let db = db();
        db.enqueue(op("order", r#"{"total":100}"#)).unwrap();
        let second = db.enqueue(op("order", r#"{"total":100}"#));
        assert!(second.is_err());
        assert_eq!(db.counts().unwrap().pending, 1);
    }

    #[test]
    fn enqueue_order_is_transactional() {
        let db = db();
        let created = db
            .enqueue_order(op("order", r#"{"id":"o1"}"#), "o1")
            .unwrap();
        db.mark_order_confirmed("o1").unwrap();
        assert_eq!(db.local_orders().unwrap()[0]["status"], "synced");
        assert_eq!(db.list(10).unwrap()[0].id, created.id);
    }

    #[test]
    fn resolve_marks_synced_only_when_called_with_synced() {
        let db = db();
        let created = db.enqueue(op("order", r#"{"total":1}"#)).unwrap();
        db.resolve(
            &created.id,
            "retry",
            Some("offline"),
            Some(Utc::now().to_rfc3339()),
        )
        .unwrap();
        let counts = db.counts().unwrap();
        assert_eq!(counts.pending, 1);
        assert_eq!(counts.synced, 0);
        db.resolve(&created.id, "synced", None, None).unwrap();
        assert_eq!(db.counts().unwrap().synced, 1);
    }
}
