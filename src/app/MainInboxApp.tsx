import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { CaptureOverlay } from "../components/capture/CaptureOverlay";
import { NotesLayout } from "../components/notes/NotesLayout";
import { SearchOverlay } from "../components/search/SearchOverlay";
import { Toast } from "../components/ui/Toast";
import { showMainWindow } from "../modules/app/windowApi";
import { createNote, deleteNote, listNotes, purgeTrash, restoreNote, toggleFavorite } from "../modules/notes/noteApi";
import type { Note, NoteFilter } from "../modules/notes/noteTypes";
import { bubbleMessage } from "../modules/pet/petPresenter";
import { searchNotes } from "../modules/search/searchApi";
import { listenToSearchResultOpen } from "../modules/search/searchOpenEvents";
import type { SearchResult } from "../modules/search/searchTypes";
import { PurgeConfirmDialog } from "./PurgeConfirmDialog";
import { useNoteCounts } from "./useNoteCounts";
import { useNotesChangedRefresh } from "./useNotesChangedRefresh";
import { useToast } from "./useToast";

const FILTER_TITLES: Record<NoteFilter, string> = {
  all: "全部纸条",
  today: "今天",
  week: "本周",
  favorite: "收藏",
  trash: "回收站"
};

const OPEN_SEARCH_RESULT_DELAY_MS = 140;

export function MainInboxApp() {
  const [filter, setFilter] = useState<NoteFilter>("all");
  const [query, setQuery] = useState("");
  const [notes, setNotes] = useState<Note[]>([]);
  const [selectedNote, setSelectedNote] = useState<Note | null>(null);
  const [searchResults, setSearchResults] = useState<SearchResult[] | null>(null);
  const [captureOpen, setCaptureOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [purgeConfirmOpen, setPurgeConfirmOpen] = useState(false);
  const [purgeBusy, setPurgeBusy] = useState(false);
  const { counts, refreshCounts } = useNoteCounts();
  const { toast, flashToast } = useToast();
  const preferredNoteId = useRef<string | null>(null);

  const keepPreferredSelection = useCallback((nextNotes: Note[]) => {
    setSelectedNote((current) => {
      const preferredId = preferredNoteId.current ?? current?.id ?? null;
      const selected = preferredId ? nextNotes.find((note) => note.id === preferredId) : undefined;
      if (selected) {
        preferredNoteId.current = null;
        return selected;
      }
      if (preferredNoteId.current && current?.id === preferredNoteId.current) {
        return current;
      }
      preferredNoteId.current = null;
      return nextNotes[0] ?? null;
    });
  }, []);

  const refreshList = useCallback(async () => {
    const cleanQuery = query.trim();
    if (cleanQuery) {
      const results = await searchNotes({ query: cleanQuery, includeDeleted: filter === "trash", scope: filter });
      const nextNotes = results.map((result) => result.note);
      setSearchResults(results);
      setNotes(nextNotes);
      keepPreferredSelection(nextNotes);
      return;
    }

    const nextNotes = await listNotes({ filter });
    setSearchResults(null);
    setNotes(nextNotes);
    keepPreferredSelection(nextNotes);
  }, [filter, keepPreferredSelection, query]);

  useNotesChangedRefresh(async () => {
    await Promise.all([refreshList(), refreshCounts()]);
  });

  useEffect(() => {
    const timeout = window.setTimeout(() => {
      void refreshList();
    }, 120);
    return () => window.clearTimeout(timeout);
  }, [refreshList]);

  useEffect(() => {
    void refreshCounts();
  }, [refreshCounts, notes.length]);

  const listTitle = query.trim() ? "搜索结果" : FILTER_TITLES[filter];
  const listSubtitle = query.trim()
    ? `猫猫为你找到了「${FILTER_TITLES[filter]}」中按原文命中、字符相似与时间排序的纸条`
    : "按创建时间倒序排列";

  const searchOverlayResults = useMemo(() => searchResults ?? [], [searchResults]);

  async function handleCreate(rawText: string) {
    if (!rawText.trim()) {
      flashToast(bubbleMessage("empty"));
      return;
    }

    try {
      const note = await createNote({ rawText, source: "quick_capture" });
      setCaptureOpen(false);
      setQuery("");
      setFilter("all");
      setSelectedNote(note);
      flashToast("收到了");
      await refreshCounts();
      await refreshList();
    } catch {
      flashToast("保存失败了，再试一次吧。");
    }
  }

  async function handleToggleFavorite(note: Note) {
    const updated = await toggleFavorite(note.id);
    setSelectedNote(updated);
    await refreshList();
    await refreshCounts();
  }

  async function handleDelete(note: Note) {
    await deleteNote(note.id);
    flashToast("纸条已放入回收站");
    await refreshList();
    await refreshCounts();
  }

  async function handleRestore(note: Note) {
    await restoreNote(note.id);
    flashToast("纸条已恢复");
    await refreshList();
    await refreshCounts();
  }

  function handlePurgeTrash() {
    if (counts.trash === 0) {
      flashToast("回收站已经是空的。");
      return;
    }
    setPurgeConfirmOpen(true);
  }

  function cancelPurge() {
    if (purgeBusy) return;
    setPurgeConfirmOpen(false);
  }

  async function confirmPurge() {
    if (!purgeConfirmOpen || purgeBusy) return;

    setPurgeBusy(true);
    try {
      const purged = await purgeTrash();
      setPurgeConfirmOpen(false);
      flashToast(purged > 0 ? `已清空${purged}张回收站纸条` : "回收站已经是空的。");
      await refreshList();
      await refreshCounts();
    } catch (error) {
      console.error("failed to purge trash", error);
      const message = error instanceof Error ? error.message : String(error);
      flashToast(message ? `清空失败：${message}` : "清空失败了，再试一次吧。");
    } finally {
      setPurgeBusy(false);
    }
  }

  const handleOpenResult = useCallback((result: SearchResult) => {
    preferredNoteId.current = result.note.id;
    setSelectedNote(result.note);
    setSearchOpen(false);
    setQuery(result.note.rawText.slice(0, 32));
  }, []);

  useEffect(() => {
    let unlisten: (() => void) | undefined;
    void listenToSearchResultOpen((payload) => {
      handleOpenResult(payload.result);
      window.setTimeout(() => {
        void showMainWindow();
      }, OPEN_SEARCH_RESULT_DELAY_MS);
    })
      .then((stopListening) => {
        unlisten = stopListening;
      })
      .catch(() => {
        console.debug("浏览器模式不支持 Tauri 跨窗口事件，跳过 search-result-open 订阅。");
      });

    return () => {
      unlisten?.();
    };
  }, [handleOpenResult]);

  async function handleCopy(note: Note) {
    await navigator.clipboard.writeText(note.rawText);
    flashToast("已复制原文");
  }

  return (
    <main className="page-shell">
      <NotesLayout
        filter={filter}
        query={query}
        notes={notes}
        selectedNote={selectedNote}
        searchResults={searchResults}
        counts={counts}
        listTitle={listTitle}
        listSubtitle={listSubtitle}
        onFilterChange={setFilter}
        onQueryChange={setQuery}
        onOpenCapture={() => setCaptureOpen(true)}
        onOpenSearch={() => setSearchOpen(true)}
        onSelectNote={setSelectedNote}
        onToggleFavorite={(note) => void handleToggleFavorite(note)}
        onCopy={(note) => void handleCopy(note)}
        onDelete={(note) => void handleDelete(note)}
        onRestore={(note) => void handleRestore(note)}
        onPurge={() => void handlePurgeTrash()}
      />

      <CaptureOverlay open={captureOpen} onClose={() => setCaptureOpen(false)} onSubmit={handleCreate} />
      <PurgeConfirmDialog open={purgeConfirmOpen} trashCount={counts.trash} busy={purgeBusy} onCancel={cancelPurge} onConfirm={confirmPurge} />
      <SearchOverlay
        open={searchOpen}
        initialQuery={query}
        results={searchOverlayResults}
        onClose={() => setSearchOpen(false)}
        onQueryChange={setQuery}
        onOpenResult={handleOpenResult}
      />
      <Toast message={toast} />
    </main>
  );
}
