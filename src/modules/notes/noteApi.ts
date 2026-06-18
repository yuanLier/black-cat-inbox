import type { CreateNoteInput, ListNotesInput, Note } from "./noteTypes";
import {
  createLocalNote,
  deleteLocalNote,
  getLocalNote,
  listLocalNotes,
  restoreLocalNote,
  toggleLocalFavorite
} from "./localNoteStore";

type TauriWindow = Window & { __TAURI_INTERNALS__?: unknown };

async function invoke<T>(command: string, args?: Record<string, unknown>): Promise<T> {
  if (!("__TAURI_INTERNALS__" in (window as TauriWindow))) {
    throw new Error("Tauri runtime is unavailable.");
  }
  const api = await import("@tauri-apps/api/core");
  return api.invoke<T>(command, args);
}

export async function createNote(input: CreateNoteInput): Promise<Note> {
  return withFallback(() => invoke<Note>("create_note", { input }), () => createLocalNote(input));
}

export async function listNotes(input: ListNotesInput): Promise<Note[]> {
  return withFallback(() => invoke<Note[]>("list_notes", { input }), () => listLocalNotes(input));
}

export async function getNote(id: string): Promise<Note> {
  return withFallback(() => invoke<Note>("get_note", { input: { id } }), () => getLocalNote(id));
}

export async function toggleFavorite(id: string): Promise<Note> {
  return withFallback(() => invoke<Note>("toggle_favorite", { input: { id } }), () => toggleLocalFavorite(id));
}

export async function deleteNote(id: string): Promise<void> {
  return withFallback(() => invoke<void>("delete_note", { input: { id } }), () => deleteLocalNote(id));
}

export async function restoreNote(id: string): Promise<void> {
  return withFallback(() => invoke<void>("restore_note", { input: { id } }), () => restoreLocalNote(id));
}

async function withFallback<T>(tauriCall: () => Promise<T>, localCall: () => Promise<T>): Promise<T> {
  try {
    return await tauriCall();
  } catch (error) {
    if ("__TAURI_INTERNALS__" in (window as TauriWindow)) {
      throw error;
    }
    return localCall();
  }
}
