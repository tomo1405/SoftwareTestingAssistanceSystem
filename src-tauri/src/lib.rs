mod generation;
mod model_server;

use tauri::Manager;
mod testing;

async fn worker<T: Send + 'static>(
    task: impl FnOnce() -> Result<T, String> + Send + 'static,
) -> Result<T, String> {
    tauri::async_runtime::spawn_blocking(task)
        .await
        .map_err(|error| error.to_string())?
}

pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .manage(model_server::ModelServer::default())
        .invoke_handler(tauri::generate_handler![
            generation::discover_sources,
            generation::generate_test,
            generation::suggest_test_path,
            generation::save_test,
            testing::run_tests,
            model_server::model_server_defaults,
            model_server::start_model_server,
            model_server::stop_model_server,
            model_server::model_server_status,
        ])
        .build(tauri::generate_context!())
        .expect("error while building tauri application")
        .run(|app, event| {
            if matches!(event, tauri::RunEvent::Exit) {
                let _ = app.state::<model_server::ModelServer>().stop();
            }
        });
}
