import type { SearchNotesInput, SearchResult } from "./searchTypes";
import { invoke } from "../shared/invoke";

export function searchNotes(input: SearchNotesInput): Promise<SearchResult[]> {
  return invoke<SearchResult[]>("search_notes", { input });
}
