use std::fs;
use std::path::{Path, PathBuf};
use std::sync::OnceLock;
use tracing_subscriber::fmt::writer::MakeWriterExt;
use tracing_subscriber::layer::SubscriberExt;
use tracing_subscriber::util::SubscriberInitExt;

static LOG_PATH: OnceLock<PathBuf> = OnceLock::new();

pub fn init(directory: &Path) -> Result<PathBuf, String> {
    fs::create_dir_all(directory).map_err(|e| format!("create log dir: {e}"))?;
    let file = directory.join("skyview-pos.log");
    let writer = tracing_appender::rolling::never(directory, "skyview-pos.log")
        .with_max_level(tracing::Level::TRACE);
    if LOG_PATH.set(file.clone()).is_ok() {
        tracing_subscriber::registry()
            .with(
                tracing_subscriber::fmt::layer()
                    .with_writer(writer)
                    .with_ansi(false),
            )
            .init();
    }
    Ok(file)
}

pub fn log_path() -> PathBuf {
    LOG_PATH.get().cloned().unwrap_or_default()
}
