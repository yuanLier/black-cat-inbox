import { listen, type UnlistenFn } from "@tauri-apps/api/event";

const NOTES_CHANGED_EVENT = "notes-changed";

export function listenToNotesChanged(onChanged: () => void): Promise<UnlistenFn> {
  return listen(NOTES_CHANGED_EVENT, onChanged);
}
