import type { CreateNoteInput, ListNotesInput, Note, UpdateNoteTextInput } from "./noteTypes";
import { invoke } from "../shared/invoke";

export function createNote(input: CreateNoteInput): Promise<Note> {
  return invoke<Note>("create_note", { input });
}

export function listNotes(input: ListNotesInput): Promise<Note[]> {
  return invoke<Note[]>("list_notes", { input });
}

export function getNote(id: string): Promise<Note> {
  return invoke<Note>("get_note", { input: { id } });
}

export function updateNoteText(input: UpdateNoteTextInput): Promise<Note> {
  return invoke<Note>("update_note_text", { input });
}

export function toggleFavorite(id: string): Promise<Note> {
  return invoke<Note>("toggle_favorite", { input: { id } });
}

export function deleteNote(id: string): Promise<void> {
  return invoke<void>("delete_note", { input: { id } });
}

export function restoreNote(id: string): Promise<void> {
  return invoke<void>("restore_note", { input: { id } });
}

export function purgeTrash(): Promise<number> {
  return invoke<number>("purge_trash");
}
