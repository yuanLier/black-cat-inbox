use tauri::{AppHandle, Manager};

#[cfg(target_os = "macos")]
use std::{
    sync::atomic::{AtomicBool, Ordering},
    thread,
    time::Duration,
};

#[cfg(target_os = "macos")]
use tauri_nspanel::{
    objc2_app_kit::{
        NSEvent as AppKitEvent, NSFloatingWindowLevel, NSWindow as AppKitWindow,
        NSWindowCollectionBehavior, NSWindowStyleMask,
    },
    tauri_panel, ManagerExt, WebviewWindowExt,
};

#[cfg(target_os = "macos")]
tauri_panel! {
    panel!(PetPanel {
        config: {
            can_become_key_window: true,
            can_become_main_window: false,
            becomes_key_only_if_needed: false,
            is_floating_panel: true,
            hides_on_deactivate: false,
            works_when_modal: true
        }
    })
}

#[cfg(target_os = "macos")]
static PET_DRAG_ACTIVE: AtomicBool = AtomicBool::new(false);

#[cfg(target_os = "macos")]
static PET_MOVE_PENDING: AtomicBool = AtomicBool::new(false);

#[cfg(target_os = "macos")]
fn pet_panel_behavior() -> NSWindowCollectionBehavior {
    NSWindowCollectionBehavior::CanJoinAllSpaces
        | NSWindowCollectionBehavior::FullScreenAuxiliary
        | NSWindowCollectionBehavior::CanJoinAllApplications
        | NSWindowCollectionBehavior::IgnoresCycle
        | NSWindowCollectionBehavior::Stationary
}

#[cfg(target_os = "macos")]
fn overlay_panel_level() -> i64 {
    NSFloatingWindowLevel as i64
}

#[cfg(target_os = "macos")]
fn pet_style_mask() -> NSWindowStyleMask {
    NSWindowStyleMask::Borderless | NSWindowStyleMask::NonactivatingPanel
}

#[cfg(target_os = "macos")]
pub fn configure_pet_window(app: &AppHandle) -> Result<(), String> {
    let window = app
        .get_webview_window("pet")
        .ok_or_else(|| "桌宠窗口不存在。".to_string())?;
    let panel = window
        .to_panel::<PetPanel>()
        .map_err(|error| error.to_string())?;

    panel.set_level(overlay_panel_level());
    panel.set_floating_panel(true);
    panel.set_becomes_key_only_if_needed(false);
    panel.set_hides_on_deactivate(false);
    panel.set_works_when_modal(true);
    panel.set_released_when_closed(false);
    panel.set_has_shadow(false);
    panel.set_opaque(false);
    panel.set_transparent(true);
    panel.set_style_mask(pet_style_mask());
    panel.set_collection_behavior(pet_panel_behavior());
    super::refresh_application_icon(app)?;
    Ok(())
}

#[cfg(not(target_os = "macos"))]
pub fn configure_pet_window(_app: &AppHandle) -> Result<(), String> {
    Ok(())
}

#[cfg(target_os = "macos")]
pub fn reveal_pet_window(app: &AppHandle) -> Result<(), String> {
    let panel = app
        .get_webview_panel("pet")
        .map_err(|error| format!("{error:?}"))?;
    panel.order_front_regardless();
    Ok(())
}

#[cfg(not(target_os = "macos"))]
pub fn reveal_pet_window(app: &AppHandle) -> Result<(), String> {
    let window = app
        .get_webview_window("pet")
        .ok_or_else(|| "桌宠窗口不存在。".to_string())?;
    window.show().map_err(|error| error.to_string())
}

#[cfg(target_os = "macos")]
pub fn start_pet_drag(window: tauri::WebviewWindow) -> Result<(), String> {
    if PET_DRAG_ACTIVE.swap(true, Ordering::SeqCst) {
        return Ok(());
    }

    let ns_window = window.ns_window().map_err(|error| error.to_string())? as usize;
    let drag_window = window.clone();
    window
        .run_on_main_thread(move || {
            let native_window = unsafe { &*(ns_window as *const AppKitWindow) };
            native_window.orderFrontRegardless();
            let mouse = AppKitEvent::mouseLocation();
            let frame = native_window.frame();
            let offset_x = mouse.x - frame.origin.x;
            let offset_y = mouse.y - (frame.origin.y + frame.size.height);

            thread::spawn(move || {
                while PET_DRAG_ACTIVE.load(Ordering::SeqCst) {
                    if PET_MOVE_PENDING.swap(true, Ordering::SeqCst) {
                        thread::sleep(Duration::from_millis(4));
                        continue;
                    }
                    let frame_window = drag_window.clone();
                    let result = drag_window.run_on_main_thread(move || {
                        if AppKitEvent::pressedMouseButtons() & 1 == 0 {
                            PET_DRAG_ACTIVE.store(false, Ordering::SeqCst);
                            PET_MOVE_PENDING.store(false, Ordering::SeqCst);
                            return;
                        }

                        let mut top_left = AppKitEvent::mouseLocation();
                        top_left.x -= offset_x;
                        top_left.y -= offset_y;
                        let native_window = unsafe {
                            &*(frame_window.ns_window().expect("pet window unavailable")
                                as *const AppKitWindow)
                        };
                        native_window.setFrameTopLeftPoint(top_left);
                        PET_MOVE_PENDING.store(false, Ordering::SeqCst);
                    });

                    if result.is_err() {
                        PET_DRAG_ACTIVE.store(false, Ordering::SeqCst);
                        PET_MOVE_PENDING.store(false, Ordering::SeqCst);
                        break;
                    }
                    thread::sleep(Duration::from_millis(8));
                }
            });
        })
        .map_err(|error| {
            PET_DRAG_ACTIVE.store(false, Ordering::SeqCst);
            error.to_string()
        })?;
    Ok(())
}

#[cfg(not(target_os = "macos"))]
pub fn start_pet_drag(window: tauri::WebviewWindow) -> Result<(), String> {
    window.start_dragging().map_err(|error| error.to_string())
}

#[cfg(test)]
mod tests {
    #[cfg(target_os = "macos")]
    #[test]
    fn pet_panel_joins_other_applications_and_spaces() {
        use super::pet_panel_behavior;
        use tauri_nspanel::objc2_app_kit::NSWindowCollectionBehavior;

        let behavior = pet_panel_behavior();
        assert!(behavior.contains(NSWindowCollectionBehavior::CanJoinAllSpaces));
        assert!(behavior.contains(NSWindowCollectionBehavior::FullScreenAuxiliary));
        assert!(behavior.contains(NSWindowCollectionBehavior::CanJoinAllApplications));
    }

    #[cfg(target_os = "macos")]
    #[test]
    fn pet_remains_nonactivating() {
        use super::pet_style_mask;
        use tauri_nspanel::objc2_app_kit::NSWindowStyleMask;

        assert!(pet_style_mask().contains(NSWindowStyleMask::NonactivatingPanel));
    }
}
