#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod irrigation;

fn main() {
    tauri::Builder::default()
        .setup(|app| {
            irrigation::start(app.handle().clone());
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![irrigation::irrigation_command])
        .run(tauri::generate_context!())
        .expect("error while running Plantify Admin");
}