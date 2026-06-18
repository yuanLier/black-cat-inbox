import { searchLocalNotes } from "../notes/localNoteStore";
import type { SearchNotesInput, SearchResult } from "./searchTypes";

type TauriWindow = Window & { __TAURI_INTERNALS__?: unknown };

async function invoke<T>(command: string, args?: Record<string, unknown>): Promise<T> {
  if (!("__TAURI_INTERNALS__" in (window as TauriWindow))) {
    throw new Error("Tauri runtime is unavailable.");
  }
  const api = await import("@tauri-apps/api/core");
  return api.invoke<T>(command, args);
}

export async function searchNotes(input: SearchNotesInput): Promise<SearchResult[]> {
  try {
    return await invoke<SearchResult[]>("search_notes", { input });
  } catch (error) {
    if ("__TAURI_INTERNALS__" in (window as TauriWindow)) {
      throw error;
    }
    return searchLocalNotes(input);
  }
}
