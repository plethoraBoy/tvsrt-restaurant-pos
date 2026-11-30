pub mod core;

use core::auth::Secrets;
use core::commands::AppState;
use core::db::Database;
use core::logging;
use core::sync::SyncEngine;
use std::sync::Arc;
use tauri::Manager;

pub fn api_base_url() -> String {
    std::env::var("SKYVIEW_API_BASE_URL")
        .ok()
        .or_else(|| option_env!("SKYVIEW_API_BASE_URL").map(str::to_string))
        .unwrap_or_else(|| "https://skyview-all-api.onrender.com/api/v1".into())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .setup(|app| {
            let data_dir = app.path().app_data_dir().map_err(|e| e.to_string())?;
            let log_dir = app.path().app_log_dir().map_err(|e| e.to_string())?;
            logging::init(&log_dir)?;
            let db = Arc::new(Database::open(&data_dir.join("skyview.sqlite"))?);
            let secrets = Arc::new(Secrets);
            let api_base = api_base_url();
            let sync = Arc::new(SyncEngine::new(
                db.clone(),
                secrets.clone(),
                api_base.clone(),
            ));
            tracing::info!(api_base = %api_base, "skyview pos native core ready");
            app.manage(AppState {
                db,
                secrets,
                api_base,
                sync,
            });
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            core::commands::app_get_info,
            core::commands::app_get_startup_config,
            core::commands::app_get_storage_status,
            core::commands::app_open_external,
            core::commands::api_request,
            core::commands::auth_set_tokens,
            core::commands::auth_clear_tokens,
            core::commands::auth_has_tokens,
            core::commands::offline_enqueue,
            core::commands::offline_list,
            core::commands::offline_remove,
            core::commands::offline_clear,
            core::commands::offline_retry,
            core::commands::local_orders,
            core::commands::cache_get,
            core::commands::cache_set,
            core::commands::preferences_get,
            core::commands::preferences_set,
            core::commands::locale_set,
            core::commands::sync_status,
            core::commands::sync_trigger,
            core::commands::network_status,
            core::commands::device_info,
            core::commands::printer_send,
            core::commands::printer_probe,
        ])
        .run(tauri::generate_context!())
        .expect("error while running Skyview POS");
}
