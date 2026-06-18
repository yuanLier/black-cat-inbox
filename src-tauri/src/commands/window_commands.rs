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
        NSEvent as AppKitEvent, NSWindow as AppKitWindow, NSWindowCollectionBehavior,
        NSWindowStyleMask,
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
#[tauri::command]
pub fn set_pet_expanded(window: tauri::WebviewWindow, expanded: bool) -> Result<(), String> {
    let ns_window = window.ns_window().map_err(|error| error.to_string())? as usize;
    window
        .run_on_main_thread(move || {
            let native_window = unsafe { &*(ns_window as *const AppKitWindow) };
            let mut frame = native_window.frame();
            let target_width = if expanded { 560.0 } else { 380.0 };
            let target_height = if expanded { 520.0 } else { 230.0 };
            frame.origin.x += frame.size.width - target_width;
            frame.size.width = target_width;
            frame.size.height = target_height;
            native_window.setFrame_display(frame, true);
            native_window.orderFrontRegardless();
        })
        .map_err(|error| error.to_string())
}

#[cfg(not(target_os = "macos"))]
#[tauri::command]
pub fn set_pet_expanded(window: tauri::WebviewWindow, expanded: bool) -> Result<(), String> {
    let size = if expanded {
        tauri::LogicalSize::new(560.0, 520.0)
    } else {
        tauri::LogicalSize::new(380.0, 230.0)
    };
    window.set_size(size).map_err(|error| error.to_string())
}

#[cfg(target_os = "macos")]
pub fn configure_pet_window(app: &AppHandle) -> Result<(), String> {
    let window = app
        .get_webview_window("pet")
        .ok_or_else(|| "桌宠窗口不存在。".to_string())?;
    let panel = window
        .to_panel::<PetPanel>()
        .map_err(|error| error.to_string())?;

    panel.set_level(1000);
    panel.set_floating_panel(true);
    panel.set_becomes_key_only_if_needed(false);
    panel.set_hides_on_deactivate(false);
    panel.set_works_when_modal(true);
    panel.set_released_when_closed(false);
    panel.set_has_shadow(false);
    panel.set_opaque(false);
    panel.set_transparent(true);
    panel.set_style_mask(NSWindowStyleMask::Borderless | NSWindowStyleMask::NonactivatingPanel);
    panel.set_collection_behavior(
        NSWindowCollectionBehavior::CanJoinAllSpaces
            | NSWindowCollectionBehavior::FullScreenAuxiliary
            | NSWindowCollectionBehavior::CanJoinAllApplications
            | NSWindowCollectionBehavior::IgnoresCycle
            | NSWindowCollectionBehavior::Stationary,
    );
    panel.order_front_regardless();
    Ok(())
}

#[cfg(not(target_os = "macos"))]
pub fn configure_pet_window(_app: &AppHandle) -> Result<(), String> {
    Ok(())
}

#[tauri::command]
pub fn show_main_window(app: AppHandle) -> Result<(), String> {
    let window = app
        .get_webview_window("main")
        .ok_or_else(|| "主窗口不存在。".to_string())?;
    window.show().map_err(|error| error.to_string())?;
    window.set_focus().map_err(|error| error.to_string())?;
    Ok(())
}

#[tauri::command]
pub fn hide_pet_window(app: AppHandle) -> Result<(), String> {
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

#[cfg(target_os = "macos")]
#[tauri::command]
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
#[tauri::command]
pub fn start_pet_drag(window: tauri::WebviewWindow) -> Result<(), String> {
    window.start_dragging().map_err(|error| error.to_string())
}

#[tauri::command]
pub fn exit_app(app: AppHandle) {
    app.exit(0);
}
