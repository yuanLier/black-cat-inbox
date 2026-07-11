#![allow(dead_code)]

use super::note_repository::{self, Note};
use super::organization::{ensure_note_can_be_organized, validate_organization_name};
use chrono::Utc;
use rusqlite::{params, Connection, OptionalExtension, Row};
use serde::{Deserialize, Serialize};
use uuid::Uuid;

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct Topic {
    pub id: String,
    pub name: String,
    pub created_at: String,
    pub updated_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct TopicWithCount {
    pub id: String,
    pub name: String,
    pub created_at: String,
    pub updated_at: String,
    pub note_count: i64,
}

pub fn create_topic(conn: &Connection, name: &str) -> Result<Topic, String> {
    let (name, normalized_name) = validate_topic_name(name)?;
    ensure_normalized_name_available(conn, &normalized_name, None)?;

    let now = Utc::now().to_rfc3339();
    let id = Uuid::new_v4().to_string();
    conn.execute(
        "INSERT INTO topics (id, name, normalized_name, created_at, updated_at)
         VALUES (?1, ?2, ?3, ?4, ?4)",
        params![id, name, normalized_name, now],
    )
    .map_err(|error| error.to_string())?;

    get_topic(conn, &id)
}

pub fn list_topics(conn: &Connection) -> Result<Vec<TopicWithCount>, String> {
    let mut stmt = conn
        .prepare(
            "SELECT t.id, t.name, t.created_at, t.updated_at, COUNT(n.id) AS note_count
             FROM topics t
             LEFT JOIN notes n ON n.topic_id = t.id AND n.is_deleted = 0
             GROUP BY t.id
             ORDER BY t.updated_at DESC, t.name ASC",
        )
        .map_err(|error| error.to_string())?;

    let rows = stmt
        .query_map([], map_topic_with_count)
        .map_err(|error| error.to_string())?;
    let topics = rows
        .collect::<Result<Vec<_>, _>>()
        .map_err(|error| error.to_string())?;
    Ok(topics)
}

pub fn get_topic(conn: &Connection, id: &str) -> Result<Topic, String> {
    conn.query_row(
        "SELECT id, name, created_at, updated_at FROM topics WHERE id = ?1",
        params![id],
        map_topic,
    )
    .optional()
    .map_err(|error| error.to_string())?
    .ok_or_else(|| "主题不存在。".to_string())
}

pub fn rename_topic(conn: &Connection, id: &str, name: &str) -> Result<Topic, String> {
    let current = get_topic(conn, id)?;
    let (name, normalized_name) = validate_topic_name(name)?;
    ensure_normalized_name_available(conn, &normalized_name, Some(id))?;

    let now = Utc::now().to_rfc3339();
    conn.execute(
        "UPDATE topics
         SET name = ?2, normalized_name = ?3, updated_at = ?4
         WHERE id = ?1",
        params![current.id, name, normalized_name, now],
    )
    .map_err(|error| error.to_string())?;
    touch_notes_for_topic(conn, id, &now)?;
    refresh_notes_for_topic(conn, id)?;

    get_topic(conn, id)
}

pub fn delete_topics(conn: &mut Connection, ids: &[String]) -> Result<usize, String> {
    if ids.is_empty() {
        return Ok(0);
    }

    let tx = conn.transaction().map_err(|error| error.to_string())?;
    let now = Utc::now().to_rfc3339();
    let mut affected_note_ids = Vec::new();
    let mut deleted = 0;
    for id in ids {
        affected_note_ids.extend(note_ids_for_topic(&tx, id)?);
        tx.execute(
            "UPDATE notes SET topic_id = NULL, updated_at = ?2 WHERE topic_id = ?1",
            params![id, now],
        )
        .map_err(|error| error.to_string())?;
        deleted += tx
            .execute("DELETE FROM topics WHERE id = ?1", params![id])
            .map_err(|error| error.to_string())?;
    }
    affected_note_ids.sort();
    affected_note_ids.dedup();
    for note_id in affected_note_ids {
        note_repository::refresh_note_fts(&tx, &note_id)?;
    }
    tx.commit().map_err(|error| error.to_string())?;
    Ok(deleted)
}

pub fn set_note_topic(
    conn: &mut Connection,
    note_id: &str,
    topic_id: Option<&str>,
) -> Result<(), String> {
    let tx = conn.transaction().map_err(|error| error.to_string())?;
    set_note_topic_in_transaction(&tx, note_id, topic_id)?;
    tx.commit().map_err(|error| error.to_string())?;
    Ok(())
}

pub fn create_and_set_note_topic(
    conn: &mut Connection,
    note_id: &str,
    name: &str,
) -> Result<Topic, String> {
    let tx = conn.transaction().map_err(|error| error.to_string())?;
    ensure_note_can_be_organized(&tx, note_id)?;
    let (_, normalized_name) = validate_topic_name(name)?;
    let topic = match find_topic_by_normalized_name(&tx, &normalized_name)? {
        Some(topic) => topic,
        None => create_topic(&tx, name)?,
    };
    set_note_topic_in_transaction(&tx, note_id, Some(&topic.id))?;
    tx.commit().map_err(|error| error.to_string())?;
    Ok(topic)
}

fn set_note_topic_in_transaction(
    conn: &Connection,
    note_id: &str,
    topic_id: Option<&str>,
) -> Result<(), String> {
    ensure_note_can_be_organized(conn, note_id)?;
    if let Some(topic_id) = topic_id {
        ensure_topic_exists(conn, topic_id)?;
    }

    let current_topic = conn
        .query_row(
            "SELECT topic_id FROM notes WHERE id = ?1",
            params![note_id],
            |row| row.get::<_, Option<String>>(0),
        )
        .map_err(|error| error.to_string())?;
    let next_topic = topic_id.map(str::to_string);

    if current_topic == next_topic {
        return Ok(());
    }

    let now = Utc::now().to_rfc3339();
    conn.execute(
        "UPDATE notes SET topic_id = ?2, updated_at = ?3 WHERE id = ?1",
        params![note_id, next_topic.as_deref(), now],
    )
    .map_err(|error| error.to_string())?;

    if let Some(topic_id) = current_topic.as_deref() {
        touch_topic(conn, topic_id, &now)?;
    }
    if let Some(topic_id) = next_topic.as_deref() {
        touch_topic(conn, topic_id, &now)?;
    }
    note_repository::refresh_note_fts(conn, note_id)?;
    Ok(())
}

pub fn clear_note_topic(conn: &mut Connection, note_id: &str) -> Result<(), String> {
    set_note_topic(conn, note_id, None)
}

pub fn list_notes_by_topic(conn: &Connection, topic_id: &str) -> Result<Vec<Note>, String> {
    ensure_topic_exists(conn, topic_id)?;
    let mut stmt = conn
        .prepare(
            "SELECT n.*
             FROM notes n
             WHERE n.topic_id = ?1 AND n.is_deleted = 0
             ORDER BY n.created_at DESC",
        )
        .map_err(|error| error.to_string())?;

    let rows = stmt
        .query_map(params![topic_id], note_repository::map_note_for_search)
        .map_err(|error| error.to_string())?;
    let mut notes = rows
        .collect::<Result<Vec<_>, _>>()
        .map_err(|error| error.to_string())?;
    note_repository::hydrate_notes(conn, &mut notes)?;
    Ok(notes)
}

pub fn list_unclassified_notes(conn: &Connection) -> Result<Vec<Note>, String> {
    let mut stmt = conn
        .prepare(
            "SELECT n.*
             FROM notes n
             WHERE n.is_deleted = 0 AND n.topic_id IS NULL
             ORDER BY n.created_at DESC",
        )
        .map_err(|error| error.to_string())?;

    let rows = stmt
        .query_map([], note_repository::map_note_for_search)
        .map_err(|error| error.to_string())?;
    let mut notes = rows
        .collect::<Result<Vec<_>, _>>()
        .map_err(|error| error.to_string())?;
    note_repository::hydrate_notes(conn, &mut notes)?;
    Ok(notes)
}

pub fn count_unclassified_notes(conn: &Connection) -> Result<i64, String> {
    conn.query_row(
        "SELECT COUNT(*)
         FROM notes n
         WHERE n.is_deleted = 0 AND n.topic_id IS NULL",
        [],
        |row| row.get(0),
    )
    .map_err(|error| error.to_string())
}

fn validate_topic_name(name: &str) -> Result<(String, String), String> {
    validate_organization_name(name, "主题名不能为空。")
}

fn ensure_normalized_name_available(
    conn: &Connection,
    normalized_name: &str,
    current_id: Option<&str>,
) -> Result<(), String> {
    let existing_id = conn
        .query_row(
            "SELECT id FROM topics WHERE normalized_name = ?1",
            params![normalized_name],
            |row| row.get::<_, String>(0),
        )
        .optional()
        .map_err(|error| error.to_string())?;

    if let Some(existing_id) = existing_id {
        if current_id != Some(existing_id.as_str()) {
            return Err("主题名已存在。".to_string());
        }
    }

    Ok(())
}

fn find_topic_by_normalized_name(
    conn: &Connection,
    normalized_name: &str,
) -> Result<Option<Topic>, String> {
    conn.query_row(
        "SELECT id, name, created_at, updated_at FROM topics WHERE normalized_name = ?1",
        params![normalized_name],
        map_topic,
    )
    .optional()
    .map_err(|error| error.to_string())
}

fn ensure_topic_exists(conn: &Connection, topic_id: &str) -> Result<(), String> {
    let exists = conn
        .query_row(
            "SELECT 1 FROM topics WHERE id = ?1",
            params![topic_id],
            |_| Ok(()),
        )
        .optional()
        .map_err(|error| error.to_string())?
        .is_some();

    if !exists {
        return Err("主题不存在。".to_string());
    }

    Ok(())
}

fn touch_topic(conn: &Connection, topic_id: &str, now: &str) -> Result<(), String> {
    conn.execute(
        "UPDATE topics SET updated_at = ?2 WHERE id = ?1",
        params![topic_id, now],
    )
    .map_err(|error| error.to_string())?;
    Ok(())
}

fn note_ids_for_topic(conn: &Connection, topic_id: &str) -> Result<Vec<String>, String> {
    let mut stmt = conn
        .prepare("SELECT id FROM notes WHERE topic_id = ?1")
        .map_err(|error| error.to_string())?;
    let rows = stmt
        .query_map(params![topic_id], |row| row.get::<_, String>(0))
        .map_err(|error| error.to_string())?;
    rows.collect::<Result<Vec<_>, _>>()
        .map_err(|error| error.to_string())
}

fn touch_notes_for_topic(conn: &Connection, topic_id: &str, now: &str) -> Result<(), String> {
    conn.execute(
        "UPDATE notes SET updated_at = ?2 WHERE topic_id = ?1",
        params![topic_id, now],
    )
    .map_err(|error| error.to_string())?;
    Ok(())
}

fn refresh_notes_for_topic(conn: &Connection, topic_id: &str) -> Result<(), String> {
    for note_id in note_ids_for_topic(conn, topic_id)? {
        note_repository::refresh_note_fts(conn, &note_id)?;
    }
    Ok(())
}

fn map_topic(row: &Row<'_>) -> rusqlite::Result<Topic> {
    Ok(Topic {
        id: row.get("id")?,
        name: row.get("name")?,
        created_at: row.get("created_at")?,
        updated_at: row.get("updated_at")?,
    })
}

fn map_topic_with_count(row: &Row<'_>) -> rusqlite::Result<TopicWithCount> {
    Ok(TopicWithCount {
        id: row.get("id")?,
        name: row.get("name")?,
        created_at: row.get("created_at")?,
        updated_at: row.get("updated_at")?,
        note_count: row.get("note_count")?,
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::core::note_repository::{create_note, delete_note, get_note, CreateNoteInput};
    use crate::core::tag_repository::{add_tag_to_note, create_tag};
    use crate::db::run_migrations;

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

    #[test]
    fn create_topic_trims_and_saves_the_display_name() {
        let conn = setup();
        let topic = create_topic(&conn, "  工作台  ").unwrap();

        assert_eq!(topic.name, "工作台");
    }

    #[test]
    fn create_topic_rejects_empty_duplicate_and_overlong_names() {
        let conn = setup();
        create_topic(&conn, "AI 灵感").unwrap();

        assert!(create_topic(&conn, "   ").is_err());
        assert_eq!(create_topic(&conn, "ai灵感").unwrap_err(), "主题名已存在。");
        assert_eq!(
            create_topic(&conn, "黑猫纸条箱灵感整理库").unwrap_err(),
            "名称太长了，最多 8 个汉字或 24 个英文字符。"
        );
    }

    #[test]
    fn rename_topic_preserves_relationships_and_reuses_the_same_id() {
        let mut conn = setup();
        let note = create_one(&mut conn, "需要归入主题的纸条");
        let topic = create_topic(&conn, "视频").unwrap();
        set_note_topic(&mut conn, &note.id, Some(&topic.id)).unwrap();

        let renamed = rename_topic(&conn, &topic.id, "剪辑").unwrap();
        let related = list_notes_by_topic(&conn, &topic.id).unwrap();

        assert_eq!(renamed.id, topic.id);
        assert_eq!(renamed.name, "剪辑");
        assert_eq!(related.len(), 1);
        assert_eq!(related[0].id, note.id);
    }

    #[test]
    fn rename_topic_rejects_duplicate_normalized_names() {
        let conn = setup();
        let existing = create_topic(&conn, "AI 灵感").unwrap();
        let other = create_topic(&conn, "视频").unwrap();

        assert_eq!(
            rename_topic(&conn, &other.id, "ai灵感").unwrap_err(),
            "主题名已存在。"
        );
        assert_eq!(
            rename_topic(&conn, &existing.id, "AI灵感").unwrap().name,
            "AI灵感"
        );
    }

    #[test]
    fn set_note_topic_assigns_one_topic_and_updates_counts() {
        let mut conn = setup();
        let note = create_one(&mut conn, "主题计数纸条");
        let topic = create_topic(&conn, "产品想法").unwrap();

        set_note_topic(&mut conn, &note.id, Some(&topic.id)).unwrap();
        set_note_topic(&mut conn, &note.id, Some(&topic.id)).unwrap();

        let related = list_notes_by_topic(&conn, &topic.id).unwrap();
        let topics = list_topics(&conn).unwrap();
        assert_eq!(related.len(), 1);
        assert_eq!(topics[0].note_count, 1);
        assert_eq!(count_unclassified_notes(&conn).unwrap(), 0);
    }

    #[test]
    fn create_and_set_note_topic_creates_or_reuses_one_topic_atomically() {
        let mut conn = setup();
        let first_note = create_one(&mut conn, "第一张纸条");
        let second_note = create_one(&mut conn, "第二张纸条");

        let created = create_and_set_note_topic(&mut conn, &first_note.id, "AI 灵感").unwrap();
        let reused = create_and_set_note_topic(&mut conn, &second_note.id, "ai灵感").unwrap();

        assert_eq!(created.id, reused.id);
        assert_eq!(list_topics(&conn).unwrap().len(), 1);
        assert_eq!(list_notes_by_topic(&conn, &created.id).unwrap().len(), 2);
    }

    #[test]
    fn create_and_set_note_topic_does_not_leave_a_topic_for_a_deleted_note() {
        let mut conn = setup();
        let note = create_one(&mut conn, "回收站纸条");
        delete_note(&conn, &note.id).unwrap();

        assert_eq!(
            create_and_set_note_topic(&mut conn, &note.id, "不会残留").unwrap_err(),
            "请先恢复纸条，再整理标签和主题。"
        );
        assert!(list_topics(&conn)
            .unwrap()
            .iter()
            .all(|topic| topic.name != "不会残留"));
    }

    #[test]
    fn list_notes_by_topic_returns_hydrated_notes() {
        let mut conn = setup();
        let note = create_one(&mut conn, "带完整整理信息的主题纸条");
        let topic = create_topic(&conn, "新主题").unwrap();
        let first_tag = create_tag(&conn, "托尔斯泰").unwrap();
        let second_tag = create_tag(&conn, "小标签").unwrap();

        set_note_topic(&mut conn, &note.id, Some(&topic.id)).unwrap();
        add_tag_to_note(&mut conn, &note.id, &first_tag.id).unwrap();
        add_tag_to_note(&mut conn, &note.id, &second_tag.id).unwrap();

        let related = list_notes_by_topic(&conn, &topic.id).unwrap();

        assert_eq!(related.len(), 1);
        assert_eq!(related[0].topic.as_ref().unwrap().name, "新主题");
        assert_eq!(
            related[0]
                .tags
                .iter()
                .map(|tag| tag.name.as_str())
                .collect::<Vec<_>>(),
            vec!["托尔斯泰", "小标签"]
        );
    }

    #[test]
    fn set_note_topic_replaces_the_previous_topic() {
        let mut conn = setup();
        let note = create_one(&mut conn, "只能属于一个主题");
        let old_topic = create_topic(&conn, "旧主题").unwrap();
        let new_topic = create_topic(&conn, "新主题").unwrap();

        set_note_topic(&mut conn, &note.id, Some(&old_topic.id)).unwrap();
        set_note_topic(&mut conn, &note.id, Some(&new_topic.id)).unwrap();

        assert!(list_notes_by_topic(&conn, &old_topic.id)
            .unwrap()
            .is_empty());
        let related = list_notes_by_topic(&conn, &new_topic.id).unwrap();
        assert_eq!(related.len(), 1);
        assert_eq!(related[0].id, note.id);
    }

    #[test]
    fn clear_note_topic_moves_the_note_to_unclassified() {
        let mut conn = setup();
        let note = create_one(&mut conn, "可以没有主题");
        let topic = create_topic(&conn, "待整理").unwrap();
        set_note_topic(&mut conn, &note.id, Some(&topic.id)).unwrap();

        clear_note_topic(&mut conn, &note.id).unwrap();

        let related = list_notes_by_topic(&conn, &topic.id).unwrap();
        let unclassified = list_unclassified_notes(&conn).unwrap();
        assert!(related.is_empty());
        assert_eq!(unclassified.len(), 1);
        assert_eq!(unclassified[0].id, note.id);
    }

    #[test]
    fn deleted_notes_are_excluded_from_topic_and_unclassified_workbench_queries() {
        let mut conn = setup();
        let active = create_one(&mut conn, "日常主题纸条");
        let deleted = create_one(&mut conn, "回收站主题纸条");
        let topic = create_topic(&conn, "视频").unwrap();
        set_note_topic(&mut conn, &active.id, Some(&topic.id)).unwrap();
        set_note_topic(&mut conn, &deleted.id, Some(&topic.id)).unwrap();
        delete_note(&conn, &deleted.id).unwrap();

        let related = list_notes_by_topic(&conn, &topic.id).unwrap();
        let unclassified_count = count_unclassified_notes(&conn).unwrap();

        assert_eq!(related.len(), 1);
        assert_eq!(related[0].id, active.id);
        assert_eq!(unclassified_count, 0);
    }

    #[test]
    fn unclassified_workbench_excludes_deleted_notes_without_topics() {
        let mut conn = setup();
        let active = create_one(&mut conn, "未归类纸条");
        let deleted = create_one(&mut conn, "删除的未归类纸条");
        delete_note(&conn, &deleted.id).unwrap();

        let unclassified = list_unclassified_notes(&conn).unwrap();

        assert_eq!(unclassified.len(), 1);
        assert_eq!(unclassified[0].id, active.id);
    }

    #[test]
    fn unclassified_workbench_handles_one_thousand_notes() {
        let mut conn = setup();
        for index in 0..1_000 {
            create_one(&mut conn, &format!("未归类规模纸条 {index}"));
        }

        assert_eq!(count_unclassified_notes(&conn).unwrap(), 1_000);
        assert_eq!(list_unclassified_notes(&conn).unwrap().len(), 1_000);
    }

    #[test]
    fn delete_topics_moves_notes_to_unclassified_without_deleting_notes() {
        let mut conn = setup();
        let note = create_one(&mut conn, "删除主题不删除纸条");
        let topic = create_topic(&conn, "视频").unwrap();
        set_note_topic(&mut conn, &note.id, Some(&topic.id)).unwrap();

        let deleted = delete_topics(&mut conn, std::slice::from_ref(&topic.id)).unwrap();

        assert_eq!(deleted, 1);
        assert!(get_note(&conn, &note.id).is_ok());
        assert!(get_topic(&conn, &topic.id).is_err());
        assert_eq!(count_unclassified_notes(&conn).unwrap(), 1);
    }

    #[test]
    fn set_note_topic_rejects_deleted_notes() {
        let mut conn = setup();
        let note = create_one(&mut conn, "回收站详情只能看不能改");
        let topic = create_topic(&conn, "主题").unwrap();
        delete_note(&conn, &note.id).unwrap();

        assert_eq!(
            set_note_topic(&mut conn, &note.id, Some(&topic.id)).unwrap_err(),
            "请先恢复纸条，再整理标签和主题。"
        );
    }
}
