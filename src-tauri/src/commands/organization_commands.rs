use crate::commands::note_commands::emit_notes_changed;
use crate::core::note_repository::Note;
use crate::core::tag_repository::{
    add_tag_to_note as repo_add_tag_to_note, count_untagged_notes as repo_count_untagged_notes,
    create_and_add_tag_to_note as repo_create_and_add_tag_to_note, create_tag as repo_create_tag,
    delete_tags as repo_delete_tags, list_notes_by_tag as repo_list_notes_by_tag,
    list_tags as repo_list_tags, list_untagged_notes as repo_list_untagged_notes,
    remove_tag_from_note as repo_remove_tag_from_note, rename_tag as repo_rename_tag, Tag,
    TagWithCount,
};
use crate::core::topic_repository::{
    clear_note_topic as repo_clear_note_topic,
    count_unclassified_notes as repo_count_unclassified_notes,
    create_and_set_note_topic as repo_create_and_set_note_topic, create_topic as repo_create_topic,
    delete_topics as repo_delete_topics, list_notes_by_topic as repo_list_notes_by_topic,
    list_topics as repo_list_topics, list_unclassified_notes as repo_list_unclassified_notes,
    rename_topic as repo_rename_topic, set_note_topic as repo_set_note_topic, Topic,
    TopicWithCount,
};
use crate::db::AppState;
use serde::Deserialize;
use tauri::{AppHandle, State};

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct NameInput {
    pub name: String,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct IdInput {
    pub id: String,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct IdNameInput {
    pub id: String,
    pub name: String,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct IdsInput {
    pub ids: Vec<String>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct NoteTagInput {
    pub note_id: String,
    pub tag_id: String,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct NoteNameInput {
    pub note_id: String,
    pub name: String,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct NoteTopicInput {
    pub note_id: String,
    pub topic_id: Option<String>,
}

#[tauri::command]
pub fn list_tags(state: State<'_, AppState>) -> Result<Vec<TagWithCount>, String> {
    let conn = state.conn.lock().map_err(|error| error.to_string())?;
    repo_list_tags(&conn)
}

#[tauri::command]
pub fn create_tag(
    app: AppHandle,
    state: State<'_, AppState>,
    input: NameInput,
) -> Result<Tag, String> {
    let tag = {
        let conn = state.conn.lock().map_err(|error| error.to_string())?;
        repo_create_tag(&conn, &input.name)?
    };
    emit_notes_changed(&app);
    Ok(tag)
}

#[tauri::command]
pub fn rename_tag(
    app: AppHandle,
    state: State<'_, AppState>,
    input: IdNameInput,
) -> Result<Tag, String> {
    let tag = {
        let conn = state.conn.lock().map_err(|error| error.to_string())?;
        repo_rename_tag(&conn, &input.id, &input.name)?
    };
    emit_notes_changed(&app);
    Ok(tag)
}

#[tauri::command]
pub fn delete_tags(
    app: AppHandle,
    state: State<'_, AppState>,
    input: IdsInput,
) -> Result<usize, String> {
    let deleted = {
        let mut conn = state.conn.lock().map_err(|error| error.to_string())?;
        repo_delete_tags(&mut conn, &input.ids)?
    };
    emit_notes_changed(&app);
    Ok(deleted)
}

#[tauri::command]
pub fn add_tag_to_note(
    app: AppHandle,
    state: State<'_, AppState>,
    input: NoteTagInput,
) -> Result<(), String> {
    {
        let mut conn = state.conn.lock().map_err(|error| error.to_string())?;
        repo_add_tag_to_note(&mut conn, &input.note_id, &input.tag_id)?;
    }
    emit_notes_changed(&app);
    Ok(())
}

#[tauri::command]
pub fn create_and_add_tag_to_note(
    app: AppHandle,
    state: State<'_, AppState>,
    input: NoteNameInput,
) -> Result<Tag, String> {
    let tag = {
        let mut conn = state.conn.lock().map_err(|error| error.to_string())?;
        repo_create_and_add_tag_to_note(&mut conn, &input.note_id, &input.name)?
    };
    emit_notes_changed(&app);
    Ok(tag)
}

#[tauri::command]
pub fn remove_tag_from_note(
    app: AppHandle,
    state: State<'_, AppState>,
    input: NoteTagInput,
) -> Result<(), String> {
    {
        let mut conn = state.conn.lock().map_err(|error| error.to_string())?;
        repo_remove_tag_from_note(&mut conn, &input.note_id, &input.tag_id)?;
    }
    emit_notes_changed(&app);
    Ok(())
}

#[tauri::command]
pub fn list_notes_by_tag(state: State<'_, AppState>, input: IdInput) -> Result<Vec<Note>, String> {
    let conn = state.conn.lock().map_err(|error| error.to_string())?;
    repo_list_notes_by_tag(&conn, &input.id)
}

#[tauri::command]
pub fn list_untagged_notes(state: State<'_, AppState>) -> Result<Vec<Note>, String> {
    let conn = state.conn.lock().map_err(|error| error.to_string())?;
    repo_list_untagged_notes(&conn)
}

#[tauri::command]
pub fn count_untagged_notes(state: State<'_, AppState>) -> Result<i64, String> {
    let conn = state.conn.lock().map_err(|error| error.to_string())?;
    repo_count_untagged_notes(&conn)
}

#[tauri::command]
pub fn list_topics(state: State<'_, AppState>) -> Result<Vec<TopicWithCount>, String> {
    let conn = state.conn.lock().map_err(|error| error.to_string())?;
    repo_list_topics(&conn)
}

#[tauri::command]
pub fn create_topic(
    app: AppHandle,
    state: State<'_, AppState>,
    input: NameInput,
) -> Result<Topic, String> {
    let topic = {
        let conn = state.conn.lock().map_err(|error| error.to_string())?;
        repo_create_topic(&conn, &input.name)?
    };
    emit_notes_changed(&app);
    Ok(topic)
}

#[tauri::command]
pub fn rename_topic(
    app: AppHandle,
    state: State<'_, AppState>,
    input: IdNameInput,
) -> Result<Topic, String> {
    let topic = {
        let conn = state.conn.lock().map_err(|error| error.to_string())?;
        repo_rename_topic(&conn, &input.id, &input.name)?
    };
    emit_notes_changed(&app);
    Ok(topic)
}

#[tauri::command]
pub fn delete_topics(
    app: AppHandle,
    state: State<'_, AppState>,
    input: IdsInput,
) -> Result<usize, String> {
    let deleted = {
        let mut conn = state.conn.lock().map_err(|error| error.to_string())?;
        repo_delete_topics(&mut conn, &input.ids)?
    };
    emit_notes_changed(&app);
    Ok(deleted)
}

#[tauri::command]
pub fn set_note_topic(
    app: AppHandle,
    state: State<'_, AppState>,
    input: NoteTopicInput,
) -> Result<(), String> {
    {
        let mut conn = state.conn.lock().map_err(|error| error.to_string())?;
        repo_set_note_topic(&mut conn, &input.note_id, input.topic_id.as_deref())?;
    }
    emit_notes_changed(&app);
    Ok(())
}

#[tauri::command]
pub fn create_and_set_note_topic(
    app: AppHandle,
    state: State<'_, AppState>,
    input: NoteNameInput,
) -> Result<Topic, String> {
    let topic = {
        let mut conn = state.conn.lock().map_err(|error| error.to_string())?;
        repo_create_and_set_note_topic(&mut conn, &input.note_id, &input.name)?
    };
    emit_notes_changed(&app);
    Ok(topic)
}

#[tauri::command]
pub fn clear_note_topic(
    app: AppHandle,
    state: State<'_, AppState>,
    input: IdInput,
) -> Result<(), String> {
    {
        let mut conn = state.conn.lock().map_err(|error| error.to_string())?;
        repo_clear_note_topic(&mut conn, &input.id)?;
    }
    emit_notes_changed(&app);
    Ok(())
}

#[tauri::command]
pub fn list_notes_by_topic(
    state: State<'_, AppState>,
    input: IdInput,
) -> Result<Vec<Note>, String> {
    let conn = state.conn.lock().map_err(|error| error.to_string())?;
    repo_list_notes_by_topic(&conn, &input.id)
}

#[tauri::command]
pub fn list_unclassified_notes(state: State<'_, AppState>) -> Result<Vec<Note>, String> {
    let conn = state.conn.lock().map_err(|error| error.to_string())?;
    repo_list_unclassified_notes(&conn)
}

#[tauri::command]
pub fn count_unclassified_notes(state: State<'_, AppState>) -> Result<i64, String> {
    let conn = state.conn.lock().map_err(|error| error.to_string())?;
    repo_count_unclassified_notes(&conn)
}
