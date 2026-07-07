use chrono::Utc;
use rusqlite::{params, Connection, OptionalExtension};
use std::{fs, path::PathBuf, sync::Mutex};
use tauri::{AppHandle, Manager};

struct Migration {
    version: &'static str,
    sql: &'static str,
}

const MIGRATIONS: &[Migration] = &[
    Migration {
        version: "001_init",
        sql: include_str!("migrations/001_init.sql"),
    },
    Migration {
        version: "002_tags",
        sql: include_str!("migrations/002_tags.sql"),
    },
    Migration {
        version: "003_topics",
        sql: include_str!("migrations/003_topics.sql"),
    },
];

pub struct AppState {
    pub conn: Mutex<Connection>,
}

impl AppState {
    pub fn new(app: &AppHandle) -> Result<Self, String> {
        let db_path = database_path(app)?;
        if let Some(parent) = db_path.parent() {
            fs::create_dir_all(parent).map_err(|error| error.to_string())?;
        }

        let mut conn = Connection::open(db_path).map_err(|error| error.to_string())?;
        conn.pragma_update(None, "foreign_keys", "ON")
            .map_err(|error| error.to_string())?;
        run_migrations(&mut conn)?;

        Ok(Self {
            conn: Mutex::new(conn),
        })
    }
}

fn database_path(app: &AppHandle) -> Result<PathBuf, String> {
    let mut dir = app
        .path()
        .app_data_dir()
        .map_err(|error| error.to_string())?;
    dir.push("black-cat-inbox.sqlite3");
    Ok(dir)
}

pub(crate) fn run_migrations(conn: &mut Connection) -> Result<(), String> {
    conn.execute_batch(
        "CREATE TABLE IF NOT EXISTS schema_migrations (
          version TEXT PRIMARY KEY,
          applied_at TEXT NOT NULL
        );",
    )
    .map_err(|error| error.to_string())?;

    for migration in MIGRATIONS {
        let applied = conn
            .query_row(
                "SELECT 1 FROM schema_migrations WHERE version = ?1",
                params![migration.version],
                |_| Ok(()),
            )
            .optional()
            .map_err(|error| error.to_string())?
            .is_some();

        if applied {
            continue;
        }

        let tx = conn.transaction().map_err(|error| error.to_string())?;
        tx.execute_batch(migration.sql)
            .map_err(|error| error.to_string())?;
        tx.execute(
            "INSERT INTO schema_migrations (version, applied_at) VALUES (?1, ?2)",
            params![migration.version, Utc::now().to_rfc3339()],
        )
        .map_err(|error| error.to_string())?;
        tx.commit().map_err(|error| error.to_string())?;
    }

    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn setup() -> Connection {
        let conn = Connection::open_in_memory().unwrap();
        conn.pragma_update(None, "foreign_keys", "ON").unwrap();
        conn
    }

    #[test]
    fn migrations_create_the_organization_schema_on_empty_databases() {
        let mut conn = setup();
        run_migrations(&mut conn).unwrap();

        let tag_table_exists: i64 = conn
            .query_row(
                "SELECT COUNT(*) FROM sqlite_master WHERE type = 'table' AND name = 'tags'",
                [],
                |row| row.get(0),
            )
            .unwrap();
        let note_tags_table_exists: i64 = conn
            .query_row(
                "SELECT COUNT(*) FROM sqlite_master WHERE type = 'table' AND name = 'note_tags'",
                [],
                |row| row.get(0),
            )
            .unwrap();
        let topic_table_exists: i64 = conn
            .query_row(
                "SELECT COUNT(*) FROM sqlite_master WHERE type = 'table' AND name = 'topics'",
                [],
                |row| row.get(0),
            )
            .unwrap();
        let topic_column_exists: i64 = conn
            .query_row(
                "SELECT COUNT(*) FROM pragma_table_info('notes') WHERE name = 'topic_id'",
                [],
                |row| row.get(0),
            )
            .unwrap();

        assert_eq!(tag_table_exists, 1);
        assert_eq!(note_tags_table_exists, 1);
        assert_eq!(topic_table_exists, 1);
        assert_eq!(topic_column_exists, 1);
    }

    #[test]
    fn migrations_upgrade_existing_v0_databases_without_losing_notes() {
        let mut conn = setup();
        conn.execute_batch(include_str!("migrations/001_init.sql"))
            .unwrap();
        conn.execute(
            "INSERT INTO notes (id, created_at, updated_at, raw_text, source, digest_status)
             VALUES ('note-1', '2026-07-08T00:00:00Z', '2026-07-08T00:00:00Z', '旧库纸条', 'quick_capture', 'undigested')",
            [],
        )
        .unwrap();

        run_migrations(&mut conn).unwrap();

        let note_count: i64 = conn
            .query_row(
                "SELECT COUNT(*) FROM notes WHERE id = 'note-1'",
                [],
                |row| row.get(0),
            )
            .unwrap();
        let tag_table_exists: i64 = conn
            .query_row(
                "SELECT COUNT(*) FROM sqlite_master WHERE type = 'table' AND name = 'tags'",
                [],
                |row| row.get(0),
            )
            .unwrap();
        let topic_column_exists: i64 = conn
            .query_row(
                "SELECT COUNT(*) FROM pragma_table_info('notes') WHERE name = 'topic_id'",
                [],
                |row| row.get(0),
            )
            .unwrap();

        assert_eq!(note_count, 1);
        assert_eq!(tag_table_exists, 1);
        assert_eq!(topic_column_exists, 1);
    }

    #[test]
    fn migrations_are_idempotent() {
        let mut conn = setup();
        run_migrations(&mut conn).unwrap();
        run_migrations(&mut conn).unwrap();

        let applied_count: i64 = conn
            .query_row("SELECT COUNT(*) FROM schema_migrations", [], |row| {
                row.get(0)
            })
            .unwrap();
        assert_eq!(applied_count, MIGRATIONS.len() as i64);
    }
}
