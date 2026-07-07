use crate::core::note_repository::{
    create_note as repo_create_note, delete_note as repo_delete_note, get_note as repo_get_note,
    list_notes as repo_list_notes, purge_trash as repo_purge_trash,
    restore_note as repo_restore_note, toggle_favorite as repo_toggle_favorite, CreateNoteInput,
    GetNoteInput, ListNotesInput, Note, UpdateNoteTextInput,
};
use crate::db::AppState;
use tauri::{AppHandle, Emitter, State};

pub(crate) const NOTES_CHANGED_EVENT: &str = "notes-changed";

pub(crate) fn emit_notes_changed(app: &AppHandle) {
    if let Err(error) = app.emit(NOTES_CHANGED_EVENT, ()) {
        eprintln!("failed to emit notes changed event: {error}");
    }
}

#[tauri::command]
pub fn create_note(
    app: AppHandle,
    state: State<'_, AppState>,
    input: CreateNoteInput,
) -> Result<Note, String> {
    let note = {
        let mut conn = state.conn.lock().map_err(|error| error.to_string())?;
        repo_create_note(&mut conn, input)?
    };
    emit_notes_changed(&app);
    Ok(note)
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
pub fn update_note_text(
    app: AppHandle,
    state: State<'_, AppState>,
    input: UpdateNoteTextInput,
) -> Result<Note, String> {
    let note = {
        let mut conn = state.conn.lock().map_err(|error| error.to_string())?;
        crate::core::note_repository::update_note_text(&mut conn, input)?
    };
    emit_notes_changed(&app);
    Ok(note)
}

#[tauri::command]
pub fn toggle_favorite(
    app: AppHandle,
    state: State<'_, AppState>,
    input: GetNoteInput,
) -> Result<Note, String> {
    let note = {
        let conn = state.conn.lock().map_err(|error| error.to_string())?;
        repo_toggle_favorite(&conn, &input.id)?
    };
    emit_notes_changed(&app);
    Ok(note)
}

#[tauri::command]
pub fn delete_note(
    app: AppHandle,
    state: State<'_, AppState>,
    input: GetNoteInput,
) -> Result<(), String> {
    {
        let conn = state.conn.lock().map_err(|error| error.to_string())?;
        repo_delete_note(&conn, &input.id)?;
    }
    emit_notes_changed(&app);
    Ok(())
}

#[tauri::command]
pub fn restore_note(
    app: AppHandle,
    state: State<'_, AppState>,
    input: GetNoteInput,
) -> Result<(), String> {
    {
        let conn = state.conn.lock().map_err(|error| error.to_string())?;
        repo_restore_note(&conn, &input.id)?;
    }
    emit_notes_changed(&app);
    Ok(())
}

#[tauri::command]
pub fn purge_trash(app: AppHandle, state: State<'_, AppState>) -> Result<usize, String> {
    let purged = {
        let mut conn = state.conn.lock().map_err(|error| error.to_string())?;
        repo_purge_trash(&mut conn)?
    };
    emit_notes_changed(&app);
    Ok(purged)
}
