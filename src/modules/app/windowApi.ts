import { invoke } from "../shared/invoke";

export function showMainWindow(): Promise<void> {
  return invoke<void>("show_main_window");
}

export function hidePetWindow(): Promise<void> {
  return invoke<void>("hide_pet_window");
}

export function exitApp(): Promise<void> {
  return invoke<void>("exit_app");
}

export function startPetWindowDrag(): Promise<void> {
  return invoke<void>("start_pet_drag");
}

export type PetActionMode = "capture" | "search";

export function showPetAction(mode: PetActionMode): Promise<void> {
  return invoke<void>("show_pet_action", { mode });
}

export function markPetActionReady(mode: PetActionMode): Promise<void> {
  return invoke<void>("mark_pet_action_ready", { mode });
}

export function hidePetAction(): Promise<void> {
  return invoke<void>("hide_pet_action");
}
