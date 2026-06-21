import { useEffect, useState } from "react";
import { CaptureOverlay } from "../components/capture/CaptureOverlay";
import { SearchOverlay } from "../components/search/SearchOverlay";
import { Toast } from "../components/ui/Toast";
import { createNote } from "../modules/notes/noteApi";
import { hidePetAction, markPetActionReady, type PetActionMode } from "../modules/app/windowApi";
import { bubbleMessage } from "../modules/pet/petPresenter";
import { searchNotes } from "../modules/search/searchApi";
import { emitSearchResultOpen } from "../modules/search/searchOpenEvents";
import type { SearchResult } from "../modules/search/searchTypes";
import { reportPetFeedback } from "./petActionFeedback";

export function PetActionApp({ mode }: { mode: PetActionMode }) {
  const [query, setQuery] = useState("");
  const [searchResults, setSearchResults] = useState<SearchResult[]>([]);
  const [toast, setToast] = useState<string | null>(null);
  const [focusRequest, setFocusRequest] = useState(0);

  useEffect(() => {
    document.body.dataset.window = "pet-action";
    const preventNativeMenu = (event: MouseEvent) => event.preventDefault();
    const focusInputAfterNativeWindowFocus = () => {
      setFocusRequest((request) => request + 1);
    };
    document.addEventListener("contextmenu", preventNativeMenu);
    window.addEventListener("focus", focusInputAfterNativeWindowFocus);
    void markPetActionReady(mode);
    return () => {
      document.removeEventListener("contextmenu", preventNativeMenu);
      window.removeEventListener("focus", focusInputAfterNativeWindowFocus);
      delete document.body.dataset.window;
    };
  }, [mode]);

  useEffect(() => {
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      event.stopPropagation();
      void closeAction();
    };
    window.addEventListener("keydown", closeOnEscape, true);
    return () => window.removeEventListener("keydown", closeOnEscape, true);
  }, []);

  useEffect(() => {
    if (mode !== "search") return;
    const cleanQuery = query.trim();
    if (!cleanQuery) {
      setSearchResults([]);
      return;
    }

    const timeout = window.setTimeout(async () => {
      const results = await searchNotes({ query: cleanQuery, limit: 8 });
      setSearchResults(results);
      void reportPetFeedback({ kind: "found", count: results.length });
    }, 120);
    return () => window.clearTimeout(timeout);
  }, [mode, query]);

  function closeAction(): Promise<void> {
    return hidePetAction();
  }

  async function handleCreate(rawText: string) {
    if (!rawText.trim()) {
      setToast(bubbleMessage("empty"));
      return;
    }
    try {
      await createNote({ rawText, source: "quick_capture" });
    } catch {
      setToast("保存失败了，再试一次吧。");
      void reportPetFeedback({ kind: "error" });
      return;
    }
    void reportPetFeedback({ kind: "received" });
    await closeAction();
  }

  async function handleOpenResult(result: SearchResult) {
    void reportPetFeedback({ kind: "preview", text: result.note.rawText });
    try {
      await emitSearchResultOpen({ result });
    } catch (error) {
      console.error("failed to open search result in inbox", error);
    }
    await closeAction();
  }

  return (
    <main className="pet-action-root">
      <CaptureOverlay
        open={mode === "capture"}
        onClose={closeAction}
        onSubmit={handleCreate}
        focusOnOpen={false}
        focusRequest={focusRequest}
      />
      <SearchOverlay
        open={mode === "search"}
        initialQuery={query}
        results={searchResults}
        onClose={closeAction}
        onQueryChange={setQuery}
        onOpenResult={(result) => void handleOpenResult(result)}
        focusOnOpen={false}
        focusRequest={focusRequest}
      />
      <Toast message={toast} />
    </main>
  );
}
