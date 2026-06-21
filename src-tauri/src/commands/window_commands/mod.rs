use std::sync::Mutex;
use tauri::{AppHandle, Manager, WebviewUrl};

#[cfg(not(target_os = "macos"))]
mod fallback;
#[cfg(target_os = "macos")]
mod macos;
mod pet_action;
mod pet_window;
mod positioning;
mod state;

pub use pet_window::{configure_pet_window, reveal_pet_window};

#[cfg(not(target_os = "macos"))]
use fallback::*;
#[cfg(target_os = "macos")]
use macos::{
    advance_pet_action_session, cancel_pet_action_reveal, refresh_application_icon,
    reset_pet_action_focus_tracking, restore_pet_action_session, schedule_application_icon_refresh,
    set_regular_activation_policy,
};
#[cfg(not(target_os = "macos"))]
use positioning::{cursor_action_position, pet_action_position};
use state::PetActionLifecycle;

#[cfg(target_os = "macos")]
use tauri_nspanel::ManagerExt;

static ACTIVE_PET_ACTION_LABEL: Mutex<Option<String>> = Mutex::new(None);
static PET_ACTION_TRANSITION: Mutex<()> = Mutex::new(());
static PET_ACTION_LIFECYCLE: Mutex<PetActionLifecycle> = Mutex::new(PetActionLifecycle::new());

#[derive(Clone, Copy)]
enum PetActionAnchor {
    Pet,
    Cursor,
}

fn pet_action_url(mode: &str) -> WebviewUrl {
    WebviewUrl::App(format!("?window=pet-action&mode={mode}").into())
}

fn is_pet_action_label(label: &str) -> bool {
    label == "pet-action" || label.starts_with("pet-action-")
}

#[tauri::command]
pub fn show_main_window(app: AppHandle) -> Result<(), String> {
    let window = app
        .get_webview_window("main")
        .ok_or_else(|| "主窗口不存在。".to_string())?;
    #[cfg(target_os = "macos")]
    set_regular_activation_policy(&window)?;
    window.show().map_err(|error| error.to_string())?;
    window.set_focus().map_err(|error| error.to_string())?;
    Ok(())
}

#[tauri::command]
pub fn show_pet_action(app: AppHandle, mode: String) -> Result<(), String> {
    pet_action::show_with_anchor(app, mode, PetActionAnchor::Pet)
}

pub fn show_pet_action_at_cursor(app: AppHandle, mode: String) -> Result<(), String> {
    pet_action::show_with_anchor(app, mode, PetActionAnchor::Cursor)
}

#[tauri::command]
pub fn mark_pet_action_ready(window: tauri::WebviewWindow, mode: String) -> Result<(), String> {
    pet_action::mark_ready(window, mode)
}

#[tauri::command]
pub fn hide_pet_action(app: AppHandle, window: tauri::WebviewWindow) -> Result<(), String> {
    pet_action::hide_by_label(app, window.label())
}

pub fn hide_pet_action_by_label(app: AppHandle, window_label: &str) -> Result<(), String> {
    pet_action::hide_by_label(app, window_label)
}

pub fn handle_pet_action_focus_changed(window_label: &str, focused: bool) -> bool {
    pet_action::handle_focus_changed(window_label, focused)
}

#[tauri::command]
pub fn hide_pet_window(app: AppHandle) -> Result<(), String> {
    let _transition = PET_ACTION_TRANSITION
        .lock()
        .map_err(|error| error.to_string())?;
    let active_label = ACTIVE_PET_ACTION_LABEL
        .lock()
        .map_err(|error| error.to_string())?
        .take();
    if let Some(action) = active_label
        .as_deref()
        .and_then(|label| app.get_webview_window(label))
    {
        #[cfg(target_os = "macos")]
        {
            cancel_pet_action_reveal();
            reset_pet_action_focus_tracking();
            advance_pet_action_session();
        }
        action.hide().map_err(|error| error.to_string())?;
        #[cfg(target_os = "macos")]
        restore_pet_action_session(&app)?;
        action.destroy().map_err(|error| error.to_string())?;
        #[cfg(target_os = "macos")]
        {
            refresh_application_icon(&app)?;
            schedule_application_icon_refresh(app.clone());
        }
        PET_ACTION_LIFECYCLE
            .lock()
            .map_err(|error| error.to_string())?
            .close();
    } else if active_label.is_some() {
        PET_ACTION_LIFECYCLE
            .lock()
            .map_err(|error| error.to_string())?
            .close();
        #[cfg(target_os = "macos")]
        restore_pet_action_session(&app)?;
    }

    #[cfg(target_os = "macos")]
    {
        let panel = app
            .get_webview_panel("pet")
            .map_err(|error| format!("{error:?}"))?;
        panel.hide();
        return Ok(());
    }

    #[cfg(not(target_os = "macos"))]
    let window = app
        .get_webview_window("pet")
        .ok_or_else(|| "桌宠窗口不存在。".to_string())?;
    #[cfg(not(target_os = "macos"))]
    window.hide().map_err(|error| error.to_string())?;
    #[cfg(not(target_os = "macos"))]
    Ok(())
}

#[tauri::command]
pub fn start_pet_drag(window: tauri::WebviewWindow) -> Result<(), String> {
    pet_window::start_pet_drag(window)
}

#[tauri::command]
pub fn exit_app(app: AppHandle) {
    app.exit(0);
}

#[cfg(test)]
mod tests {
    #[cfg(target_os = "macos")]
    #[test]
    fn action_window_joins_all_application_spaces_without_desktop_behavior() {
        use super::macos::pet_action_window_behavior;
        use tauri_nspanel::objc2_app_kit::NSWindowCollectionBehavior;

        let behavior = pet_action_window_behavior();
        assert!(behavior.contains(NSWindowCollectionBehavior::CanJoinAllSpaces));
        assert!(behavior.contains(NSWindowCollectionBehavior::Transient));
        assert!(behavior.contains(NSWindowCollectionBehavior::FullScreenAuxiliary));
        assert!(behavior.contains(NSWindowCollectionBehavior::CanJoinAllApplications));
        assert!(!behavior.contains(NSWindowCollectionBehavior::MoveToActiveSpace));
        assert!(!behavior.contains(NSWindowCollectionBehavior::Stationary));
    }

    #[cfg(target_os = "macos")]
    #[test]
    fn overlay_panels_stay_below_system_popup_windows() {
        use super::macos::overlay_panel_level;
        use tauri_nspanel::objc2_app_kit::NSPopUpMenuWindowLevel;

        assert!(overlay_panel_level() < NSPopUpMenuWindowLevel as i64);
    }

    #[cfg(target_os = "macos")]
    #[test]
    fn action_only_becomes_key_after_async_activation_while_reveal_is_requested() {
        use super::macos::should_finalize_pet_action_focus;

        assert!(!should_finalize_pet_action_focus(false, true));
        assert!(!should_finalize_pet_action_focus(true, false));
        assert!(should_finalize_pet_action_focus(true, true));
    }

    #[cfg(target_os = "macos")]
    #[test]
    fn an_already_active_policy_is_not_treated_as_a_failed_transition() {
        use super::macos::activation_policy_request_succeeded;

        assert!(activation_policy_request_succeeded(true, false));
        assert!(activation_policy_request_succeeded(false, true));
        assert!(!activation_policy_request_succeeded(false, false));
    }

    #[cfg(target_os = "macos")]
    #[test]
    fn action_session_restores_the_policy_that_existed_before_opening() {
        use super::macos::PetActionSessionContext;
        use tauri_nspanel::objc2_app_kit::NSApplicationActivationPolicy;

        assert_eq!(
            PetActionSessionContext {
                previous_foreground_pid: Some(42),
                restore_regular_policy: true,
                main_was_visible: false,
            }
            .restored_activation_policy(),
            NSApplicationActivationPolicy::Regular
        );
        assert_eq!(
            PetActionSessionContext {
                previous_foreground_pid: Some(42),
                restore_regular_policy: false,
                main_was_visible: false,
            }
            .restored_activation_policy(),
            NSApplicationActivationPolicy::Accessory
        );
    }

    #[test]
    fn only_a_focused_pet_action_requests_close_after_losing_focus() {
        use super::handle_pet_action_focus_changed;

        assert!(!handle_pet_action_focus_changed("main", true));
        assert!(!handle_pet_action_focus_changed("main", false));
        assert!(!handle_pet_action_focus_changed("pet-action-99", false));
        assert!(!handle_pet_action_focus_changed("pet-action-99", true));
        #[cfg(target_os = "macos")]
        super::macos::set_pet_action_reveal_requested_for_test(true);
        assert!(handle_pet_action_focus_changed("pet-action-99", false));
        assert!(!handle_pet_action_focus_changed("pet-action-99", false));
        #[cfg(target_os = "macos")]
        super::macos::set_pet_action_reveal_requested_for_test(false);
    }
}
