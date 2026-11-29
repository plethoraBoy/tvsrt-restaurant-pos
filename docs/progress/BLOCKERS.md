# Blockers — 2026-11-30

| ID | Cause | Evidence | Tried | Needed | Status |
|---|---|---|---|---|---|
| B1 | Supabase CLI not installed | `supabase --version` → command not found | Docker 29.9.3 available, but no local `supabase init/start` | Install CLI or use dev project via env | BLOCKED |
| B2 | No JDK/Gradle | `java --version` → not found | source/typecheck only | JDK 17 + Android SDK | BLOCKED |
| B3 | No local Postgres | repo `.env` DATABASE_URL → `127.0.0.1:5432`; connect timeout | started backend with Supabase URL override | keep override env or fix `.env` | WORKAROUND |
| B4 | Deployed API older than repo | Render still serves previous binary | all new handlers verified locally | redeploy backend service | BLOCKED |
| B5 | Password reset needs email provider | `/auth/password-reset/*` absent; SMTP creds placeholders | none | configured provider | NOT_IMPLEMENTED |
| B6 | Printer/WhatsApp hardware | no device/credentials | source reviewed | hardware + credentials | BLOCKED |
