use tauri::{AppHandle, Manager};

use super::*;

pub(super) fn show_with_anchor(
    app: AppHandle,
    mode: String,
    anchor: PetActionAnchor,
) -> Result<(), String> {
    let _transition = PET_ACTION_TRANSITION
        .lock()
        .map_err(|error| error.to_string())?;
    if mode != "capture" && mode != "search" {
        return Err("未知的黑猫交互模式。".to_string());
    }

    #[cfg(target_os = "macos")]
    PET_ACTION_HAS_FOCUS.store(false, Ordering::SeqCst);

    let existing_label = ACTIVE_PET_ACTION_LABEL
        .lock()
        .map_err(|error| error.to_string())?
        .take();
    if let Some(existing_label) = existing_label {
        #[cfg(target_os = "macos")]
        {
            PET_ACTION_REVEAL_REQUESTED.store(false, Ordering::SeqCst);
            PET_ACTION_SESSION.fetch_add(1, Ordering::SeqCst);
        }
        if let Some(existing) = app.get_webview_window(&existing_label) {
            existing.hide().map_err(|error| error.to_string())?;
            existing.destroy().map_err(|error| error.to_string())?;
        }
    }

    #[cfg(target_os = "macos")]
    {
        let context = PET_ACTION_SESSION_CONTEXT
            .lock()
            .map_err(|error| error.to_string())?;
        if context.is_none() {
            drop(context);
            let captured = capture_pet_action_session_context(&app)?;
            *PET_ACTION_SESSION_CONTEXT
                .lock()
                .map_err(|error| error.to_string())? = Some(captured);
        }
    }

    {
        let mut lifecycle = PET_ACTION_LIFECYCLE
            .lock()
            .map_err(|error| error.to_string())?;
        lifecycle.begin_creating();
    }

    #[cfg(target_os = "macos")]
    let (session, action_label) = next_pet_action_session_label();
    #[cfg(not(target_os = "macos"))]
    let action_label = next_pet_action_session_label();

    let action = match create_pet_action_window(&app, &action_label, &mode) {
        Ok(action) => action,
        Err(error) => {
            PET_ACTION_LIFECYCLE
                .lock()
                .map_err(|lock_error| lock_error.to_string())?
                .close();
            *ACTIVE_PET_ACTION_LABEL
                .lock()
                .map_err(|lock_error| lock_error.to_string())? = None;
            #[cfg(target_os = "macos")]
            let _ = restore_pet_action_session(&app);
            return Err(error);
        }
    };
    #[cfg(target_os = "macos")]
    PET_ACTION_SESSION.store(session, Ordering::SeqCst);
    *ACTIVE_PET_ACTION_LABEL
        .lock()
        .map_err(|error| error.to_string())? = Some(action_label.clone());
    PET_ACTION_LIFECYCLE
        .lock()
        .map_err(|error| error.to_string())?
        .request(&action_label, &mode);

    #[cfg(target_os = "macos")]
    {
        if let Err(error) = position_pet_action_native(&app, &action, anchor) {
            PET_ACTION_REVEAL_REQUESTED.store(false, Ordering::SeqCst);
            PET_ACTION_SESSION.fetch_add(1, Ordering::SeqCst);
            *ACTIVE_PET_ACTION_LABEL
                .lock()
                .map_err(|lock_error| lock_error.to_string())? = None;
            PET_ACTION_LIFECYCLE
                .lock()
                .map_err(|lock_error| lock_error.to_string())?
                .close();
            let _ = action.destroy();
            let _ = restore_pet_action_session(&app);
            return Err(error);
        }
        drop(action);
    }

    #[cfg(not(target_os = "macos"))]
    {
        let action_size = action.outer_size().map_err(|error| error.to_string())?;
        let position = match anchor {
            PetActionAnchor::Pet => {
                let pet = app
                    .get_webview_window("pet")
                    .ok_or_else(|| "桌宠窗口不存在。".to_string())?;
                let monitor = pet
                    .current_monitor()
                    .map_err(|error| error.to_string())?
                    .or(app.primary_monitor().map_err(|error| error.to_string())?)
                    .ok_or_else(|| "无法获取当前显示器。".to_string())?;
                pet_action_position(
                    pet.outer_position().map_err(|error| error.to_string())?,
                    pet.outer_size().map_err(|error| error.to_string())?,
                    action_size,
                    *monitor.position(),
                    *monitor.size(),
                )
            }
            PetActionAnchor::Cursor => {
                let cursor = app.cursor_position().map_err(|error| error.to_string())?;
                let monitor = app
                    .monitor_from_point(cursor.x, cursor.y)
                    .map_err(|error| error.to_string())?
                    .or(app.primary_monitor().map_err(|error| error.to_string())?)
                    .ok_or_else(|| "无法获取光标所在显示器。".to_string())?;
                cursor_action_position(cursor, action_size, *monitor.position(), *monitor.size())
            }
        };
        action
            .set_position(position)
            .map_err(|error| error.to_string())?;
    }
    Ok(())
}

pub(super) fn mark_ready(window: tauri::WebviewWindow, mode: String) -> Result<(), String> {
    let _transition = PET_ACTION_TRANSITION
        .lock()
        .map_err(|error| error.to_string())?;
    if !is_pet_action_label(window.label()) || (mode != "capture" && mode != "search") {
        return Err("无效的黑猫交互窗口。".to_string());
    }
    let active_label = ACTIVE_PET_ACTION_LABEL
        .lock()
        .map_err(|error| error.to_string())?
        .clone();
    if active_label.as_deref() != Some(window.label()) {
        return Ok(());
    }
    let should_reveal = PET_ACTION_LIFECYCLE
        .lock()
        .map_err(|error| error.to_string())?
        .mark_ready(window.label(), &mode);
    if should_reveal {
        PET_ACTION_LIFECYCLE
            .lock()
            .map_err(|error| error.to_string())?
            .start_revealing();
        reveal_pet_action(&window)?;
    }
    Ok(())
}

pub(super) fn hide_by_label(app: AppHandle, window_label: &str) -> Result<(), String> {
    let _transition = PET_ACTION_TRANSITION
        .lock()
        .map_err(|error| error.to_string())?;
    let active_label = ACTIVE_PET_ACTION_LABEL
        .lock()
        .map_err(|error| error.to_string())?
        .take();
    let Some(active_label) = active_label else {
        PET_ACTION_LIFECYCLE
            .lock()
            .map_err(|error| error.to_string())?
            .close();
        #[cfg(target_os = "macos")]
        restore_pet_action_session(&app)?;
        return Ok(());
    };
    if active_label != window_label {
        *ACTIVE_PET_ACTION_LABEL
            .lock()
            .map_err(|error| error.to_string())? = Some(active_label);
        return Ok(());
    }
    let Some(window) = app.get_webview_window(&active_label) else {
        PET_ACTION_LIFECYCLE
            .lock()
            .map_err(|error| error.to_string())?
            .close();
        #[cfg(target_os = "macos")]
        restore_pet_action_session(&app)?;
        return Ok(());
    };
    #[cfg(target_os = "macos")]
    {
        PET_ACTION_REVEAL_REQUESTED.store(false, Ordering::SeqCst);
        PET_ACTION_HAS_FOCUS.store(false, Ordering::SeqCst);
        PET_ACTION_SESSION.fetch_add(1, Ordering::SeqCst);
    }
    PET_ACTION_LIFECYCLE
        .lock()
        .map_err(|error| error.to_string())?
        .start_closing();
    window.hide().map_err(|error| error.to_string())?;
    #[cfg(target_os = "macos")]
    restore_pet_action_session(&app)?;
    window.destroy().map_err(|error| error.to_string())?;
    #[cfg(target_os = "macos")]
    {
        refresh_application_icon(&app)?;
        schedule_application_icon_refresh(app.clone());
    }
    PET_ACTION_LIFECYCLE
        .lock()
        .map_err(|error| error.to_string())?
        .close();
    Ok(())
}

pub(super) fn handle_focus_changed(window_label: &str, focused: bool) -> bool {
    if !is_pet_action_label(window_label) {
        return false;
    }
    #[cfg(target_os = "macos")]
    {
        if focused {
            PET_ACTION_HAS_FOCUS.store(true, Ordering::SeqCst);
            if let Ok(mut lifecycle) = PET_ACTION_LIFECYCLE.lock() {
                lifecycle.focus();
            }
            return false;
        }
        return PET_ACTION_HAS_FOCUS.swap(false, Ordering::SeqCst)
            && PET_ACTION_REVEAL_REQUESTED.load(Ordering::SeqCst);
    }
    #[cfg(not(target_os = "macos"))]
    {
        !focused
    }
}
