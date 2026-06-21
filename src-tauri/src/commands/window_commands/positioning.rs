#[cfg(any(not(target_os = "macos"), test))]
use tauri::{PhysicalPosition, PhysicalSize};

fn clamp_f64(value: f64, min: f64, max: f64) -> f64 {
    value.max(min).min(max.max(min))
}

/// Returns the AppKit top-left point for a window centered on the cursor.
/// All inputs are logical AppKit points in the same bottom-left coordinate space.
#[cfg_attr(not(target_os = "macos"), allow(dead_code))]
pub(super) fn appkit_cursor_action_top_left(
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
pub(super) fn appkit_pet_action_top_left(
    pet_origin: (f64, f64),
    pet_size: (f64, f64),
    action_size: (f64, f64),
    visible_frame: (f64, f64, f64, f64),
) -> (f64, f64) {
    let (visible_x, visible_y, visible_width, visible_height) = visible_frame;
    let origin_x = clamp_f64(
        pet_origin.0 + pet_size.0 - action_size.0,
        visible_x,
        visible_x + visible_width - action_size.0,
    );
    let origin_y = clamp_f64(
        pet_origin.1,
        visible_y,
        visible_y + visible_height - action_size.1,
    );
    (origin_x, origin_y + action_size.1)
}

#[cfg(any(not(target_os = "macos"), test))]
fn clamp(value: i32, min: i32, max: i32) -> i32 {
    value.max(min).min(max.max(min))
}

#[cfg(any(not(target_os = "macos"), test))]
pub(super) fn pet_action_position(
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
pub(super) fn cursor_action_position(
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

#[cfg(test)]
mod tests {
    use super::{appkit_cursor_action_top_left, cursor_action_position, pet_action_position};
    use tauri::{PhysicalPosition, PhysicalSize};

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
}
