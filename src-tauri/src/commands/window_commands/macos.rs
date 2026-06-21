use tauri_nspanel::objc2_app_kit::{NSFloatingWindowLevel, NSWindowCollectionBehavior};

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
