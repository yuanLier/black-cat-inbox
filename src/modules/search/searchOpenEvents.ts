import { emitTo, listen, type UnlistenFn } from "@tauri-apps/api/event";
import type { SearchResult } from "./searchTypes";

const SEARCH_RESULT_OPEN_EVENT = "search-result-open";

export type SearchResultOpenPayload = {
  result: SearchResult;
};

export function listenToSearchResultOpen(
  onOpen: (payload: SearchResultOpenPayload) => void,
): Promise<UnlistenFn> {
  return listen<SearchResultOpenPayload>(SEARCH_RESULT_OPEN_EVENT, (event) => onOpen(event.payload));
}

export function emitSearchResultOpen(payload: SearchResultOpenPayload): Promise<void> {
  return emitTo("main", SEARCH_RESULT_OPEN_EVENT, payload);
}
