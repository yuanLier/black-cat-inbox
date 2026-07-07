import type { Note, NoteFilter } from "../notes/noteTypes";

export type MatchReason = "原文命中" | "主题命中" | "标签命中" | "字符相似" | "最近记录" | "回收站";

export type SearchResult = {
  note: Note;
  score: number;
  matchReason: MatchReason;
  snippet: string;
};

export type SearchNotesInput = {
  query: string;
  limit?: number;
  includeDeleted?: boolean;
  scope?: NoteFilter;
};
