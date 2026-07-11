#![allow(dead_code)]

use super::note_repository::{self, Note};
use super::organization::{ensure_note_can_be_organized, validate_organization_name};
use chrono::Utc;
use rusqlite::{params, Connection, OptionalExtension, Row};
use serde::{Deserialize, Serialize};
use uuid::Uuid;

const MAX_TAGS_PER_NOTE: i64 = 6;

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct Tag {
    pub id: String,
    pub name: String,
    pub created_at: String,
    pub updated_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct TagWithCount {
    pub id: String,
    pub name: String,
    pub created_at: String,
    pub updated_at: String,
    pub note_count: i64,
}

pub fn create_tag(conn: &Connection, name: &str) -> Result<Tag, String> {
    let (name, normalized_name) = validate_tag_name(name)?;
    ensure_normalized_name_available(conn, &normalized_name, None)?;

    let now = Utc::now().to_rfc3339();
    let id = Uuid::new_v4().to_string();
    conn.execute(
        "INSERT INTO tags (id, name, normalized_name, created_at, updated_at)
         VALUES (?1, ?2, ?3, ?4, ?4)",
        params![id, name, normalized_name, now],
    )
    .map_err(|error| error.to_string())?;

    get_tag(conn, &id)
}

pub fn list_tags(conn: &Connection) -> Result<Vec<TagWithCount>, String> {
    let mut stmt = conn
        .prepare(
            "SELECT t.id, t.name, t.created_at, t.updated_at, COUNT(n.id) AS note_count
             FROM tags t
             LEFT JOIN note_tags nt ON nt.tag_id = t.id
             LEFT JOIN notes n ON n.id = nt.note_id AND n.is_deleted = 0
             GROUP BY t.id
             ORDER BY t.updated_at DESC, t.name ASC",
        )
        .map_err(|error| error.to_string())?;

    let rows = stmt
        .query_map([], map_tag_with_count)
        .map_err(|error| error.to_string())?;
    let tags = rows
        .collect::<Result<Vec<_>, _>>()
        .map_err(|error| error.to_string())?;
    Ok(tags)
}

pub fn get_tag(conn: &Connection, id: &str) -> Result<Tag, String> {
    conn.query_row(
        "SELECT id, name, created_at, updated_at FROM tags WHERE id = ?1",
        params![id],
        map_tag,
    )
    .optional()
    .map_err(|error| error.to_string())?
    .ok_or_else(|| "标签不存在。".to_string())
}

pub fn rename_tag(conn: &Connection, id: &str, name: &str) -> Result<Tag, String> {
    let current = get_tag(conn, id)?;
    let (name, normalized_name) = validate_tag_name(name)?;
    ensure_normalized_name_available(conn, &normalized_name, Some(id))?;

    let now = Utc::now().to_rfc3339();
    conn.execute(
        "UPDATE tags
         SET name = ?2, normalized_name = ?3, updated_at = ?4
         WHERE id = ?1",
        params![current.id, name, normalized_name, now],
    )
    .map_err(|error| error.to_string())?;
    touch_notes_for_tag(conn, id, &now)?;
    refresh_notes_for_tag(conn, id)?;

    get_tag(conn, id)
}

pub fn delete_tags(conn: &mut Connection, ids: &[String]) -> Result<usize, String> {
    if ids.is_empty() {
        return Ok(0);
    }

    let tx = conn.transaction().map_err(|error| error.to_string())?;
    let now = Utc::now().to_rfc3339();
    let mut affected_note_ids = Vec::new();
    let mut deleted = 0;
    for id in ids {
        affected_note_ids.extend(note_ids_for_tag(&tx, id)?);
        tx.execute("DELETE FROM note_tags WHERE tag_id = ?1", params![id])
            .map_err(|error| error.to_string())?;
        deleted += tx
            .execute("DELETE FROM tags WHERE id = ?1", params![id])
            .map_err(|error| error.to_string())?;
    }
    affected_note_ids.sort();
    affected_note_ids.dedup();
    for note_id in affected_note_ids {
        tx.execute(
            "UPDATE notes SET updated_at = ?2 WHERE id = ?1",
            params![note_id, now],
        )
        .map_err(|error| error.to_string())?;
        note_repository::refresh_note_fts(&tx, &note_id)?;
    }
    tx.commit().map_err(|error| error.to_string())?;
    Ok(deleted)
}

pub fn cleanup_empty_tags(conn: &mut Connection) -> Result<usize, String> {
    let tx = conn.transaction().map_err(|error| error.to_string())?;
    let deleted = tx
        .execute(
            "DELETE FROM tags
             WHERE NOT EXISTS (
               SELECT 1 FROM note_tags WHERE note_tags.tag_id = tags.id
             )",
            [],
        )
        .map_err(|error| error.to_string())?;
    tx.commit().map_err(|error| error.to_string())?;
    Ok(deleted)
}

pub fn add_tag_to_note(conn: &mut Connection, note_id: &str, tag_id: &str) -> Result<(), String> {
    let tx = conn.transaction().map_err(|error| error.to_string())?;
    add_tag_to_note_in_transaction(&tx, note_id, tag_id)?;
    tx.commit().map_err(|error| error.to_string())?;
    Ok(())
}

pub fn create_and_add_tag_to_note(
    conn: &mut Connection,
    note_id: &str,
    name: &str,
) -> Result<Tag, String> {
    let tx = conn.transaction().map_err(|error| error.to_string())?;
    ensure_note_can_be_organized(&tx, note_id)?;
    let (_, normalized_name) = validate_tag_name(name)?;
    let tag = match find_tag_by_normalized_name(&tx, &normalized_name)? {
        Some(tag) => tag,
        None => create_tag(&tx, name)?,
    };
    add_tag_to_note_in_transaction(&tx, note_id, &tag.id)?;
    tx.commit().map_err(|error| error.to_string())?;
    Ok(tag)
}

fn add_tag_to_note_in_transaction(
    conn: &Connection,
    note_id: &str,
    tag_id: &str,
) -> Result<(), String> {
    ensure_note_can_be_organized(conn, note_id)?;
    ensure_tag_exists(conn, tag_id)?;

    let already_added = conn
        .query_row(
            "SELECT 1 FROM note_tags WHERE note_id = ?1 AND tag_id = ?2",
            params![note_id, tag_id],
            |_| Ok(()),
        )
        .optional()
        .map_err(|error| error.to_string())?
        .is_some();

    if already_added {
        return Ok(());
    }

    let current_count: i64 = conn
        .query_row(
            "SELECT COUNT(*) FROM note_tags WHERE note_id = ?1",
            params![note_id],
            |row| row.get(0),
        )
        .map_err(|error| error.to_string())?;
    if current_count >= MAX_TAGS_PER_NOTE {
        return Err("最多添加 6 个标签，请先移除一个标签。".to_string());
    }

    let now = Utc::now().to_rfc3339();
    conn.execute(
        "INSERT INTO note_tags (note_id, tag_id, created_at) VALUES (?1, ?2, ?3)",
        params![note_id, tag_id, now],
    )
    .map_err(|error| error.to_string())?;
    touch_note_and_tag(conn, note_id, tag_id, &now)?;
    note_repository::refresh_note_fts(conn, note_id)?;
    Ok(())
}

pub fn remove_tag_from_note(
    conn: &mut Connection,
    note_id: &str,
    tag_id: &str,
) -> Result<(), String> {
    let tx = conn.transaction().map_err(|error| error.to_string())?;
    ensure_note_can_be_organized(&tx, note_id)?;
    ensure_tag_exists(&tx, tag_id)?;

    let deleted = tx
        .execute(
            "DELETE FROM note_tags WHERE note_id = ?1 AND tag_id = ?2",
            params![note_id, tag_id],
        )
        .map_err(|error| error.to_string())?;
    if deleted > 0 {
        let now = Utc::now().to_rfc3339();
        touch_note_and_tag(&tx, note_id, tag_id, &now)?;
        note_repository::refresh_note_fts(&tx, note_id)?;
    }
    tx.commit().map_err(|error| error.to_string())?;
    Ok(())
}

pub fn list_notes_by_tag(conn: &Connection, tag_id: &str) -> Result<Vec<Note>, String> {
    ensure_tag_exists(conn, tag_id)?;
    let mut stmt = conn
        .prepare(
            "SELECT n.*
             FROM notes n
             JOIN note_tags nt ON nt.note_id = n.id
             WHERE nt.tag_id = ?1 AND n.is_deleted = 0
             ORDER BY n.created_at DESC",
        )
        .map_err(|error| error.to_string())?;

    let rows = stmt
        .query_map(params![tag_id], note_repository::map_note_for_search)
        .map_err(|error| error.to_string())?;
    let mut notes = rows
        .collect::<Result<Vec<_>, _>>()
        .map_err(|error| error.to_string())?;
    note_repository::hydrate_notes(conn, &mut notes)?;
    Ok(notes)
}

pub fn list_untagged_notes(conn: &Connection) -> Result<Vec<Note>, String> {
    let mut stmt = conn
        .prepare(
            "SELECT n.*
             FROM notes n
             WHERE n.is_deleted = 0
               AND NOT EXISTS (
                 SELECT 1 FROM note_tags nt WHERE nt.note_id = n.id
               )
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

pub fn count_untagged_notes(conn: &Connection) -> Result<i64, String> {
    conn.query_row(
        "SELECT COUNT(*)
         FROM notes n
         WHERE n.is_deleted = 0
           AND NOT EXISTS (
             SELECT 1 FROM note_tags nt WHERE nt.note_id = n.id
           )",
        [],
        |row| row.get(0),
    )
    .map_err(|error| error.to_string())
}

fn validate_tag_name(name: &str) -> Result<(String, String), String> {
    validate_organization_name(name, "标签名不能为空。")
}

fn ensure_normalized_name_available(
    conn: &Connection,
    normalized_name: &str,
    current_id: Option<&str>,
) -> Result<(), String> {
    let existing_id = conn
        .query_row(
            "SELECT id FROM tags WHERE normalized_name = ?1",
            params![normalized_name],
            |row| row.get::<_, String>(0),
        )
        .optional()
        .map_err(|error| error.to_string())?;

    if let Some(existing_id) = existing_id {
        if current_id != Some(existing_id.as_str()) {
            return Err("标签名已存在。".to_string());
        }
    }

    Ok(())
}

fn find_tag_by_normalized_name(
    conn: &Connection,
    normalized_name: &str,
) -> Result<Option<Tag>, String> {
    conn.query_row(
        "SELECT id, name, created_at, updated_at FROM tags WHERE normalized_name = ?1",
        params![normalized_name],
        map_tag,
    )
    .optional()
    .map_err(|error| error.to_string())
}

fn ensure_tag_exists(conn: &Connection, tag_id: &str) -> Result<(), String> {
    let exists = conn
        .query_row("SELECT 1 FROM tags WHERE id = ?1", params![tag_id], |_| {
            Ok(())
        })
        .optional()
        .map_err(|error| error.to_string())?
        .is_some();

    if !exists {
        return Err("标签不存在。".to_string());
    }

    Ok(())
}

fn touch_note_and_tag(
    conn: &Connection,
    note_id: &str,
    tag_id: &str,
    now: &str,
) -> Result<(), String> {
    conn.execute(
        "UPDATE notes SET updated_at = ?2 WHERE id = ?1",
        params![note_id, now],
    )
    .map_err(|error| error.to_string())?;
    conn.execute(
        "UPDATE tags SET updated_at = ?2 WHERE id = ?1",
        params![tag_id, now],
    )
    .map_err(|error| error.to_string())?;
    Ok(())
}

fn note_ids_for_tag(conn: &Connection, tag_id: &str) -> Result<Vec<String>, String> {
    let mut stmt = conn
        .prepare("SELECT note_id FROM note_tags WHERE tag_id = ?1")
        .map_err(|error| error.to_string())?;
    let rows = stmt
        .query_map(params![tag_id], |row| row.get::<_, String>(0))
        .map_err(|error| error.to_string())?;
    rows.collect::<Result<Vec<_>, _>>()
        .map_err(|error| error.to_string())
}

fn touch_notes_for_tag(conn: &Connection, tag_id: &str, now: &str) -> Result<(), String> {
    conn.execute(
        "UPDATE notes
         SET updated_at = ?2
         WHERE id IN (SELECT note_id FROM note_tags WHERE tag_id = ?1)",
        params![tag_id, now],
    )
    .map_err(|error| error.to_string())?;
    Ok(())
}

fn refresh_notes_for_tag(conn: &Connection, tag_id: &str) -> Result<(), String> {
    for note_id in note_ids_for_tag(conn, tag_id)? {
        note_repository::refresh_note_fts(conn, &note_id)?;
    }
    Ok(())
}

fn map_tag(row: &Row<'_>) -> rusqlite::Result<Tag> {
    Ok(Tag {
        id: row.get("id")?,
        name: row.get("name")?,
        created_at: row.get("created_at")?,
        updated_at: row.get("updated_at")?,
    })
}

fn map_tag_with_count(row: &Row<'_>) -> rusqlite::Result<TagWithCount> {
    Ok(TagWithCount {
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
    use crate::core::note_repository::{create_note, delete_note, CreateNoteInput};
    use crate::core::topic_repository::{create_topic, set_note_topic};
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
    fn create_tag_trims_and_saves_the_display_name() {
        let conn = setup();
        let tag = create_tag(&conn, "  视频  ").unwrap();

        assert_eq!(tag.name, "视频");
    }

    #[test]
    fn create_tag_rejects_empty_duplicate_and_overlong_names() {
        let conn = setup();
        create_tag(&conn, "VB 小玩意").unwrap();

        assert!(create_tag(&conn, "   ").is_err());
        assert_eq!(create_tag(&conn, "vb小玩意").unwrap_err(), "标签名已存在。");
        assert_eq!(
            create_tag(&conn, "黑猫纸条箱灵感整理库").unwrap_err(),
            "名称太长了，最多 8 个汉字或 24 个英文字符。"
        );
    }

    #[test]
    fn rename_tag_preserves_relationships_and_reuses_the_same_id() {
        let mut conn = setup();
        let note = create_one(&mut conn, "需要打标签的纸条");
        let tag = create_tag(&conn, "视频").unwrap();
        add_tag_to_note(&mut conn, &note.id, &tag.id).unwrap();

        let renamed = rename_tag(&conn, &tag.id, "剪辑").unwrap();
        let related = list_notes_by_tag(&conn, &tag.id).unwrap();

        assert_eq!(renamed.id, tag.id);
        assert_eq!(renamed.name, "剪辑");
        assert_eq!(related.len(), 1);
        assert_eq!(related[0].id, note.id);
    }

    #[test]
    fn rename_tag_rejects_duplicate_normalized_names() {
        let conn = setup();
        let existing = create_tag(&conn, "VB 小玩意").unwrap();
        let other = create_tag(&conn, "视频").unwrap();

        assert_eq!(
            rename_tag(&conn, &other.id, "vb小玩意").unwrap_err(),
            "标签名已存在。"
        );
        assert_eq!(
            rename_tag(&conn, &existing.id, "VB小玩意").unwrap().name,
            "VB小玩意"
        );
    }

    #[test]
    fn add_tag_to_note_is_idempotent_and_updates_counts() {
        let mut conn = setup();
        let note = create_one(&mut conn, "标签计数纸条");
        let tag = create_tag(&conn, "产品想法").unwrap();

        add_tag_to_note(&mut conn, &note.id, &tag.id).unwrap();
        add_tag_to_note(&mut conn, &note.id, &tag.id).unwrap();

        let related = list_notes_by_tag(&conn, &tag.id).unwrap();
        let tags = list_tags(&conn).unwrap();
        assert_eq!(related.len(), 1);
        assert_eq!(tags[0].note_count, 1);
    }

    #[test]
    fn create_and_add_tag_to_note_creates_or_reuses_one_tag_atomically() {
        let mut conn = setup();
        let first_note = create_one(&mut conn, "第一张纸条");
        let second_note = create_one(&mut conn, "第二张纸条");

        let created = create_and_add_tag_to_note(&mut conn, &first_note.id, "VB 小玩意").unwrap();
        let reused = create_and_add_tag_to_note(&mut conn, &second_note.id, "vb小玩意").unwrap();

        assert_eq!(created.id, reused.id);
        assert_eq!(list_tags(&conn).unwrap().len(), 1);
        assert_eq!(list_notes_by_tag(&conn, &created.id).unwrap().len(), 2);
    }

    #[test]
    fn create_and_add_tag_to_note_rolls_back_the_tag_when_attachment_fails() {
        let mut conn = setup();
        let note = create_one(&mut conn, "已经有六个标签");
        for index in 0..MAX_TAGS_PER_NOTE {
            let tag = create_tag(&conn, &format!("tag-{index}")).unwrap();
            add_tag_to_note(&mut conn, &note.id, &tag.id).unwrap();
        }

        assert_eq!(
            create_and_add_tag_to_note(&mut conn, &note.id, "不会残留").unwrap_err(),
            "最多添加 6 个标签，请先移除一个标签。"
        );
        assert!(list_tags(&conn)
            .unwrap()
            .iter()
            .all(|tag| tag.name != "不会残留"));
    }

    #[test]
    fn list_notes_by_tag_returns_hydrated_notes() {
        let mut conn = setup();
        let note = create_one(&mut conn, "带完整整理信息的标签纸条");
        let selected_tag = create_tag(&conn, "托尔斯泰").unwrap();
        let other_tag = create_tag(&conn, "小标签").unwrap();
        let topic = create_topic(&conn, "新主题").unwrap();

        add_tag_to_note(&mut conn, &note.id, &selected_tag.id).unwrap();
        add_tag_to_note(&mut conn, &note.id, &other_tag.id).unwrap();
        set_note_topic(&mut conn, &note.id, Some(&topic.id)).unwrap();

        let related = list_notes_by_tag(&conn, &selected_tag.id).unwrap();

        assert_eq!(related.len(), 1);
        assert_eq!(
            related[0]
                .tags
                .iter()
                .map(|tag| tag.name.as_str())
                .collect::<Vec<_>>(),
            vec!["托尔斯泰", "小标签"]
        );
        assert_eq!(related[0].topic.as_ref().unwrap().name, "新主题");
    }

    #[test]
    fn add_tag_to_note_rejects_the_seventh_tag() {
        let mut conn = setup();
        let note = create_one(&mut conn, "最多六个标签");

        for index in 0..MAX_TAGS_PER_NOTE {
            let tag = create_tag(&conn, &format!("tag-{index}")).unwrap();
            add_tag_to_note(&mut conn, &note.id, &tag.id).unwrap();
        }
        let extra = create_tag(&conn, "extra").unwrap();

        assert_eq!(
            add_tag_to_note(&mut conn, &note.id, &extra.id).unwrap_err(),
            "最多添加 6 个标签，请先移除一个标签。"
        );
    }

    #[test]
    fn remove_tag_from_note_allows_a_note_to_be_untagged() {
        let mut conn = setup();
        let note = create_one(&mut conn, "可以没有标签");
        let tag = create_tag(&conn, "待看").unwrap();
        add_tag_to_note(&mut conn, &note.id, &tag.id).unwrap();

        remove_tag_from_note(&mut conn, &note.id, &tag.id).unwrap();

        let related = list_notes_by_tag(&conn, &tag.id).unwrap();
        let untagged = list_untagged_notes(&conn).unwrap();
        assert!(related.is_empty());
        assert_eq!(untagged.len(), 1);
        assert_eq!(untagged[0].id, note.id);
    }

    #[test]
    fn deleted_notes_are_excluded_from_tag_and_untagged_workbench_queries() {
        let mut conn = setup();
        let active = create_one(&mut conn, "日常纸条");
        let deleted = create_one(&mut conn, "回收站纸条");
        let tag = create_tag(&conn, "视频").unwrap();
        add_tag_to_note(&mut conn, &active.id, &tag.id).unwrap();
        add_tag_to_note(&mut conn, &deleted.id, &tag.id).unwrap();
        delete_note(&conn, &deleted.id).unwrap();

        let related = list_notes_by_tag(&conn, &tag.id).unwrap();
        let untagged_count = count_untagged_notes(&conn).unwrap();

        assert_eq!(related.len(), 1);
        assert_eq!(related[0].id, active.id);
        assert_eq!(untagged_count, 0);
    }

    #[test]
    fn untagged_workbench_handles_one_thousand_notes() {
        let mut conn = setup();
        for index in 0..1_000 {
            create_one(&mut conn, &format!("未打标规模纸条 {index}"));
        }

        assert_eq!(count_untagged_notes(&conn).unwrap(), 1_000);
        assert_eq!(list_untagged_notes(&conn).unwrap().len(), 1_000);
    }

    #[test]
    fn delete_tags_removes_relationships_without_deleting_notes() {
        let mut conn = setup();
        let note = create_one(&mut conn, "删除标签不删除纸条");
        let tag = create_tag(&conn, "视频").unwrap();
        add_tag_to_note(&mut conn, &note.id, &tag.id).unwrap();

        let deleted = delete_tags(&mut conn, std::slice::from_ref(&tag.id)).unwrap();

        assert_eq!(deleted, 1);
        assert!(note_repository::get_note(&conn, &note.id).is_ok());
        assert_eq!(count_untagged_notes(&conn).unwrap(), 1);
    }

    #[test]
    fn cleanup_empty_tags_deletes_only_tags_without_any_relationships() {
        let mut conn = setup();
        let note = create_one(&mut conn, "有关联的纸条");
        let used = create_tag(&conn, "已使用").unwrap();
        let empty = create_tag(&conn, "空标签").unwrap();
        add_tag_to_note(&mut conn, &note.id, &used.id).unwrap();

        let deleted = cleanup_empty_tags(&mut conn).unwrap();
        let remaining = list_tags(&conn).unwrap();

        assert_eq!(deleted, 1);
        assert!(get_tag(&conn, &empty.id).is_err());
        assert_eq!(remaining.len(), 1);
        assert_eq!(remaining[0].id, used.id);
    }

    #[test]
    fn trashed_relationships_still_prevent_empty_cleanup_until_the_note_is_purged() {
        let mut conn = setup();
        let note = create_one(&mut conn, "回收站里仍有关系");
        let tag = create_tag(&conn, "保留关系").unwrap();
        add_tag_to_note(&mut conn, &note.id, &tag.id).unwrap();
        delete_note(&conn, &note.id).unwrap();

        assert_eq!(cleanup_empty_tags(&mut conn).unwrap(), 0);
        assert!(get_tag(&conn, &tag.id).is_ok());
    }
}
