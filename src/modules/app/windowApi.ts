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

export function setPetWindowExpanded(expanded: boolean): Promise<void> {
  return invoke<void>("set_pet_expanded", { expanded });
}
