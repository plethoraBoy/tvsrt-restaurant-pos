use crate::core::auth::Secrets;
use crate::core::db::{Database, SyncCounts};
use crate::core::http::{client, perform, refresh_access, ApiRequest};
use chrono::{Duration as ChronoDuration, Utc};
use std::sync::Arc;

pub struct SyncEngine {
    pub db: Arc<Database>,
    pub secrets: Arc<Secrets>,
    pub api_base: String,
}

impl SyncEngine {
    pub fn new(db: Arc<Database>, secrets: Arc<Secrets>, api_base: String) -> Self {
        Self {
            db,
            secrets,
            api_base,
        }
    }

    /// Drains due outbox rows. A row becomes `synced` only after a 2xx response.
    pub async fn run_once(&self) -> Result<SyncCounts, String> {
        let pending = self.db.pending(25)?;
        if pending.is_empty() {
            return self.db.counts();
        }
        let http = client(15_000);
        let mut token = self.secrets.access_token();
        for operation in pending {
            let request = ApiRequest {
                method: operation.method.clone(),
                path: operation.path.clone(),
                query: None,
                body: Some(operation.payload.clone()),
                idempotency_key: Some(operation.idempotency_key.clone()),
            };
            let mut response = perform(&http, &self.api_base, &request, token.as_deref()).await;
            if response.status == 401 {
                if let Ok(access) = refresh_access(&http, &self.api_base, &self.secrets).await {
                    token = Some(access);
                    response = perform(&http, &self.api_base, &request, token.as_deref()).await;
                }
            }
            if response.ok {
                self.db.resolve(&operation.id, "synced", None, None)?;
                if operation.kind == "order" {
                    if let Some(id) = operation.payload.get("localId").and_then(|v| v.as_str()) {
                        self.db.mark_order_confirmed(id)?;
                    }
                }
                continue;
            }
            if response.status == 409 {
                let error = response
                    .error
                    .map(|e| e.message)
                    .unwrap_or_else(|| "conflict".to_string());
                self.db
                    .resolve(&operation.id, "conflict", Some(&error), None)?;
                continue;
            }
            if (400..500).contains(&response.status) {
                let error = response
                    .error
                    .map(|e| e.message)
                    .unwrap_or_else(|| "request rejected".to_string());
                self.db.resolve(
                    &operation.id,
                    "failed",
                    Some(&format!("HTTP {}: {}", response.status, error)),
                    None,
                )?;
                continue;
            }
            let error = response
                .error
                .map(|e| e.message)
                .unwrap_or_else(|| format!("HTTP {}", response.status));
            let backoff = backoff_seconds(operation.attempts + 1);
            let retry_at = Utc::now()
                .checked_add_signed(ChronoDuration::seconds(backoff))
                .unwrap_or_else(Utc::now)
                .to_rfc3339();
            self.db
                .resolve(&operation.id, "retry", Some(&error), Some(retry_at))?;
        }
        self.db.counts()
    }
}

fn backoff_seconds(attempts: i64) -> i64 {
    2_i64
        .saturating_pow((attempts + 1).clamp(0, 9) as u32)
        .min(300)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::core::db::NewOperation;
    use std::io::{Read, Write};
    use std::net::TcpListener;

    fn database() -> Arc<Database> {
        Arc::new(
            Database::open(std::path::Path::new(&format!(
                "{}/sync-{}.sqlite",
                std::env::temp_dir().display(),
                uuid::Uuid::new_v4()
            )))
            .unwrap(),
        )
    }

    #[test]
    fn backoff_never_exceeds_five_minutes() {
        assert_eq!(backoff_seconds(0), 2);
        assert_eq!(backoff_seconds(20), 300);
    }

    #[tokio::test]
    async fn operation_is_synced_only_after_server_accepts_it() {
        let listener = TcpListener::bind("127.0.0.1:0").unwrap();
        let port = listener.local_addr().unwrap().port();
        let server = std::thread::spawn(move || {
            let (mut stream, _) = listener.accept().unwrap();
            let mut buffer = [0u8; 4096];
            let _ = stream.read(&mut buffer).unwrap();
            stream
                .write_all(b"HTTP/1.1 201 Created\r\nContent-Length: 2\r\nContent-Type: application/json\r\n\r\n{}")
                .unwrap();
        });
        let db = database();
        db.enqueue(NewOperation {
            kind: "order".into(),
            method: "POST".into(),
            path: "/api/v1/orders".into(),
            payload: serde_json::json!({ "localId": "local-1" }),
            idempotency_key: None,
        })
        .unwrap();
        let engine = SyncEngine::new(
            db.clone(),
            Arc::new(Secrets),
            format!("http://127.0.0.1:{port}"),
        );
        let counts = engine.run_once().await.unwrap();
        server.join().unwrap();
        assert_eq!(counts.synced, 1);
        assert_eq!(counts.pending, 0);
    }
}
