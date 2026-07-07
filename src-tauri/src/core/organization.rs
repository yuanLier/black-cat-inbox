#![allow(dead_code)]

use rusqlite::{params, Connection, OptionalExtension};

pub(crate) const MAX_ORGANIZATION_NAME_UNITS: usize = 24;

pub(crate) fn validate_organization_name(
    value: &str,
    empty_message: &str,
) -> Result<(String, String), String> {
    let name = value.trim().to_string();
    if name.is_empty() {
        return Err(empty_message.to_string());
    }
    if name.chars().any(|ch| ch.is_control()) {
        return Err("名称不能包含控制字符。".to_string());
    }
    if display_width_units(&name) > MAX_ORGANIZATION_NAME_UNITS {
        return Err("名称太长了，最多 8 个汉字或 24 个英文字符。".to_string());
    }
    let normalized_name = normalize_organization_name(&name);
    if normalized_name.is_empty() {
        return Err(empty_message.to_string());
    }
    Ok((name, normalized_name))
}

pub(crate) fn normalize_organization_name(value: &str) -> String {
    value
        .trim()
        .chars()
        .filter(|ch| !ch.is_whitespace())
        .flat_map(|ch| ch.to_lowercase())
        .collect()
}

pub(crate) fn display_width_units(value: &str) -> usize {
    value
        .chars()
        .map(|ch| if ch.is_ascii() { 1 } else { 3 })
        .sum()
}

pub(crate) fn ensure_note_can_be_organized(conn: &Connection, note_id: &str) -> Result<(), String> {
    let is_deleted = conn
        .query_row(
            "SELECT is_deleted FROM notes WHERE id = ?1",
            params![note_id],
            |row| row.get::<_, i64>(0),
        )
        .optional()
        .map_err(|error| error.to_string())?
        .ok_or_else(|| "纸条不存在。".to_string())?;

    if is_deleted == 1 {
        return Err("请先恢复纸条，再整理标签和主题。".to_string());
    }

    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn normalization_ignores_case_and_whitespace() {
        assert_eq!(normalize_organization_name(" VB 小玩意 "), "vb小玩意");
        assert_eq!(normalize_organization_name("AI"), "ai");
    }

    #[test]
    fn display_width_counts_chinese_as_three_units() {
        assert_eq!(display_width_units("black cat"), 9);
        assert_eq!(display_width_units("黑猫纸条箱"), 15);
    }

    #[test]
    fn validation_rejects_names_over_twenty_four_display_units() {
        assert!(validate_organization_name("黑猫纸条箱灵感库", "空").is_ok());
        assert!(validate_organization_name("黑猫纸条箱灵感整理", "空").is_err());
        assert!(validate_organization_name("abcdefghijklmnopqrstuvwx", "空").is_ok());
        assert!(validate_organization_name("abcdefghijklmnopqrstuvwxy", "空").is_err());
    }
}
