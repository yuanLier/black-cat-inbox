use std::sync::Mutex;
use tauri::{AppHandle, Manager, WebviewUrl, WebviewWindowBuilder};

#[cfg(any(not(target_os = "macos"), test))]
use tauri::{PhysicalPosition, PhysicalSize};

#[cfg(target_os = "macos")]
use std::{
    sync::atomic::{AtomicBool, AtomicU64, Ordering},
    thread,
    time::Duration,
};

#[cfg(target_os = "macos")]
use tauri_nspanel::{
    objc2::AllocAnyThread,
    objc2_app_kit::{
        NSApplication, NSApplicationActivationOptions, NSApplicationActivationPolicy,
        NSEvent as AppKitEvent, NSFloatingWindowLevel, NSImage, NSRunningApplication, NSScreen,
        NSWindow as AppKitWindow, NSWindowCollectionBehavior, NSWindowStyleMask, NSWorkspace,
    },
    objc2_foundation::NSData,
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
static PET_ACTION_REVEAL_REQUESTED: AtomicBool = AtomicBool::new(false);

#[cfg(target_os = "macos")]
static PET_ACTION_HAS_FOCUS: AtomicBool = AtomicBool::new(false);

#[cfg(target_os = "macos")]
static PET_ACTION_SESSION: AtomicU64 = AtomicU64::new(0);

#[cfg(target_os = "macos")]
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
struct PetActionSessionContext {
    previous_foreground_pid: Option<i32>,
    restore_regular_policy: bool,
    main_was_visible: bool,
}

#[cfg(target_os = "macos")]
impl PetActionSessionContext {
    fn restored_activation_policy(self) -> NSApplicationActivationPolicy {
        if self.restore_regular_policy {
            NSApplicationActivationPolicy::Regular
        } else {
            NSApplicationActivationPolicy::Accessory
        }
    }
}

#[cfg(target_os = "macos")]
static PET_ACTION_SESSION_CONTEXT: Mutex<Option<PetActionSessionContext>> = Mutex::new(None);

static ACTIVE_PET_ACTION_LABEL: Mutex<Option<String>> = Mutex::new(None);
static PET_ACTION_TRANSITION: Mutex<()> = Mutex::new(());

#[derive(Default)]
struct PetActionLifecycle {
    pending: Option<(String, String)>,
}

impl PetActionLifecycle {
    fn request(&mut self, label: &str, mode: &str) {
        self.pending = Some((label.to_string(), mode.to_string()));
    }

    fn mark_ready(&mut self, label: &str, mode: &str) -> bool {
        if self
            .pending
            .as_ref()
            .map(|(pending_label, pending_mode)| (pending_label.as_str(), pending_mode.as_str()))
            != Some((label, mode))
        {
            return false;
        }
        self.pending = None;
        true
    }

    fn close(&mut self) {
        self.pending = None;
    }
}

static PET_ACTION_LIFECYCLE: Mutex<PetActionLifecycle> =
    Mutex::new(PetActionLifecycle { pending: None });

#[cfg(target_os = "macos")]
fn pet_panel_behavior() -> NSWindowCollectionBehavior {
    NSWindowCollectionBehavior::CanJoinAllSpaces
        | NSWindowCollectionBehavior::FullScreenAuxiliary
        | NSWindowCollectionBehavior::CanJoinAllApplications
        | NSWindowCollectionBehavior::IgnoresCycle
        | NSWindowCollectionBehavior::Stationary
}

#[cfg(target_os = "macos")]
fn pet_action_window_behavior() -> NSWindowCollectionBehavior {
    NSWindowCollectionBehavior::CanJoinAllSpaces
        | NSWindowCollectionBehavior::FullScreenAuxiliary
        | NSWindowCollectionBehavior::CanJoinAllApplications
        | NSWindowCollectionBehavior::IgnoresCycle
        | NSWindowCollectionBehavior::Transient
}

#[cfg(target_os = "macos")]
fn overlay_panel_level() -> i64 {
    NSFloatingWindowLevel as i64
}

#[cfg(target_os = "macos")]
fn pet_style_mask() -> NSWindowStyleMask {
    NSWindowStyleMask::Borderless | NSWindowStyleMask::NonactivatingPanel
}

fn should_finalize_pet_action_focus(
    application_is_active: bool,
    reveal_is_still_requested: bool,
) -> bool {
    application_is_active && reveal_is_still_requested
}

fn activation_policy_request_succeeded(is_already_desired: bool, change_succeeded: bool) -> bool {
    is_already_desired || change_succeeded
}

#[cfg(target_os = "macos")]
fn ensure_activation_policy(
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

#[cfg(target_os = "macos")]
fn apply_application_icon(application: &NSApplication) {
    let data = NSData::with_bytes(include_bytes!("../../icons/icon.png"));
    if let Some(icon) = NSImage::initWithData(NSImage::alloc(), &data) {
        unsafe { application.setApplicationIconImage(Some(&icon)) };
    }
}

#[cfg(target_os = "macos")]
fn refresh_application_icon_on_main_thread() {
    let mtm = MainThreadMarker::new().expect("must run on the AppKit main thread");
    apply_application_icon(&NSApplication::sharedApplication(mtm));
}

#[cfg(target_os = "macos")]
fn refresh_application_icon(app: &AppHandle) -> Result<(), String> {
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

#[cfg(target_os = "macos")]
fn schedule_application_icon_refresh(app: AppHandle) {
    thread::spawn(move || {
        thread::sleep(Duration::from_millis(80));
        let _ = refresh_application_icon(&app);
    });
}

#[cfg(target_os = "macos")]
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

#[cfg(target_os = "macos")]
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

#[cfg(all(target_os = "macos", debug_assertions))]
fn log_pet_action_debug_state(stage: &str, action: &AppKitWindow) {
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

#[derive(Clone, Copy)]
enum PetActionAnchor {
    Pet,
    Cursor,
}

#[cfg(target_os = "macos")]
fn point_is_inside_rect(point: NSPoint, rect: NSRect) -> bool {
    point.x >= rect.origin.x
        && point.x < rect.origin.x + rect.size.width
        && point.y >= rect.origin.y
        && point.y < rect.origin.y + rect.size.height
}

#[cfg(target_os = "macos")]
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

fn clamp_f64(value: f64, min: f64, max: f64) -> f64 {
    value.max(min).min(max.max(min))
}

/// Returns the AppKit top-left point for a window centered on the cursor.
/// All inputs are logical AppKit points in the same bottom-left coordinate space.
#[cfg_attr(not(target_os = "macos"), allow(dead_code))]
fn appkit_cursor_action_top_left(
    cursor: (f64, f64),
    action_size: (f64, f64),
    visible_frame: (f64, f64, f64, f64),
) -> (f64, f64) {
    let (visible_x, visible_y, visible_width, visible_height) = visible_frame;
    let origin_x = clamp_f64(
        cursor.0 - action_size.0 / 2.0,
        visible_x,
        visible_x + visible_width - action_size.0,
    );
    let origin_y = clamp_f64(
        cursor.1 - action_size.1 / 2.0,
        visible_y,
        visible_y + visible_height - action_size.1,
    );
    (origin_x, origin_y + action_size.1)
}

#[cfg(target_os = "macos")]
fn appkit_pet_action_top_left(
    pet_frame: NSRect,
    action_size: (f64, f64),
    visible_frame: NSRect,
) -> (f64, f64) {
    let origin_x = clamp_f64(
        pet_frame.origin.x + pet_frame.size.width - action_size.0,
        visible_frame.origin.x,
        visible_frame.origin.x + visible_frame.size.width - action_size.0,
    );
    let origin_y = clamp_f64(
        pet_frame.origin.y,
        visible_frame.origin.y,
        visible_frame.origin.y + visible_frame.size.height - action_size.1,
    );
    (origin_x, origin_y + action_size.1)
}

#[cfg(target_os = "macos")]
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
                .map(|visible| appkit_pet_action_top_left(pet_frame, action_size, visible))
                .ok_or_else(|| "无法获取桌宠所在显示器。".to_string())?
        }
    };
    action.setFrameTopLeftPoint(NSPoint::new(top_left.0, top_left.1));
    Ok(())
}

#[cfg(target_os = "macos")]
fn position_pet_action_native(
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

#[cfg(any(not(target_os = "macos"), test))]
fn clamp(value: i32, min: i32, max: i32) -> i32 {
    value.max(min).min(max.max(min))
}

#[cfg(any(not(target_os = "macos"), test))]
fn pet_action_position(
    pet_position: PhysicalPosition<i32>,
    pet_size: PhysicalSize<u32>,
    action_size: PhysicalSize<u32>,
    monitor_position: PhysicalPosition<i32>,
    monitor_size: PhysicalSize<u32>,
) -> PhysicalPosition<i32> {
    let action_width = action_size.width as i32;
    let action_height = action_size.height as i32;
    let pet_right = pet_position.x + pet_size.width as i32;
    let pet_bottom = pet_position.y + pet_size.height as i32;
    let monitor_right = monitor_position.x + monitor_size.width as i32;
    let monitor_bottom = monitor_position.y + monitor_size.height as i32;

    let aligned_x = clamp(
        pet_right - action_width,
        monitor_position.x,
        monitor_right - action_width,
    );
    let aligned_y = clamp(
        pet_bottom - action_height,
        monitor_position.y,
        monitor_bottom - action_height,
    );
    PhysicalPosition::new(aligned_x, aligned_y)
}

#[cfg(any(not(target_os = "macos"), test))]
fn cursor_action_position(
    cursor: PhysicalPosition<f64>,
    action_size: PhysicalSize<u32>,
    monitor_position: PhysicalPosition<i32>,
    monitor_size: PhysicalSize<u32>,
) -> PhysicalPosition<i32> {
    let cursor_x = cursor.x.round() as i32;
    let cursor_y = cursor.y.round() as i32;
    let action_width = action_size.width as i32;
    let action_height = action_size.height as i32;
    let monitor_right = monitor_position.x + monitor_size.width as i32;
    let monitor_bottom = monitor_position.y + monitor_size.height as i32;

    let preferred_x = cursor_x - action_width / 2;
    let preferred_y = cursor_y - action_height / 2;

    PhysicalPosition::new(
        clamp(
            preferred_x,
            monitor_position.x,
            monitor_right - action_width,
        ),
        clamp(
            preferred_y,
            monitor_position.y,
            monitor_bottom - action_height,
        ),
    )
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
    let mtm = MainThreadMarker::new().expect("must run on the AppKit main thread");
    apply_application_icon(&NSApplication::sharedApplication(mtm));
    Ok(())
}

#[cfg(not(target_os = "macos"))]
pub fn configure_pet_window(_app: &AppHandle) -> Result<(), String> {
    Ok(())
}

fn pet_action_url(mode: &str) -> WebviewUrl {
    WebviewUrl::App(format!("?window=pet-action&mode={mode}").into())
}

fn is_pet_action_label(label: &str) -> bool {
    label == "pet-action" || label.starts_with("pet-action-")
}

#[cfg(target_os = "macos")]
fn next_pet_action_session_label() -> (u64, String) {
    let session = PET_ACTION_SESSION.fetch_add(1, Ordering::SeqCst) + 1;
    (session, format!("pet-action-{session}"))
}

#[cfg(not(target_os = "macos"))]
fn next_pet_action_session_label() -> String {
    let next = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|duration| duration.as_nanos())
        .unwrap_or_default();
    format!("pet-action-{next}")
}

#[cfg(target_os = "macos")]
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

#[cfg(target_os = "macos")]
fn create_pet_action_window(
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

#[cfg(not(target_os = "macos"))]
fn create_pet_action_window(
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

#[cfg(target_os = "macos")]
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

#[cfg(target_os = "macos")]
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
        eprintln!("[pet-action-debug] activation timed out before the window became key");
    });
}

#[cfg(target_os = "macos")]
fn reveal_pet_action(action: &tauri::WebviewWindow) -> Result<(), String> {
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

#[cfg(target_os = "macos")]
fn restore_pet_action_session_on_main_thread(context: PetActionSessionContext) {
    let mtm = MainThreadMarker::new().expect("must run on the AppKit main thread");
    let application = NSApplication::sharedApplication(mtm);
    let _ = ensure_activation_policy(&application, context.restored_activation_policy());
}

#[cfg(target_os = "macos")]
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

#[cfg(target_os = "macos")]
fn restore_pet_action_session(app: &AppHandle) -> Result<(), String> {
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

#[cfg(target_os = "macos")]
fn set_regular_activation_policy(window: &tauri::WebviewWindow) -> Result<(), String> {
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

#[cfg(not(target_os = "macos"))]
fn reveal_pet_action(action: &tauri::WebviewWindow) -> Result<(), String> {
    action.show().map_err(|error| error.to_string())?;
    action.set_focus().map_err(|error| error.to_string())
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
    show_pet_action_with_anchor(app, mode, PetActionAnchor::Pet)
}

pub fn show_pet_action_at_cursor(app: AppHandle, mode: String) -> Result<(), String> {
    show_pet_action_with_anchor(app, mode, PetActionAnchor::Cursor)
}

fn show_pet_action_with_anchor(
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
        lifecycle.close();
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

#[tauri::command]
pub fn mark_pet_action_ready(window: tauri::WebviewWindow, mode: String) -> Result<(), String> {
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
        reveal_pet_action(&window)?;
    }
    Ok(())
}

#[tauri::command]
pub fn hide_pet_action(app: AppHandle, window: tauri::WebviewWindow) -> Result<(), String> {
    hide_pet_action_by_label(app, window.label())
}

pub fn hide_pet_action_by_label(app: AppHandle, window_label: &str) -> Result<(), String> {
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

pub fn handle_pet_action_focus_changed(window_label: &str, focused: bool) -> bool {
    if !is_pet_action_label(window_label) {
        return false;
    }
    #[cfg(target_os = "macos")]
    {
        if focused {
            PET_ACTION_HAS_FOCUS.store(true, Ordering::SeqCst);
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
            PET_ACTION_REVEAL_REQUESTED.store(false, Ordering::SeqCst);
            PET_ACTION_HAS_FOCUS.store(false, Ordering::SeqCst);
            PET_ACTION_SESSION.fetch_add(1, Ordering::SeqCst);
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

#[cfg(test)]
mod tests {
    use super::{
        appkit_cursor_action_top_left, cursor_action_position, pet_action_position,
        PetActionLifecycle,
    };
    use tauri::{PhysicalPosition, PhysicalSize};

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
    fn action_window_joins_all_application_spaces_without_desktop_behavior() {
        use super::pet_action_window_behavior;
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
        use super::overlay_panel_level;
        use tauri_nspanel::objc2_app_kit::NSPopUpMenuWindowLevel;

        assert!(overlay_panel_level() < NSPopUpMenuWindowLevel as i64);
    }

    #[cfg(target_os = "macos")]
    #[test]
    fn pet_remains_nonactivating() {
        use super::pet_style_mask;
        use tauri_nspanel::objc2_app_kit::NSWindowStyleMask;

        assert!(pet_style_mask().contains(NSWindowStyleMask::NonactivatingPanel));
    }

    #[test]
    fn action_only_becomes_key_after_async_activation_while_reveal_is_requested() {
        use super::should_finalize_pet_action_focus;

        assert!(!should_finalize_pet_action_focus(false, true));
        assert!(!should_finalize_pet_action_focus(true, false));
        assert!(should_finalize_pet_action_focus(true, true));
    }

    #[test]
    fn an_already_active_policy_is_not_treated_as_a_failed_transition() {
        use super::activation_policy_request_succeeded;

        assert!(activation_policy_request_succeeded(true, false));
        assert!(activation_policy_request_succeeded(false, true));
        assert!(!activation_policy_request_succeeded(false, false));
    }

    #[cfg(target_os = "macos")]
    #[test]
    fn action_session_restores_the_policy_that_existed_before_opening() {
        use super::PetActionSessionContext;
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
        super::PET_ACTION_REVEAL_REQUESTED.store(true, std::sync::atomic::Ordering::SeqCst);
        assert!(handle_pet_action_focus_changed("pet-action-99", false));
        assert!(!handle_pet_action_focus_changed("pet-action-99", false));
        #[cfg(target_os = "macos")]
        super::PET_ACTION_REVEAL_REQUESTED.store(false, std::sync::atomic::Ordering::SeqCst);
    }

    #[test]
    fn aligns_action_with_the_pet_windows_bottom_right_corner() {
        let position = pet_action_position(
            PhysicalPosition::new(1200, 700),
            PhysicalSize::new(380, 230),
            PhysicalSize::new(560, 520),
            PhysicalPosition::new(0, 0),
            PhysicalSize::new(1920, 1080),
        );
        assert_eq!(position, PhysicalPosition::new(1020, 410));
    }

    #[test]
    fn clamps_the_aligned_action_to_the_monitor_bounds() {
        let position = pet_action_position(
            PhysicalPosition::new(1200, 100),
            PhysicalSize::new(380, 230),
            PhysicalSize::new(560, 520),
            PhysicalPosition::new(0, 0),
            PhysicalSize::new(1920, 1080),
        );
        assert_eq!(position, PhysicalPosition::new(1020, 0));
    }

    #[test]
    fn centers_the_action_on_the_cursor_when_space_is_available() {
        let position = cursor_action_position(
            PhysicalPosition::new(500.0, 300.0),
            PhysicalSize::new(560, 520),
            PhysicalPosition::new(0, 0),
            PhysicalSize::new(1920, 1080),
        );
        assert_eq!(position, PhysicalPosition::new(220, 40));
    }

    #[test]
    fn clamps_the_centered_action_inside_the_cursor_monitor() {
        let position = cursor_action_position(
            PhysicalPosition::new(3190.0, 900.0),
            PhysicalSize::new(560, 520),
            PhysicalPosition::new(1920, 0),
            PhysicalSize::new(1280, 1024),
        );
        assert_eq!(position, PhysicalPosition::new(2640, 504));
    }

    #[test]
    fn appkit_positioning_supports_a_negative_origin_external_display() {
        let top_left = appkit_cursor_action_top_left(
            (-900.0, 450.0),
            (560.0, 520.0),
            (-1920.0, 0.0, 1920.0, 1080.0),
        );

        assert_eq!(top_left, (-1180.0, 710.0));
    }

    #[test]
    fn appkit_positioning_clamps_to_the_visible_frame_not_full_screen() {
        let top_left = appkit_cursor_action_top_left(
            (1400.0, 890.0),
            (560.0, 520.0),
            (0.0, 23.0, 1440.0, 844.0),
        );

        assert_eq!(top_left, (880.0, 867.0));
    }

    #[test]
    fn action_only_reveals_after_the_requested_mode_is_ready() {
        let mut lifecycle = PetActionLifecycle::default();
        lifecycle.request("pet-action-1", "capture");
        assert!(!lifecycle.mark_ready("pet-action-1", "search"));
        assert!(!lifecycle.mark_ready("pet-action-2", "capture"));
        assert!(lifecycle.mark_ready("pet-action-1", "capture"));
        assert!(!lifecycle.mark_ready("pet-action-1", "capture"));
        lifecycle.close();
        assert!(!lifecycle.mark_ready("pet-action-1", "capture"));
    }
}
