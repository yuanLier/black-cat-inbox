use crate::core::search_engine::{
    search_notes as engine_search_notes, SearchNotesInput, SearchResult,
};
use crate::db::AppState;
use tauri::State;

#[tauri::command]
pub fn search_notes(
    state: State<'_, AppState>,
    input: SearchNotesInput,
) -> Result<Vec<SearchResult>, String> {
    let conn = state.conn.lock().map_err(|error| error.to_string())?;
    engine_search_notes(&conn, input)
}
