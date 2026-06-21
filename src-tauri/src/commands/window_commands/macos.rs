use std::{
    sync::{
        atomic::{AtomicBool, AtomicU64, Ordering},
        Mutex,
    },
    thread,
    time::Duration,
};

use tauri::{AppHandle, Manager, WebviewWindowBuilder};
use tauri_nspanel::{
    objc2::{AllocAnyThread, MainThreadMarker},
    objc2_app_kit::{
        NSApplication, NSApplicationActivationOptions, NSApplicationActivationPolicy,
        NSEvent as AppKitEvent, NSFloatingWindowLevel, NSImage, NSRunningApplication, NSScreen,
        NSWindow as AppKitWindow, NSWindowCollectionBehavior, NSWorkspace,
    },
    objc2_foundation::{NSData, NSPoint, NSRect},
};

use super::{
    pet_action_url,
    positioning::{appkit_cursor_action_top_left, appkit_pet_action_top_left},
    PetActionAnchor,
};

pub(super) fn pet_action_window_behavior() -> NSWindowCollectionBehavior {
    NSWindowCollectionBehavior::CanJoinAllSpaces
        | NSWindowCollectionBehavior::FullScreenAuxiliary
        | NSWindowCollectionBehavior::CanJoinAllApplications
        | NSWindowCollectionBehavior::IgnoresCycle
        | NSWindowCollectionBehavior::Transient
}

pub(super) fn overlay_panel_level() -> i64 {
    NSFloatingWindowLevel as i64
}

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub(super) struct PetActionSessionContext {
    pub(super) previous_foreground_pid: Option<i32>,
    pub(super) restore_regular_policy: bool,
    pub(super) main_was_visible: bool,
}

impl PetActionSessionContext {
    pub(super) fn restored_activation_policy(self) -> NSApplicationActivationPolicy {
        if self.restore_regular_policy {
            NSApplicationActivationPolicy::Regular
        } else {
            NSApplicationActivationPolicy::Accessory
        }
    }
}

static PET_ACTION_SESSION_CONTEXT: Mutex<Option<PetActionSessionContext>> = Mutex::new(None);
static PET_ACTION_REVEAL_REQUESTED: AtomicBool = AtomicBool::new(false);
static PET_ACTION_HAS_FOCUS: AtomicBool = AtomicBool::new(false);
static PET_ACTION_SESSION: AtomicU64 = AtomicU64::new(0);

pub(super) fn next_pet_action_session_label() -> (u64, String) {
    let session = PET_ACTION_SESSION.fetch_add(1, Ordering::SeqCst) + 1;
    (session, format!("pet-action-{session}"))
}

pub(super) fn set_pet_action_session(session: u64) {
    PET_ACTION_SESSION.store(session, Ordering::SeqCst);
}

pub(super) fn advance_pet_action_session() {
    PET_ACTION_SESSION.fetch_add(1, Ordering::SeqCst);
}

pub(super) fn cancel_pet_action_reveal() {
    PET_ACTION_REVEAL_REQUESTED.store(false, Ordering::SeqCst);
}

pub(super) fn reset_pet_action_focus_tracking() {
    PET_ACTION_HAS_FOCUS.store(false, Ordering::SeqCst);
}

pub(super) fn mark_pet_action_focused() {
    PET_ACTION_HAS_FOCUS.store(true, Ordering::SeqCst);
}

pub(super) fn should_close_focused_pet_action() -> bool {
    PET_ACTION_HAS_FOCUS.swap(false, Ordering::SeqCst)
        && PET_ACTION_REVEAL_REQUESTED.load(Ordering::SeqCst)
}

pub(super) fn should_finalize_pet_action_focus(
    application_is_active: bool,
    reveal_is_still_requested: bool,
) -> bool {
    application_is_active && reveal_is_still_requested
}

#[cfg(test)]
pub(super) fn set_pet_action_reveal_requested_for_test(requested: bool) {
    PET_ACTION_REVEAL_REQUESTED.store(requested, Ordering::SeqCst);
}

pub(super) fn activation_policy_request_succeeded(
    is_already_desired: bool,
    change_succeeded: bool,
) -> bool {
    is_already_desired || change_succeeded
}

pub(super) fn ensure_activation_policy(
    application: &NSApplication,
    desired: NSApplicationActivationPolicy,
) -> bool {
    let is_already_desired = application.activationPolicy() == desired;
    if is_already_desired {
        apply_application_icon(application);
        return activation_policy_request_succeeded(true, false);
    }
    let changed = application.setActivationPolicy(desired);
    apply_application_icon(application);
    activation_policy_request_succeeded(false, changed)
}

fn apply_application_icon(application: &NSApplication) {
    let data = NSData::with_bytes(include_bytes!("../../../icons/icon.png"));
    if let Some(icon) = NSImage::initWithData(NSImage::alloc(), &data) {
        unsafe { application.setApplicationIconImage(Some(&icon)) };
    }
}

fn refresh_application_icon_on_main_thread() {
    let mtm = MainThreadMarker::new().expect("must run on the AppKit main thread");
    apply_application_icon(&NSApplication::sharedApplication(mtm));
}

pub(super) fn refresh_application_icon(app: &AppHandle) -> Result<(), String> {
    if MainThreadMarker::new().is_some() {
        refresh_application_icon_on_main_thread();
        return Ok(());
    }

    let (sender, receiver) = std::sync::mpsc::sync_channel(1);
    app.run_on_main_thread(move || {
        refresh_application_icon_on_main_thread();
        let _ = sender.send(());
    })
    .map_err(|error| error.to_string())?;
    receiver.recv().map_err(|error| error.to_string())
}

pub(super) fn schedule_application_icon_refresh(app: AppHandle) {
    thread::spawn(move || {
        thread::sleep(Duration::from_millis(80));
        let _ = refresh_application_icon(&app);
    });
}

fn point_is_inside_rect(point: NSPoint, rect: NSRect) -> bool {
    point.x >= rect.origin.x
        && point.x < rect.origin.x + rect.size.width
        && point.y >= rect.origin.y
        && point.y < rect.origin.y + rect.size.height
}

fn visible_frame_for_point(mtm: MainThreadMarker, point: NSPoint) -> Option<NSRect> {
    let screens = NSScreen::screens(mtm);
    for index in 0..screens.count() {
        let screen = screens.objectAtIndex(index);
        if point_is_inside_rect(point, screen.frame()) {
            return Some(screen.visibleFrame());
        }
    }
    NSScreen::mainScreen(mtm).map(|screen| screen.visibleFrame())
}

fn position_pet_action_on_main_thread(
    action_window: usize,
    pet_window: Option<usize>,
    anchor: PetActionAnchor,
) -> Result<(), String> {
    let action = unsafe { &*(action_window as *const AppKitWindow) };
    let action_frame = action.frame();
    let action_size = (action_frame.size.width, action_frame.size.height);
    let mtm = MainThreadMarker::new().expect("must run on the AppKit main thread");
    let top_left = match anchor {
        PetActionAnchor::Cursor => {
            let cursor = AppKitEvent::mouseLocation();
            visible_frame_for_point(mtm, cursor)
                .map(|visible| {
                    appkit_cursor_action_top_left(
                        (cursor.x, cursor.y),
                        action_size,
                        (
                            visible.origin.x,
                            visible.origin.y,
                            visible.size.width,
                            visible.size.height,
                        ),
                    )
                })
                .ok_or_else(|| "无法获取光标所在显示器。".to_string())?
        }
        PetActionAnchor::Pet => {
            let pet =
                unsafe { &*(pet_window.expect("pet window required") as *const AppKitWindow) };
            let pet_frame = pet.frame();
            let pet_center = NSPoint::new(
                pet_frame.origin.x + pet_frame.size.width / 2.0,
                pet_frame.origin.y + pet_frame.size.height / 2.0,
            );
            visible_frame_for_point(mtm, pet_center)
                .map(|visible| {
                    appkit_pet_action_top_left(
                        (pet_frame.origin.x, pet_frame.origin.y),
                        (pet_frame.size.width, pet_frame.size.height),
                        action_size,
                        (
                            visible.origin.x,
                            visible.origin.y,
                            visible.size.width,
                            visible.size.height,
                        ),
                    )
                })
                .ok_or_else(|| "无法获取桌宠所在显示器。".to_string())?
        }
    };
    action.setFrameTopLeftPoint(NSPoint::new(top_left.0, top_left.1));
    Ok(())
}

pub(super) fn position_pet_action_native(
    app: &AppHandle,
    action: &tauri::WebviewWindow,
    anchor: PetActionAnchor,
) -> Result<(), String> {
    let action_window = action.ns_window().map_err(|error| error.to_string())? as usize;
    let pet_window = match anchor {
        PetActionAnchor::Pet => Some(
            app.get_webview_window("pet")
                .ok_or_else(|| "桌宠窗口不存在。".to_string())?
                .ns_window()
                .map_err(|error| error.to_string())? as usize,
        ),
        PetActionAnchor::Cursor => None,
    };

    if MainThreadMarker::new().is_some() {
        return position_pet_action_on_main_thread(action_window, pet_window, anchor);
    }

    let (sender, receiver) = std::sync::mpsc::sync_channel(1);
    action
        .run_on_main_thread(move || {
            let _ = sender.send(position_pet_action_on_main_thread(
                action_window,
                pet_window,
                anchor,
            ));
        })
        .map_err(|error| error.to_string())?;
    receiver.recv().map_err(|error| error.to_string())?
}

fn build_pet_action_on_main_thread(app: &AppHandle, label: &str, mode: &str) -> Result<(), String> {
    let mtm = MainThreadMarker::new().expect("must run on the AppKit main thread");
    let application = NSApplication::sharedApplication(mtm);
    if !ensure_activation_policy(&application, NSApplicationActivationPolicy::Accessory) {
        return Err("无法准备黑猫交互窗的激活模式。".to_string());
    }

    let window = WebviewWindowBuilder::new(app, label, pet_action_url(mode))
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
        .map_err(|error| error.to_string())?;

    let native_window = window.ns_window().map_err(|error| error.to_string())?;
    let native_window = unsafe { &*(native_window as *const AppKitWindow) };
    native_window.setLevel(overlay_panel_level() as isize);
    native_window.setCollectionBehavior(pet_action_window_behavior());
    Ok(())
}

pub(super) fn create_pet_action_window(
    app: &AppHandle,
    label: &str,
    mode: &str,
) -> Result<tauri::WebviewWindow, String> {
    if MainThreadMarker::new().is_some() {
        build_pet_action_on_main_thread(app, label, mode)?;
    } else {
        let app_on_main = app.clone();
        let label_on_main = label.to_string();
        let mode_on_main = mode.to_string();
        let (sender, receiver) = std::sync::mpsc::sync_channel(1);
        app.run_on_main_thread(move || {
            let _ = sender.send(build_pet_action_on_main_thread(
                &app_on_main,
                &label_on_main,
                &mode_on_main,
            ));
        })
        .map_err(|error| error.to_string())?;
        receiver.recv().map_err(|error| error.to_string())??;
    }

    app.get_webview_window(label)
        .ok_or_else(|| "黑猫交互窗口创建失败。".to_string())
}

fn request_pet_action_activation_on_main_thread(action_window: usize) -> Result<bool, String> {
    let mtm = MainThreadMarker::new().expect("must run on the AppKit main thread");
    let application = NSApplication::sharedApplication(mtm);
    let action = unsafe { &*(action_window as *const AppKitWindow) };
    #[cfg(debug_assertions)]
    log_pet_action_debug_state("before", action);
    PET_ACTION_REVEAL_REQUESTED.store(true, Ordering::SeqCst);
    if !ensure_activation_policy(&application, NSApplicationActivationPolicy::Accessory) {
        PET_ACTION_REVEAL_REQUESTED.store(false, Ordering::SeqCst);
        return Err("无法将黑猫交互窗切换为浮层激活模式。".to_string());
    }
    // Re-apply the all-Spaces behavior after switching the app-level policy so
    // WindowServer builds the window representation for the user's active Space.
    action.setCollectionBehavior(pet_action_window_behavior());
    application.activate();
    #[cfg(debug_assertions)]
    log_pet_action_debug_state("after_activate_request", action);

    if should_finalize_pet_action_focus(
        application.isActive(),
        PET_ACTION_REVEAL_REQUESTED.load(Ordering::SeqCst),
    ) {
        action.orderFrontRegardless();
        action.makeKeyAndOrderFront(None);
        #[cfg(debug_assertions)]
        log_pet_action_debug_state("after_immediate_key", action);
        return Ok(true);
    }

    Ok(false)
}

fn schedule_pet_action_focus_after_activation(action: &tauri::WebviewWindow, session: u64) {
    let pending_action = action.clone();
    thread::spawn(move || {
        for _ in 0..50 {
            thread::sleep(Duration::from_millis(10));
            if PET_ACTION_SESSION.load(Ordering::SeqCst) != session {
                return;
            }
            let (sender, receiver) = std::sync::mpsc::sync_channel(1);
            let action_on_main = pending_action.clone();
            if pending_action
                .run_on_main_thread(move || {
                    if PET_ACTION_SESSION.load(Ordering::SeqCst) != session {
                        let _ = sender.send(true);
                        return;
                    }
                    let result = action_on_main
                        .ns_window()
                        .map(|action_window| {
                            let action = unsafe { &*(action_window as *const AppKitWindow) };
                            let mtm = MainThreadMarker::new()
                                .expect("must run on the AppKit main thread");
                            let application = NSApplication::sharedApplication(mtm);
                            if should_finalize_pet_action_focus(
                                application.isActive(),
                                PET_ACTION_REVEAL_REQUESTED.load(Ordering::SeqCst)
                                    && PET_ACTION_SESSION.load(Ordering::SeqCst) == session,
                            ) {
                                // Activation is asynchronous. Keep the activating window hidden
                                // until AppKit confirms activation, then MoveToActiveSpace and
                                // establish the key window/WebKit IME context in one step.
                                action.orderFrontRegardless();
                                action.makeKeyAndOrderFront(None);
                                #[cfg(debug_assertions)]
                                log_pet_action_debug_state("after_deferred_key", action);
                                true
                            } else {
                                !PET_ACTION_REVEAL_REQUESTED.load(Ordering::SeqCst)
                            }
                        })
                        .unwrap_or(true);
                    let _ = sender.send(result);
                })
                .is_err()
            {
                break;
            }
            if receiver.recv().unwrap_or(true) {
                return;
            }
        }
        #[cfg(debug_assertions)]
        if pet_action_debug_enabled() {
            eprintln!("[pet-action-debug] activation timed out before the window became key");
        }
    });
}

pub(super) fn reveal_pet_action(action: &tauri::WebviewWindow) -> Result<(), String> {
    let session = PET_ACTION_SESSION.load(Ordering::SeqCst);
    let action_window = action.ns_window().map_err(|error| error.to_string())? as usize;
    if MainThreadMarker::new().is_some() {
        let focused = request_pet_action_activation_on_main_thread(action_window)?;
        if !focused {
            schedule_pet_action_focus_after_activation(action, session);
        }
        return Ok(());
    }

    let (sender, receiver) = std::sync::mpsc::sync_channel(1);
    action
        .run_on_main_thread(move || {
            let _ = sender.send(request_pet_action_activation_on_main_thread(action_window));
        })
        .map_err(|error| error.to_string())?;
    let focused = receiver.recv().map_err(|error| error.to_string())??;
    if !focused {
        schedule_pet_action_focus_after_activation(action, session);
    }
    Ok(())
}

fn capture_pet_action_session_context_on_main_thread(
    main_was_visible: bool,
) -> PetActionSessionContext {
    let previous_foreground_pid = NSWorkspace::sharedWorkspace()
        .frontmostApplication()
        .map(|application| application.processIdentifier())
        .filter(|pid| *pid != std::process::id() as i32);
    let mtm = MainThreadMarker::new().expect("must run on the AppKit main thread");
    let application = NSApplication::sharedApplication(mtm);
    PetActionSessionContext {
        previous_foreground_pid,
        restore_regular_policy: application.activationPolicy()
            == NSApplicationActivationPolicy::Regular,
        main_was_visible,
    }
}

pub(super) fn ensure_pet_action_session_context(app: &AppHandle) -> Result<(), String> {
    let context = PET_ACTION_SESSION_CONTEXT
        .lock()
        .map_err(|error| error.to_string())?;
    if context.is_some() {
        return Ok(());
    }
    drop(context);
    let captured = capture_pet_action_session_context(app)?;
    *PET_ACTION_SESSION_CONTEXT
        .lock()
        .map_err(|error| error.to_string())? = Some(captured);
    Ok(())
}

fn capture_pet_action_session_context(app: &AppHandle) -> Result<PetActionSessionContext, String> {
    let main_was_visible = app
        .get_webview_window("main")
        .map(|window| window.is_visible().map_err(|error| error.to_string()))
        .transpose()?
        .unwrap_or(false);
    if MainThreadMarker::new().is_some() {
        return Ok(capture_pet_action_session_context_on_main_thread(
            main_was_visible,
        ));
    }

    let (sender, receiver) = std::sync::mpsc::sync_channel(1);
    app.run_on_main_thread(move || {
        let _ = sender.send(capture_pet_action_session_context_on_main_thread(
            main_was_visible,
        ));
    })
    .map_err(|error| error.to_string())?;
    receiver.recv().map_err(|error| error.to_string())
}

#[cfg(debug_assertions)]
pub(super) fn pet_action_debug_enabled() -> bool {
    std::env::var_os("BLACK_CAT_WINDOW_DEBUG").is_some()
}

#[cfg(debug_assertions)]
pub(super) fn log_pet_action_debug_state(stage: &str, action: &AppKitWindow) {
    if !pet_action_debug_enabled() {
        return;
    }
    let mtm = MainThreadMarker::new().expect("must run on the AppKit main thread");
    let application = NSApplication::sharedApplication(mtm);
    let frontmost_pid = NSWorkspace::sharedWorkspace()
        .frontmostApplication()
        .map(|frontmost| frontmost.processIdentifier());
    eprintln!(
        "[pet-action-debug] stage={stage} app_active={} activation_policy={:?} frontmost_pid={frontmost_pid:?} self_pid={} visible={} key={} active_space={} level={} behavior={:?} occlusion={:?}",
        application.isActive(),
        application.activationPolicy(),
        std::process::id(),
        action.isVisible(),
        action.isKeyWindow(),
        action.isOnActiveSpace(),
        action.level(),
        action.collectionBehavior(),
        action.occlusionState(),
    );
}

fn restore_pet_action_session_on_main_thread(context: PetActionSessionContext) {
    let mtm = MainThreadMarker::new().expect("must run on the AppKit main thread");
    let application = NSApplication::sharedApplication(mtm);
    let _ = ensure_activation_policy(&application, context.restored_activation_policy());
}

fn finish_restoring_pet_action_session_on_main_thread(
    context: PetActionSessionContext,
    hidden_main_window: Option<usize>,
) {
    restore_pet_action_session_on_main_thread(context);
    if !context.main_was_visible {
        if let Some(hidden_main_window) = hidden_main_window {
            let main = unsafe { &*(hidden_main_window as *const AppKitWindow) };
            main.orderOut(None);
        }
    }
    if let Some(previous_pid) = context.previous_foreground_pid {
        if let Some(application) =
            NSRunningApplication::runningApplicationWithProcessIdentifier(previous_pid)
        {
            application.activateWithOptions(NSApplicationActivationOptions::empty());
        }
    }
}

pub(super) fn restore_pet_action_session(app: &AppHandle) -> Result<(), String> {
    let context = PET_ACTION_SESSION_CONTEXT
        .lock()
        .map_err(|error| error.to_string())?
        .take();
    let Some(context) = context else {
        return Ok(());
    };
    let hidden_main_window = if context.main_was_visible {
        None
    } else {
        app.get_webview_window("main")
            .and_then(|window| window.ns_window().ok())
            .map(|window| window as usize)
    };
    if MainThreadMarker::new().is_some() {
        finish_restoring_pet_action_session_on_main_thread(context, hidden_main_window);
        return Ok(());
    }

    let (sender, receiver) = std::sync::mpsc::sync_channel(1);
    app.run_on_main_thread(move || {
        finish_restoring_pet_action_session_on_main_thread(context, hidden_main_window);
        let _ = sender.send(());
    })
    .map_err(|error| error.to_string())?;
    receiver.recv().map_err(|error| error.to_string())
}

pub(super) fn set_regular_activation_policy(window: &tauri::WebviewWindow) -> Result<(), String> {
    if MainThreadMarker::new().is_some() {
        let mtm = MainThreadMarker::new().expect("must run on the AppKit main thread");
        return ensure_activation_policy(
            &NSApplication::sharedApplication(mtm),
            NSApplicationActivationPolicy::Regular,
        )
        .then_some(())
        .ok_or_else(|| "无法恢复纸条箱后台的应用激活模式。".to_string());
    }

    let (sender, receiver) = std::sync::mpsc::sync_channel(1);
    window
        .run_on_main_thread(move || {
            let mtm = MainThreadMarker::new().expect("must run on the AppKit main thread");
            let changed = ensure_activation_policy(
                &NSApplication::sharedApplication(mtm),
                NSApplicationActivationPolicy::Regular,
            );
            let _ = sender.send(changed);
        })
        .map_err(|error| error.to_string())?;
    receiver
        .recv()
        .map_err(|error| error.to_string())?
        .then_some(())
        .ok_or_else(|| "无法恢复纸条箱后台的应用激活模式。".to_string())
}
