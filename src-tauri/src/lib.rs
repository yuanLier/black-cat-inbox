mod commands;
mod core;
mod db;
mod shortcuts;
mod tray;

use db::AppState;
use tauri::{webview::PageLoadEvent, Manager};
use tauri_plugin_global_shortcut::{GlobalShortcutExt, ShortcutState};

fn should_hide_on_close(window_label: &str) -> bool {
    window_label == "main"
}

fn should_reveal_pet_after_load(window_label: &str, event: PageLoadEvent) -> bool {
    window_label == "pet" && event == PageLoadEvent::Finished
}

pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_nspanel::init())
        .plugin(
            tauri_plugin_global_shortcut::Builder::new()
                .with_handler(|app, shortcut, event| {
                    if event.state() != ShortcutState::Pressed {
                        return;
                    }
                    if let Some(mode) = shortcuts::mode_for_shortcut(shortcut) {
                        if let Err(error) = commands::window_commands::show_pet_action_at_cursor(
                            app.clone(),
                            mode.to_string(),
                        ) {
                            eprintln!("failed to open pet action from global shortcut: {error}");
                        }
                    }
                })
                .build(),
        )
        .setup(|app| {
            let state = AppState::new(app.handle())?;
            app.manage(state);
            if let Err(error) = tray::setup_app_menu(app.handle()) {
                eprintln!("failed to setup app menu: {error}");
            }
            if let Err(error) = commands::window_commands::configure_pet_window(app.handle()) {
                eprintln!("failed to configure pet window: {error}");
            }
            for (shortcut, mode) in shortcuts::configured_shortcuts() {
                if let Err(error) = app.global_shortcut().register(shortcut) {
                    eprintln!("failed to register global shortcut for {mode}: {error}");
                }
            }
            Ok(())
        })
        .on_page_load(|webview, payload| {
            if should_reveal_pet_after_load(webview.label(), payload.event()) {
                if let Err(error) =
                    commands::window_commands::reveal_pet_window(webview.app_handle())
                {
                    eprintln!("failed to reveal pet window after page load: {error}");
                }
            }
        })
        .on_window_event(|window, event| {
            if let tauri::WindowEvent::Focused(focused) = event {
                if commands::window_commands::handle_pet_action_focus_changed(
                    window.label(),
                    *focused,
                ) {
                    let app = window.app_handle().clone();
                    let label = window.label().to_string();
                    tauri::async_runtime::spawn_blocking(move || {
                        if let Err(error) =
                            commands::window_commands::hide_pet_action_by_label(app, &label)
                        {
                            eprintln!("failed to hide pet action after focus loss: {error}");
                        }
                    });
                }
            }

            if should_hide_on_close(window.label()) {
                if let tauri::WindowEvent::CloseRequested { api, .. } = event {
                    api.prevent_close();
                    if let Err(error) = window.hide() {
                        eprintln!("failed to hide main window: {error}");
                    }
                }
            }
        })
        .invoke_handler(tauri::generate_handler![
            commands::note_commands::create_note,
            commands::note_commands::list_notes,
            commands::note_commands::get_note,
            commands::note_commands::update_note_text,
            commands::note_commands::toggle_favorite,
            commands::note_commands::delete_note,
            commands::note_commands::restore_note,
            commands::note_commands::purge_trash,
            commands::organization_commands::list_tags,
            commands::organization_commands::create_tag,
            commands::organization_commands::rename_tag,
            commands::organization_commands::delete_tags,
            commands::organization_commands::add_tag_to_note,
            commands::organization_commands::create_and_add_tag_to_note,
            commands::organization_commands::remove_tag_from_note,
            commands::organization_commands::list_notes_by_tag,
            commands::organization_commands::list_untagged_notes,
            commands::organization_commands::count_untagged_notes,
            commands::organization_commands::list_topics,
            commands::organization_commands::create_topic,
            commands::organization_commands::rename_topic,
            commands::organization_commands::delete_topics,
            commands::organization_commands::set_note_topic,
            commands::organization_commands::create_and_set_note_topic,
            commands::organization_commands::clear_note_topic,
            commands::organization_commands::list_notes_by_topic,
            commands::organization_commands::list_unclassified_notes,
            commands::organization_commands::count_unclassified_notes,
            commands::search_commands::search_notes,
            commands::settings_commands::get_settings,
            commands::settings_commands::update_settings,
            commands::window_commands::show_main_window,
            commands::window_commands::show_pet_action,
            commands::window_commands::mark_pet_action_ready,
            commands::window_commands::hide_pet_action,
            commands::window_commands::hide_pet_window,
            commands::window_commands::start_pet_drag,
            commands::window_commands::exit_app
        ])
        .run(tauri::generate_context!())
        .expect("failed to run black cat inbox");
}

#[cfg(test)]
mod tests {
    use super::{should_hide_on_close, should_reveal_pet_after_load};
    use serde_json::Value;
    use tauri::webview::PageLoadEvent;

    #[test]
    fn only_main_window_uses_hide_on_close_behavior() {
        assert!(should_hide_on_close("main"));
        assert!(!should_hide_on_close("pet"));
    }

    #[test]
    fn pet_is_revealed_only_after_its_page_finishes_loading() {
        assert!(!should_reveal_pet_after_load("pet", PageLoadEvent::Started));
        assert!(should_reveal_pet_after_load("pet", PageLoadEvent::Finished));
        assert!(!should_reveal_pet_after_load(
            "pet-action",
            PageLoadEvent::Finished
        ));
    }

    #[test]
    fn pet_is_static_while_action_window_is_created_per_session() {
        let config: Value = serde_json::from_str(include_str!("../tauri.conf.json")).unwrap();
        let windows = config["app"]["windows"].as_array().unwrap();
        let pet = windows
            .iter()
            .find(|window| window["label"] == "pet")
            .unwrap();
        assert_eq!(pet["visible"], false);
        assert_eq!(pet["acceptFirstMouse"], true);
        assert_eq!(pet["transparent"], true);
        assert!(windows.iter().all(|window| window["label"] != "pet-action"));

        let capability: Value =
            serde_json::from_str(include_str!("../capabilities/window-drag.json")).unwrap();
        assert!(capability["windows"]
            .as_array()
            .unwrap()
            .iter()
            .any(|label| label == "pet-action-*"));

        assert!(config["bundle"]["icon"]
            .as_array()
            .unwrap()
            .iter()
            .any(|icon| icon == "icons/icon.png"));
    }
}
