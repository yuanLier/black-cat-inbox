use chrono::{Duration, Utc};
use rusqlite::{params, Connection, OptionalExtension, Row};
use serde::{Deserialize, Serialize};
use uuid::Uuid;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Note {
    pub id: String,
    pub created_at: String,
    pub updated_at: String,
    pub raw_text: String,
    pub source: NoteSource,
    pub is_favorite: bool,
    pub is_deleted: bool,
    pub digest_status: DigestStatus,
    pub summary: Option<String>,
    pub tags: Option<Vec<String>>,
    pub category: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum NoteSource {
    QuickCapture,
    BackendNewNote,
}

impl NoteSource {
    fn as_str(&self) -> &'static str {
        match self {
            Self::QuickCapture => "quick_capture",
            Self::BackendNewNote => "backend_new_note",
        }
    }

    fn from_str(value: &str) -> Self {
        match value {
            "backend_new_note" => Self::BackendNewNote,
            _ => Self::QuickCapture,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum DigestStatus {
    Undigested,
    Digesting,
    Digested,
    DigestFailed,
}

impl DigestStatus {
    fn as_str(&self) -> &'static str {
        match self {
            Self::Undigested => "undigested",
            Self::Digesting => "digesting",
            Self::Digested => "digested",
            Self::DigestFailed => "digest_failed",
        }
    }

    fn from_str(value: &str) -> Self {
        match value {
            "digesting" => Self::Digesting,
            "digested" => Self::Digested,
            "digest_failed" => Self::DigestFailed,
            _ => Self::Undigested,
        }
    }
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CreateNoteInput {
    pub raw_text: String,
    pub source: Option<NoteSource>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ListNotesInput {
    pub filter: Option<NoteFilter>,
    pub limit: Option<i64>,
    pub offset: Option<i64>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct GetNoteInput {
    pub id: String,
}

#[derive(Debug, Clone, Copy, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum NoteFilter {
    All,
    Today,
    Week,
    Favorite,
    Trash,
}

pub fn create_note(conn: &mut Connection, input: CreateNoteInput) -> Result<Note, String> {
    let raw_text = input.raw_text.trim();
    if raw_text.is_empty() {
        return Err("输入不能为空哦。".to_string());
    }

    let now = Utc::now().to_rfc3339();
    let id = Uuid::new_v4().to_string();
    let source = input.source.unwrap_or(NoteSource::QuickCapture);
    let digest_status = DigestStatus::Undigested;
    let tx = conn.transaction().map_err(|error| error.to_string())?;

    tx.execute(
        "INSERT INTO notes (id, created_at, updated_at, raw_text, source, digest_status)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6)",
        params![id, now, now, raw_text, source.as_str(), digest_status.as_str()],
    )
    .map_err(|error| error.to_string())?;

    upsert_fts(&tx, &id, raw_text, None, None, None)?;
    tx.commit().map_err(|error| error.to_string())?;

    get_note(conn, &id)
}

pub fn list_notes(conn: &Connection, input: ListNotesInput) -> Result<Vec<Note>, String> {
    let filter = input.filter.unwrap_or(NoteFilter::All);
    let limit = input.limit.unwrap_or(200).clamp(1, 500);
    let offset = input.offset.unwrap_or(0).max(0);

    let now = Utc::now();
    let today = now.date_naive().and_hms_opt(0, 0, 0).unwrap().and_utc().to_rfc3339();
    let week = (now - Duration::days(7)).to_rfc3339();

    let (where_sql, cutoff) = match filter {
        NoteFilter::All => ("is_deleted = 0", None),
        NoteFilter::Today => ("is_deleted = 0 AND created_at >= ?3", Some(today)),
        NoteFilter::Week => ("is_deleted = 0 AND created_at >= ?3", Some(week)),
        NoteFilter::Favorite => ("is_deleted = 0 AND is_favorite = 1", None),
        NoteFilter::Trash => ("is_deleted = 1", None),
    };

    let sql = format!(
        "SELECT * FROM notes WHERE {} ORDER BY created_at DESC LIMIT ?1 OFFSET ?2",
        where_sql
    );

    let mut stmt = conn.prepare(&sql).map_err(|error| error.to_string())?;
    let notes = if let Some(cutoff) = cutoff {
        stmt.query_map(params![limit, offset, cutoff], map_note)
            .map_err(|error| error.to_string())?
            .collect::<Result<Vec<_>, _>>()
            .map_err(|error| error.to_string())?
    } else {
        stmt.query_map(params![limit, offset], map_note)
            .map_err(|error| error.to_string())?
            .collect::<Result<Vec<_>, _>>()
            .map_err(|error| error.to_string())?
    };

    Ok(notes)
}

pub fn get_note(conn: &Connection, id: &str) -> Result<Note, String> {
    conn.query_row("SELECT * FROM notes WHERE id = ?1", params![id], map_note)
        .optional()
        .map_err(|error| error.to_string())?
        .ok_or_else(|| "纸条不存在。".to_string())
}

pub fn toggle_favorite(conn: &Connection, id: &str) -> Result<Note, String> {
    let now = Utc::now().to_rfc3339();
    conn.execute(
        "UPDATE notes
         SET is_favorite = CASE is_favorite WHEN 1 THEN 0 ELSE 1 END, updated_at = ?2
         WHERE id = ?1",
        params![id, now],
    )
    .map_err(|error| error.to_string())?;
    get_note(conn, id)
}

pub fn delete_note(conn: &Connection, id: &str) -> Result<(), String> {
    set_deleted(conn, id, true)
}

pub fn restore_note(conn: &Connection, id: &str) -> Result<(), String> {
    set_deleted(conn, id, false)
}

fn set_deleted(conn: &Connection, id: &str, is_deleted: bool) -> Result<(), String> {
    let now = Utc::now().to_rfc3339();
    let affected = conn
        .execute(
            "UPDATE notes SET is_deleted = ?2, updated_at = ?3 WHERE id = ?1",
            params![id, is_deleted as i32, now],
        )
        .map_err(|error| error.to_string())?;

    if affected == 0 {
        return Err("纸条不存在。".to_string());
    }

    Ok(())
}

fn upsert_fts(
    conn: &Connection,
    note_id: &str,
    raw_text: &str,
    summary: Option<&str>,
    tags: Option<&str>,
    category: Option<&str>,
) -> Result<(), String> {
    conn.execute("DELETE FROM notes_fts WHERE note_id = ?1", params![note_id])
        .map_err(|error| error.to_string())?;
    conn.execute(
        "INSERT INTO notes_fts (note_id, raw_text, summary, tags, category)
         VALUES (?1, ?2, ?3, ?4, ?5)",
        params![note_id, raw_text, summary, tags, category],
    )
    .map_err(|error| error.to_string())?;
    Ok(())
}

fn map_note(row: &Row<'_>) -> rusqlite::Result<Note> {
    let tags_json: Option<String> = row.get("tags")?;
    let tags = tags_json.and_then(|value| serde_json::from_str::<Vec<String>>(&value).ok());
    let source: String = row.get("source")?;
    let digest_status: String = row.get("digest_status")?;

    Ok(Note {
        id: row.get("id")?,
        created_at: row.get("created_at")?,
        updated_at: row.get("updated_at")?,
        raw_text: row.get("raw_text")?,
        source: NoteSource::from_str(&source),
        is_favorite: row.get::<_, i64>("is_favorite")? == 1,
        is_deleted: row.get::<_, i64>("is_deleted")? == 1,
        digest_status: DigestStatus::from_str(&digest_status),
        summary: row.get("summary")?,
        tags,
        category: row.get("category")?,
    })
}

pub(crate) fn map_note_for_search(row: &Row<'_>) -> rusqlite::Result<Note> {
    map_note(row)
}
