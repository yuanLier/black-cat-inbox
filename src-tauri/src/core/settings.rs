use rusqlite::{params, Connection};
use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppSettings {
    pub pet_visible: bool,
    pub capture_shortcut: String,
    pub search_shortcut: String,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct UpdateSettingsInput {
    pub pet_visible: Option<bool>,
    pub capture_shortcut: Option<String>,
    pub search_shortcut: Option<String>,
}

impl Default for AppSettings {
    fn default() -> Self {
        Self {
            pet_visible: true,
            capture_shortcut: crate::shortcuts::CAPTURE_SHORTCUT.to_string(),
            search_shortcut: crate::shortcuts::SEARCH_SHORTCUT.to_string(),
        }
    }
}

pub fn get_settings(conn: &Connection) -> Result<AppSettings, String> {
    let mut settings = AppSettings::default();
    let mut stmt = conn
        .prepare("SELECT key, value FROM settings")
        .map_err(|error| error.to_string())?;
    let rows = stmt
        .query_map([], |row| {
            Ok((row.get::<_, String>(0)?, row.get::<_, String>(1)?))
        })
        .map_err(|error| error.to_string())?;

    for row in rows {
        let (key, value) = row.map_err(|error| error.to_string())?;
        match key.as_str() {
            "pet_visible" => settings.pet_visible = value == "true",
            "capture_shortcut" => settings.capture_shortcut = value,
            "search_shortcut" => settings.search_shortcut = value,
            _ => {}
        }
    }

    Ok(settings)
}

pub fn update_settings(
    conn: &Connection,
    input: UpdateSettingsInput,
) -> Result<AppSettings, String> {
    if let Some(value) = input.pet_visible {
        set_value(conn, "pet_visible", if value { "true" } else { "false" })?;
    }
    if let Some(value) = input.capture_shortcut {
        set_value(conn, "capture_shortcut", &value)?;
    }
    if let Some(value) = input.search_shortcut {
        set_value(conn, "search_shortcut", &value)?;
    }

    get_settings(conn)
}

fn set_value(conn: &Connection, key: &str, value: &str) -> Result<(), String> {
    conn.execute(
        "INSERT INTO settings (key, value) VALUES (?1, ?2)
         ON CONFLICT(key) DO UPDATE SET value = excluded.value",
        params![key, value],
    )
    .map_err(|error| error.to_string())?;
    Ok(())
}
