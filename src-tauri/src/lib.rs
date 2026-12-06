mod generation;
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
        .invoke_handler(tauri::generate_handler![
            generation::discover_sources,
            generation::generate_test,
            generation::suggest_test_path,
            generation::save_test,
            testing::run_tests,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
