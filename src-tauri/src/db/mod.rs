use rusqlite::Connection;
use std::{fs, path::PathBuf, sync::Mutex};
use tauri::{AppHandle, Manager};

pub struct AppState {
    pub conn: Mutex<Connection>,
}

impl AppState {
    pub fn new(app: &AppHandle) -> Result<Self, String> {
        let db_path = database_path(app)?;
        if let Some(parent) = db_path.parent() {
            fs::create_dir_all(parent).map_err(|error| error.to_string())?;
        }

        let conn = Connection::open(db_path).map_err(|error| error.to_string())?;
        conn.pragma_update(None, "foreign_keys", "ON")
            .map_err(|error| error.to_string())?;
        conn.execute_batch(include_str!("migrations/001_init.sql"))
            .map_err(|error| error.to_string())?;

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
