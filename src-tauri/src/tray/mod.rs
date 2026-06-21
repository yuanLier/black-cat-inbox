#[allow(dead_code)]
pub const TRAY_LABEL: &str = "黑猫纸条箱";

pub const WAKE_PET_MENU_ID: &str = "wake-pet";

#[cfg(target_os = "macos")]
static DOCK_MENU_APP: std::sync::OnceLock<tauri::AppHandle> = std::sync::OnceLock::new();

pub fn setup_app_menu(app: &tauri::AppHandle) -> Result<(), String> {
    #[cfg(target_os = "macos")]
    {
        let _ = DOCK_MENU_APP.set(app.clone());
        setup_default_app_menu(app)?;
        setup_dock_menu(app)?;
    }

    #[cfg(not(target_os = "macos"))]
    {
        let _ = app;
    }

    Ok(())
}

#[cfg(target_os = "macos")]
fn setup_default_app_menu(app: &tauri::AppHandle) -> Result<(), String> {
    use tauri::menu::{Menu, MenuItem, MenuItemKind, PredefinedMenuItem};

    let menu = Menu::default(app).map_err(|error| error.to_string())?;
    let wake_pet = MenuItem::with_id(app, WAKE_PET_MENU_ID, "唤醒黑猫", true, None::<&str>)
        .map_err(|error| error.to_string())?;
    let separator = PredefinedMenuItem::separator(app).map_err(|error| error.to_string())?;
    if let Some(app_submenu) = menu
        .items()
        .map_err(|error| error.to_string())?
        .into_iter()
        .find_map(|item| match item {
            MenuItemKind::Submenu(submenu) => Some(submenu),
            _ => None,
        })
    {
        app_submenu
            .insert_items(&[&wake_pet, &separator], 4)
            .map_err(|error| error.to_string())?;
    }
    app.set_menu(menu).map_err(|error| error.to_string())?;
    app.on_menu_event(|app, event| {
        if event.id().as_ref() == WAKE_PET_MENU_ID {
            wake_pet_window(app);
        }
    });

    Ok(())
}

#[cfg(target_os = "macos")]
fn setup_dock_menu(app: &tauri::AppHandle) -> Result<(), String> {
    if tauri_nspanel::objc2_foundation::MainThreadMarker::new().is_some() {
        return install_dock_menu_on_main_thread();
    }

    let (sender, receiver) = std::sync::mpsc::sync_channel(1);
    app.run_on_main_thread(move || {
        let _ = sender.send(install_dock_menu_on_main_thread());
    })
    .map_err(|error| error.to_string())?;
    receiver.recv().map_err(|error| error.to_string())?
}

#[cfg(target_os = "macos")]
fn install_dock_menu_on_main_thread() -> Result<(), String> {
    use std::ffi::CStr;
    use tauri_nspanel::{
        objc2::{
            ffi,
            runtime::{AnyClass, AnyObject, Imp, Sel},
            sel,
        },
        objc2_app_kit::NSApplication,
        objc2_foundation::MainThreadMarker,
    };

    let mtm =
        MainThreadMarker::new().ok_or_else(|| "Dock 菜单必须在 AppKit 主线程安装。".to_string())?;
    let application = NSApplication::sharedApplication(mtm);
    let delegate = application
        .delegate()
        .ok_or_else(|| "无法获取 Tauri AppDelegate。".to_string())?;
    let delegate_object = delegate.as_ref() as *const _ as *const AnyObject;
    let delegate_class = unsafe { (*delegate_object).class() } as *const AnyClass as *mut AnyClass;
    let dock_menu_types =
        CStr::from_bytes_with_nul(b"@@:@\0").expect("valid Objective-C type encoding");
    let wake_action_types =
        CStr::from_bytes_with_nul(b"v@:@\0").expect("valid Objective-C type encoding");

    unsafe {
        ffi::class_replaceMethod(
            delegate_class,
            sel!(applicationDockMenu:),
            std::mem::transmute::<
                unsafe extern "C-unwind" fn(
                    &AnyObject,
                    Sel,
                    &NSApplication,
                )
                    -> *mut tauri_nspanel::objc2_app_kit::NSMenu,
                Imp,
            >(application_dock_menu),
            dock_menu_types.as_ptr(),
        );
        ffi::class_replaceMethod(
            delegate_class,
            sel!(wakeBlackCat:),
            std::mem::transmute::<unsafe extern "C-unwind" fn(&AnyObject, Sel, &AnyObject), Imp>(
                wake_black_cat,
            ),
            wake_action_types.as_ptr(),
        );
    }

    Ok(())
}

#[cfg(target_os = "macos")]
unsafe extern "C-unwind" fn application_dock_menu(
    target: &tauri_nspanel::objc2::runtime::AnyObject,
    _cmd: tauri_nspanel::objc2::runtime::Sel,
    _sender: &tauri_nspanel::objc2_app_kit::NSApplication,
) -> *mut tauri_nspanel::objc2_app_kit::NSMenu {
    use tauri_nspanel::{
        objc2::{rc::Retained, sel, MainThreadOnly},
        objc2_app_kit::{NSMenu, NSMenuItem},
        objc2_foundation::{MainThreadMarker, NSString},
    };

    let Some(mtm) = MainThreadMarker::new() else {
        return std::ptr::null_mut();
    };
    let menu = NSMenu::initWithTitle(NSMenu::alloc(mtm), &NSString::from_str(""));
    let item = unsafe {
        NSMenuItem::initWithTitle_action_keyEquivalent(
            NSMenuItem::alloc(mtm),
            &NSString::from_str("唤醒黑猫"),
            Some(sel!(wakeBlackCat:)),
            &NSString::from_str(""),
        )
    };
    unsafe {
        item.setTarget(Some(target));
    }
    menu.addItem(&item);

    Retained::autorelease_return(menu)
}

#[cfg(target_os = "macos")]
unsafe extern "C-unwind" fn wake_black_cat(
    _target: &tauri_nspanel::objc2::runtime::AnyObject,
    _cmd: tauri_nspanel::objc2::runtime::Sel,
    _sender: &tauri_nspanel::objc2::runtime::AnyObject,
) {
    if let Some(app) = DOCK_MENU_APP.get() {
        wake_pet_window(app);
    }
}

#[cfg(target_os = "macos")]
fn wake_pet_window(app: &tauri::AppHandle) {
    if let Err(error) = crate::commands::window_commands::reveal_pet_window(app) {
        eprintln!("failed to wake pet from dock menu: {error}");
    }
}
