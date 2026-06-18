use crate::core::note_repository::{
    create_note as repo_create_note, delete_note as repo_delete_note, get_note as repo_get_note,
    list_notes as repo_list_notes, restore_note as repo_restore_note,
    toggle_favorite as repo_toggle_favorite, CreateNoteInput, GetNoteInput, ListNotesInput, Note,
};
use crate::db::AppState;
use tauri::State;

#[tauri::command]
pub fn create_note(state: State<'_, AppState>, input: CreateNoteInput) -> Result<Note, String> {
    let mut conn = state.conn.lock().map_err(|error| error.to_string())?;
    repo_create_note(&mut conn, input)
}

#[tauri::command]
pub fn list_notes(state: State<'_, AppState>, input: ListNotesInput) -> Result<Vec<Note>, String> {
    let conn = state.conn.lock().map_err(|error| error.to_string())?;
    repo_list_notes(&conn, input)
}

#[tauri::command]
pub fn get_note(state: State<'_, AppState>, input: GetNoteInput) -> Result<Note, String> {
    let conn = state.conn.lock().map_err(|error| error.to_string())?;
    repo_get_note(&conn, &input.id)
}

#[tauri::command]
pub fn toggle_favorite(state: State<'_, AppState>, input: GetNoteInput) -> Result<Note, String> {
    let conn = state.conn.lock().map_err(|error| error.to_string())?;
    repo_toggle_favorite(&conn, &input.id)
}

#[tauri::command]
pub fn delete_note(state: State<'_, AppState>, input: GetNoteInput) -> Result<(), String> {
    let conn = state.conn.lock().map_err(|error| error.to_string())?;
    repo_delete_note(&conn, &input.id)
}

#[tauri::command]
pub fn restore_note(state: State<'_, AppState>, input: GetNoteInput) -> Result<(), String> {
    let conn = state.conn.lock().map_err(|error| error.to_string())?;
    repo_restore_note(&conn, &input.id)
}
