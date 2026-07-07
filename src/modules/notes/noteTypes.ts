export type NoteSource = "quick_capture" | "backend_new_note";
export type DigestStatus = "undigested" | "digesting" | "digested" | "digest_failed";
export type NoteFilter = "all" | "today" | "week" | "favorite" | "trash";

export type NoteTag = {
  id: string;
  name: string;
};

export type NoteTopic = {
  id: string;
  name: string;
};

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
  tags?: NoteTag[];
  topic?: NoteTopic | null;
};

export type CreateNoteInput = {
  rawText: string;
  source?: NoteSource;
};

export type UpdateNoteTextInput = {
  id: string;
  rawText: string;
};

export type ListNotesInput = {
  filter?: NoteFilter;
  limit?: number;
  offset?: number;
};
