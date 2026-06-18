mod commands;
mod core;
mod db;
mod shortcuts;
mod tray;

use db::AppState;
use tauri::Manager;

pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_nspanel::init())
        .setup(|app| {
            let state = AppState::new(app.handle())?;
            app.manage(state);
            if let Err(error) = commands::window_commands::configure_pet_window(app.handle()) {
                eprintln!("failed to configure pet window: {error}");
            }
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            commands::note_commands::create_note,
            commands::note_commands::list_notes,
            commands::note_commands::get_note,
            commands::note_commands::toggle_favorite,
            commands::note_commands::delete_note,
            commands::note_commands::restore_note,
            commands::search_commands::search_notes,
            commands::settings_commands::get_settings,
            commands::settings_commands::update_settings,
            commands::window_commands::show_main_window,
            commands::window_commands::hide_pet_window,
            commands::window_commands::start_pet_drag,
            commands::window_commands::set_pet_expanded,
            commands::window_commands::exit_app
        ])
        .run(tauri::generate_context!())
        .expect("failed to run black cat inbox");
}
