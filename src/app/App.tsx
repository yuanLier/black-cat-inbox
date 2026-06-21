import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { CaptureOverlay } from "../components/capture/CaptureOverlay";
import { NotesLayout } from "../components/notes/NotesLayout";
import { PetWidget } from "../components/pet/PetWidget";
import { SearchOverlay } from "../components/search/SearchOverlay";
import { Toast } from "../components/ui/Toast";
import { exitApp, hidePetAction, hidePetWindow, markPetActionReady, showMainWindow, showPetAction, type PetActionMode } from "../modules/app/windowApi";
import { createNote, deleteNote, listNotes, purgeTrash, restoreNote, toggleFavorite } from "../modules/notes/noteApi";
import { listenToNotesChanged } from "../modules/notes/noteEvents";
import type { Note, NoteFilter } from "../modules/notes/noteTypes";
import { listenToPetFeedback, sendPetFeedback, type PetFeedback } from "../modules/pet/petActionEvents";
import { bubbleMessage } from "../modules/pet/petPresenter";
import { searchNotes } from "../modules/search/searchApi";
import type { SearchResult } from "../modules/search/searchTypes";

const FILTER_TITLES: Record<NoteFilter, string> = {
  all: "全部纸条",
  today: "今天",
  week: "本周",
  favorite: "收藏",
  trash: "回收站"
};

async function reportPetFeedback(feedback: PetFeedback) {
  try {
    await sendPetFeedback(feedback);
  } catch {
    // Feedback only drives the desktop pet bubble; it must not affect the
    // primary capture/search flow.
  }
}

const EMPTY_COUNTS: Record<NoteFilter, number> = {
  all: 0,
  today: 0,
  week: 0,
  favorite: 0,
  trash: 0
};

export default function App() {
  const searchParams = new URLSearchParams(window.location.search);
  const windowMode = searchParams.get("window");

  if (windowMode === "pet") {
    return <PetDesktopApp />;
  }
  if (windowMode === "pet-action") {
    const mode = searchParams.get("mode") === "search" ? "search" : "capture";
    return <PetActionApp mode={mode} />;
  }

  return <MainInboxApp />;
}

function MainInboxApp() {
  const [filter, setFilter] = useState<NoteFilter>("all");
  const [query, setQuery] = useState("");
  const [notes, setNotes] = useState<Note[]>([]);
  const [selectedNote, setSelectedNote] = useState<Note | null>(null);
  const [searchResults, setSearchResults] = useState<SearchResult[] | null>(null);
  const [counts, setCounts] = useState<Record<NoteFilter, number>>(EMPTY_COUNTS);
  const [captureOpen, setCaptureOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [purgeConfirmOpen, setPurgeConfirmOpen] = useState(false);
  const [purgeBusy, setPurgeBusy] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const toastTimer = useRef<number | null>(null);

  const flashToast = useCallback((message: string) => {
    setToast(message);
    if (toastTimer.current) window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 2200);
  }, []);

  const refreshCounts = useCallback(async () => {
    const [all, today, week, favorite, trash] = await Promise.all([
      listNotes({ filter: "all" }),
      listNotes({ filter: "today" }),
      listNotes({ filter: "week" }),
      listNotes({ filter: "favorite" }),
      listNotes({ filter: "trash" })
    ]);
    setCounts({
      all: all.length,
      today: today.length,
      week: week.length,
      favorite: favorite.length,
      trash: trash.length
    });
  }, []);

  const refreshList = useCallback(async () => {
    const cleanQuery = query.trim();
    if (cleanQuery) {
      const results = await searchNotes({ query: cleanQuery, includeDeleted: filter === "trash" });
      const nextNotes = filter === "trash" ? results.map((result) => result.note).filter((note) => note.isDeleted) : results.map((result) => result.note).filter((note) => !note.isDeleted);
      setSearchResults(results);
      setNotes(nextNotes);
      setSelectedNote((current) => nextNotes.find((note) => note.id === current?.id) ?? nextNotes[0] ?? null);
      return;
    }

    const nextNotes = await listNotes({ filter });
    setSearchResults(null);
    setNotes(nextNotes);
    setSelectedNote((current) => nextNotes.find((note) => note.id === current?.id) ?? nextNotes[0] ?? null);
  }, [filter, query]);

  const refreshListRef = useRef(refreshList);
  const refreshCountsRef = useRef(refreshCounts);
  refreshListRef.current = refreshList;
  refreshCountsRef.current = refreshCounts;

  useEffect(() => {
    let disposed = false;
    let unlisten: (() => void) | undefined;
    void listenToNotesChanged(() => {
      void Promise.all([refreshListRef.current(), refreshCountsRef.current()]);
    })
      .then((stopListening) => {
        if (disposed) {
          stopListening();
        } else {
          unlisten = stopListening;
        }
      })
      .catch(() => {
        console.debug("浏览器模式不支持 Tauri 跨窗口事件，跳过 notes-changed 订阅。");
      });
    return () => {
      disposed = true;
      unlisten?.();
    };
  }, []);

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
  const listSubtitle = query.trim() ? `猫猫按原文命中、字符相似和时间排序` : "按创建时间倒序排列";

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

  async function handleCopy(note: Note) {
    await navigator.clipboard.writeText(note.rawText);
    flashToast("已复制原文");
  }

  function handleOpenResult(result: SearchResult) {
    setSelectedNote(result.note);
    setSearchOpen(false);
    setQuery(result.note.rawText.slice(0, 32));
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

type PurgeConfirmDialogProps = {
  open: boolean;
  trashCount: number;
  busy: boolean;
  onCancel: () => void;
  onConfirm: () => void;
};

function PurgeConfirmDialog({ open, trashCount, busy, onCancel, onConfirm }: PurgeConfirmDialogProps) {
  if (!open) return null;

  return (
    <div className="modal-backdrop show" role="presentation" onMouseDown={(event) => event.target === event.currentTarget && onCancel()}>
      <section className="confirm-dialog" role="dialog" aria-modal="true" aria-label="清空回收站确认">
        <h2>清空整个回收站？</h2>
        <p>这个操作无法撤销。清空后，回收站中的 {trashCount} 张纸条会被彻底删除。</p>
        <div className="confirm-actions">
          <button className="btn btn-default" type="button" onClick={onCancel} disabled={busy}>取消</button>
          <button className="btn btn-danger" type="button" onClick={onConfirm} disabled={busy}>{busy ? "清空中…" : "确认清空"}</button>
        </div>
      </section>
    </div>
  );
}

function PetDesktopApp() {
  const [bubble, setBubble] = useState<string | null>(null);
  const [todayCount, setTodayCount] = useState(0);
  const bubbleTimer = useRef<number | null>(null);

  useEffect(() => {
    document.body.dataset.window = "pet";
    const preventNativeMenu = (event: MouseEvent) => event.preventDefault();
    document.addEventListener("contextmenu", preventNativeMenu);
    return () => {
      document.removeEventListener("contextmenu", preventNativeMenu);
      delete document.body.dataset.window;
    };
  }, []);

  // NOTE: keep the dependency array empty to avoid re-triggering the
  // notes-changed event listener effect — a new refreshTodayCount reference
  // would cause unlisten → re-listen and a brief count-stale window.
  const refreshTodayCount = useCallback(async () => {
    const todayNotes = await listNotes({ filter: "today" });
    setTodayCount(todayNotes.length);
  }, []);

  useEffect(() => {
    void refreshTodayCount();
    const interval = window.setInterval(() => void refreshTodayCount(), 30_000);
    return () => window.clearInterval(interval);
  }, [refreshTodayCount]);

  useEffect(() => {
    let disposed = false;
    let unlisten: (() => void) | undefined;
    void listenToNotesChanged(() => {
      void refreshTodayCount();
    })
      .then((stopListening) => {
        if (disposed) {
          stopListening();
        } else {
          unlisten = stopListening;
        }
      })
      .catch(() => {
        console.debug("浏览器模式不支持 Tauri 跨窗口事件，跳过 notes-changed 订阅。");
      });
    return () => {
      disposed = true;
      unlisten?.();
    };
  }, [refreshTodayCount]);

  const flashBubble = useCallback((message: string) => {
    setBubble(message);
    if (bubbleTimer.current) window.clearTimeout(bubbleTimer.current);
    bubbleTimer.current = window.setTimeout(() => setBubble(null), 2800);
  }, []);

  useEffect(() => {
    let disposed = false;
    let unlisten: (() => void) | undefined;
    void listenToPetFeedback((feedback) => {
      if (feedback.kind === "received") flashBubble(bubbleMessage("received"));
      if (feedback.kind === "error") flashBubble(bubbleMessage("error"));
      if (feedback.kind === "found") {
        flashBubble(feedback.count ? bubbleMessage("found", feedback.count) : bubbleMessage("miss"));
      }
      if (feedback.kind === "preview") flashBubble(feedback.text.slice(0, 18));
    })
      .then((stopListening) => {
        if (disposed) stopListening();
        else unlisten = stopListening;
      })
      .catch(() => {
        console.debug("浏览器模式不支持 Tauri 跨窗口事件，跳过 pet-feedback 订阅。");
      });
    return () => {
      disposed = true;
      unlisten?.();
    };
  }, [flashBubble]);

  const defaultBubble = todayCount > 0
    ? todayCount < 10
      ? `今天已收下${todayCount}张纸条。`
      : todayCount < 100
        ? `今日收下${todayCount}张纸条。`
        : "今日收下99+张纸条"
    : "喂给猫猫一些纸条吧！";

  return (
    <main className="pet-window-root">
      <PetWidget
        visible
        bubble={bubble ?? defaultBubble}
        onCapture={() => void showPetAction("capture")}
        onSearch={() => void showPetAction("search")}
        onOpenInbox={() => void showMainWindow()}
        onHide={() => void hidePetWindow()}
        onExit={() => void exitApp()}
      />
    </main>
  );
}

function PetActionApp({ mode }: { mode: PetActionMode }) {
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
    await closeAction();
    await showMainWindow();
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
