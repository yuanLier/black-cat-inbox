use crate::core::settings::{
    get_settings as repo_get_settings, update_settings as repo_update_settings, AppSettings,
    UpdateSettingsInput,
};
use crate::db::AppState;
use tauri::State;

#[tauri::command]
pub fn get_settings(state: State<'_, AppState>) -> Result<AppSettings, String> {
    let conn = state.conn.lock().map_err(|error| error.to_string())?;
    repo_get_settings(&conn)
}

#[tauri::command]
pub fn update_settings(
    state: State<'_, AppState>,
    input: UpdateSettingsInput,
) -> Result<AppSettings, String> {
    let conn = state.conn.lock().map_err(|error| error.to_string())?;
    repo_update_settings(&conn, input)
}
