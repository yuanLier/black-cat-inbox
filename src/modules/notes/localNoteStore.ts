import type { CreateNoteInput, ListNotesInput, Note, NoteFilter } from "./noteTypes";
import type { SearchNotesInput, SearchResult } from "../search/searchTypes";

const STORAGE_KEY = "black-cat-inbox.notes.v0";

export async function createLocalNote(input: CreateNoteInput): Promise<Note> {
  const rawText = input.rawText.trim();
  if (!rawText) {
    throw new Error("输入不能为空哦。");
  }

  const notes = readNotes();
  const now = new Date().toISOString();
  const note: Note = {
    id: crypto.randomUUID(),
    createdAt: now,
    updatedAt: now,
    rawText,
    source: input.source ?? "quick_capture",
    isFavorite: false,
    isDeleted: false,
    digestStatus: "undigested",
    summary: null,
    tags: null,
    category: null
  };
  notes.unshift(note);
  writeNotes(notes);
  return note;
}

export async function listLocalNotes(input: ListNotesInput): Promise<Note[]> {
  const filter = input.filter ?? "all";
  return readNotes()
    .filter((note) => matchFilter(note, filter))
    .sort(sortRecent)
    .slice(input.offset ?? 0, (input.offset ?? 0) + (input.limit ?? 200));
}

export async function getLocalNote(id: string): Promise<Note> {
  const note = readNotes().find((item) => item.id === id);
  if (!note) {
    throw new Error("纸条不存在。");
  }
  return note;
}

export async function toggleLocalFavorite(id: string): Promise<Note> {
  return updateLocalNote(id, (note) => ({ ...note, isFavorite: !note.isFavorite }));
}

export async function deleteLocalNote(id: string): Promise<void> {
  await updateLocalNote(id, (note) => ({ ...note, isDeleted: true }));
}

export async function restoreLocalNote(id: string): Promise<void> {
  await updateLocalNote(id, (note) => ({ ...note, isDeleted: false }));
}

export async function searchLocalNotes(input: SearchNotesInput): Promise<SearchResult[]> {
  const query = input.query.trim();
  const includeDeleted = input.includeDeleted ?? false;
  const notes = readNotes().filter((note) => includeDeleted || !note.isDeleted);
  const results = notes
    .map((note) => {
      const lowerText = note.rawText.toLowerCase();
      const lowerQuery = query.toLowerCase();
      const likeScore = query && lowerText.includes(lowerQuery) ? 1 : 0;
      const similarity = simpleSimilarity(query, note.rawText);
      const recency = recencyScore(note.createdAt);
      const score = query ? likeScore * 0.45 + similarity * 0.35 + recency * 0.2 : recency;
      return {
        note,
        score: Math.round(score * 1000) / 1000,
        matchReason: note.isDeleted ? "回收站" : likeScore > 0 ? "原文命中" : similarity > 0.16 ? "字符相似" : "最近记录",
        snippet: makeSnippet(note.rawText, query)
      } satisfies SearchResult;
    })
    .filter((result) => (query ? result.score > 0.12 : true))
    .sort((a, b) => b.score - a.score || b.note.createdAt.localeCompare(a.note.createdAt));

  return results.slice(0, input.limit ?? 30);
}

function readNotes(): Note[] {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "[]") as Note[];
  } catch {
    return [];
  }
}

function writeNotes(notes: Note[]) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(notes));
}

async function updateLocalNote(id: string, updater: (note: Note) => Note): Promise<Note> {
  const notes = readNotes();
  const index = notes.findIndex((note) => note.id === id);
  if (index < 0) {
    throw new Error("纸条不存在。");
  }
  const next = { ...updater(notes[index]), updatedAt: new Date().toISOString() };
  notes[index] = next;
  writeNotes(notes);
  return next;
}

function matchFilter(note: Note, filter: NoteFilter) {
  const created = new Date(note.createdAt).getTime();
  const now = Date.now();
  if (filter === "trash") return note.isDeleted;
  if (note.isDeleted) return false;
  if (filter === "favorite") return note.isFavorite;
  if (filter === "today") return new Date(note.createdAt).toDateString() === new Date().toDateString();
  if (filter === "week") return now - created <= 7 * 24 * 60 * 60 * 1000;
  return true;
}

function sortRecent(a: Note, b: Note) {
  return b.createdAt.localeCompare(a.createdAt);
}

function simpleSimilarity(query: string, text: string) {
  const chars = [...query].filter((char) => char.trim());
  if (!chars.length) return 0;
  const lower = text.toLowerCase();
  const hits = chars.filter((char) => lower.includes(char.toLowerCase())).length;
  return hits / chars.length;
}

function recencyScore(createdAt: string) {
  const ageHours = Math.max(0, (Date.now() - new Date(createdAt).getTime()) / 36e5);
  return Math.max(0, Math.min(1, 1 / (1 + ageHours / 72)));
}

function makeSnippet(text: string, query: string) {
  if (text.length <= 120) return text;
  const index = query ? text.toLowerCase().indexOf(query.toLowerCase()) : 0;
  const start = Math.max(0, (index > -1 ? index : 0) - 24);
  return `${start > 0 ? "..." : ""}${text.slice(start, start + 120)}`;
}
