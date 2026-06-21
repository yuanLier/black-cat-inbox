use tauri_plugin_global_shortcut::{Code, Modifiers, Shortcut};

pub const CAPTURE_SHORTCUT: &str = "CmdOrCtrl+Shift+I";
pub const SEARCH_SHORTCUT: &str = "CmdOrCtrl+Shift+K";

#[cfg(target_os = "macos")]
const PRIMARY_MODIFIER: Modifiers = Modifiers::SUPER;

#[cfg(not(target_os = "macos"))]
const PRIMARY_MODIFIER: Modifiers = Modifiers::CONTROL;

pub fn configured_shortcuts() -> [(Shortcut, &'static str); 2] {
    let modifiers = PRIMARY_MODIFIER | Modifiers::SHIFT;
    [
        (Shortcut::new(Some(modifiers), Code::KeyI), "capture"),
        (Shortcut::new(Some(modifiers), Code::KeyK), "search"),
    ]
}

pub fn mode_for_shortcut(shortcut: &Shortcut) -> Option<&'static str> {
    configured_shortcuts()
        .into_iter()
        .find_map(|(candidate, mode)| (candidate == *shortcut).then_some(mode))
}

#[cfg(test)]
mod tests {
    use super::{configured_shortcuts, mode_for_shortcut};
    use tauri_plugin_global_shortcut::{Code, Modifiers};

    #[test]
    fn maps_the_global_capture_and_search_shortcuts() {
        let [(capture, capture_mode), (search, search_mode)] = configured_shortcuts();
        assert_eq!(capture.key, Code::KeyI);
        assert_eq!(search.key, Code::KeyK);
        assert!(capture.mods.contains(Modifiers::SHIFT));
        assert_eq!(capture_mode, "capture");
        assert_eq!(search_mode, "search");
        assert_eq!(mode_for_shortcut(&capture), Some("capture"));
        assert_eq!(mode_for_shortcut(&search), Some("search"));
    }
}
