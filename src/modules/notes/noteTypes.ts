export type NoteSource = "quick_capture" | "backend_new_note";
export type DigestStatus = "undigested" | "digesting" | "digested" | "digest_failed";
export type NoteFilter = "all" | "today" | "week" | "favorite" | "trash";

export type Note = {
  id: string;
  createdAt: string;
  updatedAt: string;
  rawText: string;
  source: NoteSource;
  isFavorite: boolean;
  isDeleted: boolean;
  digestStatus: DigestStatus;
  summary?: string | null;
  tags?: string[] | null;
  category?: string | null;
};

export type CreateNoteInput = {
  rawText: string;
  source?: NoteSource;
};

export type ListNotesInput = {
  filter?: NoteFilter;
  limit?: number;
  offset?: number;
};
