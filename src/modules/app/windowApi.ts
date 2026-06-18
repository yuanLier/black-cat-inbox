type TauriWindow = Window & { __TAURI_INTERNALS__?: unknown };

async function invoke<T>(command: string, args?: Record<string, unknown>): Promise<T | null> {
  if (!("__TAURI_INTERNALS__" in (window as TauriWindow))) {
    return null;
  }
  const api = await import("@tauri-apps/api/core");
  return api.invoke<T>(command, args);
}

export async function showMainWindow() {
  await invoke("show_main_window");
}

export async function hidePetWindow() {
  await invoke("hide_pet_window");
}

export async function exitApp() {
  await invoke("exit_app");
}

export async function startPetWindowDrag() {
  await invoke("start_pet_drag");
}

export async function setPetWindowExpanded(expanded: boolean) {
  await invoke("set_pet_expanded", { expanded });
}
