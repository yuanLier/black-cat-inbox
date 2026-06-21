#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub(super) enum PetActionState {
    Idle,
    Creating,
    Loading,
    Ready,
    Revealing,
    Focused,
    Closing,
}

#[derive(Debug)]
pub(super) struct PetActionLifecycle {
    pending: Option<(String, String)>,
    state: PetActionState,
}

impl Default for PetActionLifecycle {
    fn default() -> Self {
        Self {
            pending: None,
            state: PetActionState::Idle,
        }
    }
}

impl PetActionLifecycle {
    pub(super) const fn new() -> Self {
        Self {
            pending: None,
            state: PetActionState::Idle,
        }
    }

    pub(super) fn begin_creating(&mut self) {
        self.pending = None;
        self.state = PetActionState::Creating;
    }

    pub(super) fn request(&mut self, label: &str, mode: &str) {
        self.pending = Some((label.to_string(), mode.to_string()));
        self.state = PetActionState::Loading;
    }

    pub(super) fn mark_ready(&mut self, label: &str, mode: &str) -> bool {
        if self
            .pending
            .as_ref()
            .map(|(pending_label, pending_mode)| (pending_label.as_str(), pending_mode.as_str()))
            != Some((label, mode))
        {
            return false;
        }
        self.pending = None;
        self.state = PetActionState::Ready;
        true
    }

    pub(super) fn start_revealing(&mut self) {
        if self.state == PetActionState::Ready {
            self.state = PetActionState::Revealing;
        }
    }

    pub(super) fn focus(&mut self) {
        self.state = PetActionState::Focused;
    }

    pub(super) fn close(&mut self) {
        self.pending = None;
        self.state = PetActionState::Idle;
    }

    pub(super) fn start_closing(&mut self) {
        self.pending = None;
        self.state = PetActionState::Closing;
    }

    #[cfg(test)]
    fn state(&self) -> PetActionState {
        self.state
    }
}

#[cfg(test)]
mod tests {
    use super::{PetActionLifecycle, PetActionState};

    #[test]
    fn action_only_reveals_after_the_requested_mode_is_ready() {
        let mut lifecycle = PetActionLifecycle::default();
        lifecycle.request("pet-action-1", "capture");
        assert_eq!(lifecycle.state(), PetActionState::Loading);

        assert!(!lifecycle.mark_ready("pet-action-1", "search"));
        assert!(!lifecycle.mark_ready("pet-action-2", "capture"));
        assert_eq!(lifecycle.state(), PetActionState::Loading);

        assert!(lifecycle.mark_ready("pet-action-1", "capture"));
        assert_eq!(lifecycle.state(), PetActionState::Ready);
        assert!(!lifecycle.mark_ready("pet-action-1", "capture"));
        lifecycle.close();
        assert_eq!(lifecycle.state(), PetActionState::Idle);
        assert!(!lifecycle.mark_ready("pet-action-1", "capture"));
    }

    #[test]
    fn lifecycle_tracks_create_reveal_focus_and_closing_states() {
        let mut lifecycle = PetActionLifecycle::default();
        lifecycle.begin_creating();
        assert_eq!(lifecycle.state(), PetActionState::Creating);
        lifecycle.request("pet-action-1", "search");
        assert_eq!(lifecycle.state(), PetActionState::Loading);
        assert!(lifecycle.mark_ready("pet-action-1", "search"));
        lifecycle.start_revealing();
        assert_eq!(lifecycle.state(), PetActionState::Revealing);
        lifecycle.focus();
        assert_eq!(lifecycle.state(), PetActionState::Focused);
        lifecycle.start_closing();
        assert_eq!(lifecycle.state(), PetActionState::Closing);
        lifecycle.close();
        assert_eq!(lifecycle.state(), PetActionState::Idle);
    }
}
