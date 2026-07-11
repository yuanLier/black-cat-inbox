use chrono::{DateTime, Duration, Local, Utc};
use rusqlite::{params, params_from_iter, Connection, OptionalExtension, Row};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use uuid::Uuid;

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct NoteTag {
    pub id: String,
    pub name: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct NoteTopic {
    pub id: String,
    pub name: String,
}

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
    pub tags: Vec<NoteTag>,
    pub topic: Option<NoteTopic>,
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
#[allow(dead_code)]
pub struct UpdateNoteTextInput {
    pub id: String,
    pub raw_text: String,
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
        params![
            id,
            now,
            now,
            raw_text,
            source.as_str(),
            digest_status.as_str()
        ],
    )
    .map_err(|error| error.to_string())?;

    refresh_note_fts(&tx, &id)?;
    tx.commit().map_err(|error| error.to_string())?;

    get_note(conn, &id)
}

pub fn list_notes(conn: &Connection, input: ListNotesInput) -> Result<Vec<Note>, String> {
    let filter = input.filter.unwrap_or(NoteFilter::All);
    let limit = input.limit.unwrap_or(200).clamp(1, 500);
    let offset = input.offset.unwrap_or(0).max(0);

    let now = Utc::now();
    let today = local_today_start_utc().to_rfc3339();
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
    let mut notes = if let Some(cutoff) = cutoff {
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

    hydrate_notes(conn, &mut notes)?;
    Ok(notes)
}

fn local_today_start_utc() -> DateTime<Utc> {
    let local_now = Local::now();
    let local_midnight = local_now.date_naive().and_hms_opt(0, 0, 0).unwrap();
    local_midnight
        .and_local_timezone(Local)
        .earliest()
        .unwrap_or(local_now)
        .with_timezone(&Utc)
}

pub fn get_note(conn: &Connection, id: &str) -> Result<Note, String> {
    let mut note = conn
        .query_row("SELECT * FROM notes WHERE id = ?1", params![id], map_note)
        .optional()
        .map_err(|error| error.to_string())?
        .ok_or_else(|| "纸条不存在。".to_string())?;
    hydrate_note(conn, &mut note)?;
    Ok(note)
}

#[allow(dead_code)]
pub fn update_note_text(conn: &mut Connection, input: UpdateNoteTextInput) -> Result<Note, String> {
    let raw_text = input.raw_text.trim();
    if raw_text.is_empty() {
        return Err("输入不能为空哦。".to_string());
    }

    let tx = conn.transaction().map_err(|error| error.to_string())?;
    let is_deleted = tx
        .query_row(
            "SELECT is_deleted FROM notes WHERE id = ?1",
            params![input.id],
            |row| row.get::<_, i64>(0),
        )
        .optional()
        .map_err(|error| error.to_string())?
        .ok_or_else(|| "纸条不存在。".to_string())?;
    if is_deleted == 1 {
        return Err("请先恢复纸条，再编辑纸条。".to_string());
    }

    let now = Utc::now().to_rfc3339();
    tx.execute(
        "UPDATE notes SET raw_text = ?2, updated_at = ?3 WHERE id = ?1",
        params![input.id, raw_text, now],
    )
    .map_err(|error| error.to_string())?;
    refresh_note_fts(&tx, &input.id)?;
    tx.commit().map_err(|error| error.to_string())?;

    get_note(conn, &input.id)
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

pub fn purge_trash(conn: &mut Connection) -> Result<usize, String> {
    let tx = conn.transaction().map_err(|error| error.to_string())?;

    tx.execute(
        "DELETE FROM notes_fts WHERE note_id IN (SELECT id FROM notes WHERE is_deleted = 1)",
        [],
    )
    .map_err(|error| error.to_string())?;

    let affected = tx
        .execute("DELETE FROM notes WHERE is_deleted = 1", [])
        .map_err(|error| error.to_string())?;

    tx.commit().map_err(|error| error.to_string())?;
    Ok(affected)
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

pub(crate) fn refresh_note_fts(conn: &Connection, note_id: &str) -> Result<(), String> {
    let (raw_text, summary) = conn
        .query_row(
            "SELECT raw_text, summary FROM notes WHERE id = ?1",
            params![note_id],
            |row| Ok((row.get::<_, String>(0)?, row.get::<_, Option<String>>(1)?)),
        )
        .optional()
        .map_err(|error| error.to_string())?
        .ok_or_else(|| "纸条不存在。".to_string())?;

    let tags_text = conn
        .query_row(
            "SELECT group_concat(t.name, ' ')
             FROM note_tags nt
             JOIN tags t ON t.id = nt.tag_id
             WHERE nt.note_id = ?1",
            params![note_id],
            |row| row.get::<_, Option<String>>(0),
        )
        .map_err(|error| error.to_string())?;
    let topic_name = conn
        .query_row(
            "SELECT t.name
             FROM notes n
             JOIN topics t ON t.id = n.topic_id
             WHERE n.id = ?1",
            params![note_id],
            |row| row.get::<_, String>(0),
        )
        .optional()
        .map_err(|error| error.to_string())?;

    upsert_fts(
        conn,
        note_id,
        &raw_text,
        summary.as_deref(),
        tags_text.as_deref(),
        topic_name.as_deref(),
    )
}

fn hydrate_note(conn: &Connection, note: &mut Note) -> Result<(), String> {
    hydrate_notes(conn, std::slice::from_mut(note))
}

pub(crate) fn hydrate_notes(conn: &Connection, notes: &mut [Note]) -> Result<(), String> {
    if notes.is_empty() {
        return Ok(());
    }

    let ids = notes.iter().map(|note| note.id.clone()).collect::<Vec<_>>();
    let placeholders = std::iter::repeat("?")
        .take(ids.len())
        .collect::<Vec<_>>()
        .join(", ");

    let mut tags_by_note: HashMap<String, Vec<NoteTag>> = HashMap::new();
    let tag_sql = format!(
        "SELECT nt.note_id, t.id, t.name
         FROM note_tags nt
         JOIN tags t ON t.id = nt.tag_id
         WHERE nt.note_id IN ({placeholders})
         ORDER BY nt.created_at ASC, t.name ASC"
    );
    let mut tag_stmt = conn.prepare(&tag_sql).map_err(|error| error.to_string())?;
    let tag_rows = tag_stmt
        .query_map(params_from_iter(ids.iter()), |row| {
            Ok((
                row.get::<_, String>(0)?,
                NoteTag {
                    id: row.get(1)?,
                    name: row.get(2)?,
                },
            ))
        })
        .map_err(|error| error.to_string())?;
    for row in tag_rows {
        let (note_id, tag) = row.map_err(|error| error.to_string())?;
        tags_by_note.entry(note_id).or_default().push(tag);
    }

    let mut topics_by_note: HashMap<String, NoteTopic> = HashMap::new();
    let topic_sql = format!(
        "SELECT n.id, t.id, t.name
         FROM notes n
         JOIN topics t ON t.id = n.topic_id
         WHERE n.id IN ({placeholders})"
    );
    let mut topic_stmt = conn
        .prepare(&topic_sql)
        .map_err(|error| error.to_string())?;
    let topic_rows = topic_stmt
        .query_map(params_from_iter(ids.iter()), |row| {
            Ok((
                row.get::<_, String>(0)?,
                NoteTopic {
                    id: row.get(1)?,
                    name: row.get(2)?,
                },
            ))
        })
        .map_err(|error| error.to_string())?;
    for row in topic_rows {
        let (note_id, topic) = row.map_err(|error| error.to_string())?;
        topics_by_note.insert(note_id, topic);
    }

    for note in notes {
        note.tags = tags_by_note.remove(&note.id).unwrap_or_default();
        note.topic = topics_by_note.remove(&note.id);
    }

    Ok(())
}

fn map_note(row: &Row<'_>) -> rusqlite::Result<Note> {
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
        tags: Vec::new(),
        topic: None,
    })
}

pub(crate) fn map_note_for_search(row: &Row<'_>) -> rusqlite::Result<Note> {
    map_note(row)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::core::tag_repository::{add_tag_to_note, create_tag};
    use crate::core::topic_repository::{create_topic, set_note_topic};
    use crate::db::run_migrations;
    use rusqlite::Connection;

    fn setup() -> Connection {
        let mut conn = Connection::open_in_memory().unwrap();
        conn.pragma_update(None, "foreign_keys", "ON").unwrap();
        run_migrations(&mut conn).unwrap();
        conn
    }

    fn create_one(conn: &mut Connection, raw_text: &str) -> Note {
        create_note(
            conn,
            CreateNoteInput {
                raw_text: raw_text.to_string(),
                source: None,
            },
        )
        .unwrap()
    }

    fn insert_note_at(conn: &Connection, id: &str, raw_text: &str, created_at: &str) {
        conn.execute(
            "INSERT INTO notes (id, created_at, updated_at, raw_text, source, digest_status)
             VALUES (?1, ?2, ?2, ?3, 'quick_capture', 'undigested')",
            params![id, created_at, raw_text],
        )
        .unwrap();
    }

    #[test]
    fn create_and_read_note() {
        let mut conn = setup();
        let note = create_one(&mut conn, "今天发现了一家很棒的咖啡馆");
        assert_eq!(note.raw_text, "今天发现了一家很棒的咖啡馆");
        assert!(!note.is_favorite);
        assert!(!note.is_deleted);
    }

    #[test]
    fn create_trims_text_and_preserves_source() {
        let mut conn = setup();
        let note = create_note(
            &mut conn,
            CreateNoteInput {
                raw_text: "  从纸条箱后台创建  ".to_string(),
                source: Some(NoteSource::BackendNewNote),
            },
        )
        .unwrap();

        assert_eq!(note.raw_text, "从纸条箱后台创建");
        assert!(matches!(note.source, NoteSource::BackendNewNote));
    }

    #[test]
    fn get_note_hydrates_real_tags_and_topic() {
        let mut conn = setup();
        let note = create_one(&mut conn, "带整理信息的纸条");
        let tag = create_tag(&conn, "视频").unwrap();
        let topic = create_topic(&conn, "项目").unwrap();
        add_tag_to_note(&mut conn, &note.id, &tag.id).unwrap();
        set_note_topic(&mut conn, &note.id, Some(&topic.id)).unwrap();

        let hydrated = get_note(&conn, &note.id).unwrap();

        assert_eq!(hydrated.tags.len(), 1);
        assert_eq!(hydrated.tags[0].name, "视频");
        assert_eq!(hydrated.topic.unwrap().name, "项目");
    }

    #[test]
    fn update_note_text_trims_and_refreshes_fts() {
        let mut conn = setup();
        let note = create_one(&mut conn, "旧原文");

        let updated = update_note_text(
            &mut conn,
            UpdateNoteTextInput {
                id: note.id.clone(),
                raw_text: "  新原文  ".to_string(),
            },
        )
        .unwrap();

        let fts_raw_text: String = conn
            .query_row(
                "SELECT raw_text FROM notes_fts WHERE note_id = ?1",
                params![note.id],
                |row| row.get(0),
            )
            .unwrap();
        assert_eq!(updated.raw_text, "新原文");
        assert_eq!(fts_raw_text, "新原文");
    }

    #[test]
    fn update_note_text_rejects_deleted_notes() {
        let mut conn = setup();
        let note = create_one(&mut conn, "回收站不能编辑");
        delete_note(&conn, &note.id).unwrap();

        assert_eq!(
            update_note_text(
                &mut conn,
                UpdateNoteTextInput {
                    id: note.id,
                    raw_text: "恢复前不能改".to_string(),
                },
            )
            .unwrap_err(),
            "请先恢复纸条，再编辑纸条。"
        );
    }

    #[test]
    fn create_empty_text_is_rejected() {
        let mut conn = setup();
        let result = create_note(
            &mut conn,
            CreateNoteInput {
                raw_text: "   ".to_string(),
                source: None,
            },
        );
        assert!(result.is_err());
    }

    #[test]
    fn list_with_filters() {
        let mut conn = setup();
        create_one(&mut conn, "第一张纸条");
        create_one(&mut conn, "第二张纸条");

        let all = list_notes(
            &conn,
            ListNotesInput {
                filter: Some(NoteFilter::All),
                limit: None,
                offset: None,
            },
        )
        .unwrap();
        assert_eq!(all.len(), 2);

        let today = list_notes(
            &conn,
            ListNotesInput {
                filter: Some(NoteFilter::Today),
                limit: None,
                offset: None,
            },
        )
        .unwrap();
        assert_eq!(today.len(), 2);
    }

    #[test]
    fn today_filter_uses_the_system_local_day_boundary() {
        let conn = setup();
        let local_day_start = local_today_start_utc();
        let after_local_midnight = (local_day_start + Duration::hours(1)).to_rfc3339();
        let before_local_midnight = (local_day_start - Duration::minutes(1)).to_rfc3339();
        insert_note_at(
            &conn,
            "local-today-early",
            "本地今天凌晨的纸条",
            &after_local_midnight,
        );
        insert_note_at(
            &conn,
            "local-yesterday-late",
            "本地昨天深夜的纸条",
            &before_local_midnight,
        );

        let today = list_notes(
            &conn,
            ListNotesInput {
                filter: Some(NoteFilter::Today),
                limit: None,
                offset: None,
            },
        )
        .unwrap();

        assert!(today
            .iter()
            .any(|note| note.raw_text == "本地今天凌晨的纸条"));
        assert!(!today
            .iter()
            .any(|note| note.raw_text == "本地昨天深夜的纸条"));
    }

    #[test]
    fn toggle_favorite_works() {
        let mut conn = setup();
        let note = create_one(&mut conn, "重要的事情");
        assert!(!note.is_favorite);

        let toggled = toggle_favorite(&conn, &note.id).unwrap();
        assert!(toggled.is_favorite);

        let toggled_again = toggle_favorite(&conn, &note.id).unwrap();
        assert!(!toggled_again.is_favorite);
    }

    #[test]
    fn soft_delete_and_restore() {
        let mut conn = setup();
        let note = create_one(&mut conn, "可以删除的纸条");
        assert!(!note.is_deleted);

        delete_note(&conn, &note.id).unwrap();
        let trashed: Vec<Note> = list_notes(
            &conn,
            ListNotesInput {
                filter: Some(NoteFilter::Trash),
                limit: None,
                offset: None,
            },
        )
        .unwrap();
        assert_eq!(trashed.len(), 1);
        assert!(trashed[0].is_deleted);

        restore_note(&conn, &note.id).unwrap();
        let restored = get_note(&conn, &note.id).unwrap();
        assert!(!restored.is_deleted);
    }

    #[test]
    fn purge_trash_permanently_removes_only_trashed_notes() {
        let mut conn = setup();
        let active = create_one(&mut conn, "仍在纸条箱里的纸条");
        let trashed_one = create_one(&mut conn, "准备彻底清空的纸条 1");
        let trashed_two = create_one(&mut conn, "准备彻底清空的纸条 2");

        delete_note(&conn, &trashed_one.id).unwrap();
        delete_note(&conn, &trashed_two.id).unwrap();
        let purged = purge_trash(&mut conn).unwrap();

        assert_eq!(purged, 2);
        assert!(get_note(&conn, &active.id).is_ok());
        assert!(get_note(&conn, &trashed_one.id).is_err());
        assert!(get_note(&conn, &trashed_two.id).is_err());
        let trash = list_notes(
            &conn,
            ListNotesInput {
                filter: Some(NoteFilter::Trash),
                limit: None,
                offset: None,
            },
        )
        .unwrap();
        assert!(trash.is_empty());

        let fts_count: i64 = conn
            .query_row(
                "SELECT COUNT(*) FROM notes_fts WHERE note_id IN (?1, ?2)",
                params![trashed_one.id, trashed_two.id],
                |row| row.get(0),
            )
            .unwrap();
        assert_eq!(fts_count, 0);
    }

    #[test]
    fn get_nonexistent_returns_error() {
        let conn = setup();
        let result = get_note(&conn, "nonexistent-id");
        assert!(result.is_err());
    }

    #[test]
    fn mutations_on_nonexistent_note_return_errors() {
        let conn = setup();
        assert!(toggle_favorite(&conn, "missing").is_err());
        assert!(delete_note(&conn, "missing").is_err());
        assert!(restore_note(&conn, "missing").is_err());
    }

    #[test]
    fn list_respects_limit_and_offset() {
        let mut conn = setup();
        create_one(&mut conn, "第一张");
        create_one(&mut conn, "第二张");
        create_one(&mut conn, "第三张");

        let first_page = list_notes(
            &conn,
            ListNotesInput {
                filter: None,
                limit: Some(2),
                offset: Some(0),
            },
        )
        .unwrap();
        let second_page = list_notes(
            &conn,
            ListNotesInput {
                filter: None,
                limit: Some(2),
                offset: Some(2),
            },
        )
        .unwrap();

        assert_eq!(first_page.len(), 2);
        assert_eq!(second_page.len(), 1);
        assert!(!first_page.iter().any(|note| note.id == second_page[0].id));
    }

    #[test]
    fn list_paginates_one_thousand_notes_without_duplicates() {
        let mut conn = setup();
        for index in 0..1_000 {
            create_one(&mut conn, &format!("规模回归纸条 {index}"));
        }

        let first_page = list_notes(
            &conn,
            ListNotesInput {
                filter: None,
                limit: Some(500),
                offset: Some(0),
            },
        )
        .unwrap();
        let second_page = list_notes(
            &conn,
            ListNotesInput {
                filter: None,
                limit: Some(500),
                offset: Some(500),
            },
        )
        .unwrap();
        let first_ids = first_page
            .iter()
            .map(|note| note.id.as_str())
            .collect::<std::collections::HashSet<_>>();

        assert_eq!(first_page.len(), 500);
        assert_eq!(second_page.len(), 500);
        assert!(second_page
            .iter()
            .all(|note| !first_ids.contains(note.id.as_str())));
    }

    #[test]
    fn favorite_filter_excludes_deleted() {
        let mut conn = setup();
        let note = create_one(&mut conn, "收藏并删除");
        toggle_favorite(&conn, &note.id).unwrap();
        delete_note(&conn, &note.id).unwrap();

        let favorites = list_notes(
            &conn,
            ListNotesInput {
                filter: Some(NoteFilter::Favorite),
                limit: None,
                offset: None,
            },
        )
        .unwrap();
        assert!(favorites.is_empty());
    }
}
