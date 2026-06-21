use tauri::{AppHandle, WebviewWindowBuilder};

use super::pet_action_url;

pub(super) fn next_pet_action_session_label() -> String {
    let next = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|duration| duration.as_nanos())
        .unwrap_or_default();
    format!("pet-action-{next}")
}

pub(super) fn create_pet_action_window(
    app: &AppHandle,
    label: &str,
    mode: &str,
) -> Result<tauri::WebviewWindow, String> {
    WebviewWindowBuilder::new(app, label, pet_action_url(mode))
        .title("黑猫纸条箱")
        .inner_size(560.0, 520.0)
        .resizable(false)
        .decorations(false)
        .transparent(true)
        .visible(false)
        .always_on_top(true)
        .skip_taskbar(true)
        .shadow(false)
        .build()
        .map_err(|error| error.to_string())
}

pub(super) fn reveal_pet_action(action: &tauri::WebviewWindow) -> Result<(), String> {
    action.show().map_err(|error| error.to_string())?;
    action.set_focus().map_err(|error| error.to_string())
}
