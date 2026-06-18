import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { CaptureOverlay } from "../components/capture/CaptureOverlay";
import { NotesLayout } from "../components/notes/NotesLayout";
import { PetWidget } from "../components/pet/PetWidget";
import { SearchOverlay } from "../components/search/SearchOverlay";
import { Toast } from "../components/ui/Toast";
import { exitApp, hidePetWindow, setPetWindowExpanded, showMainWindow } from "../modules/app/windowApi";
import { createNote, deleteNote, listNotes, restoreNote, toggleFavorite } from "../modules/notes/noteApi";
import type { Note, NoteFilter } from "../modules/notes/noteTypes";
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

  useEffect(() => {
    const timeout = window.setTimeout(() => {
      void refreshList();
    }, 120);
    return () => window.clearTimeout(timeout);
  }, [refreshList]);

  useEffect(() => {
    void refreshCounts();
  }, [refreshCounts, notes.length]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const mod = event.metaKey || event.ctrlKey;
      if (mod && event.shiftKey && event.key.toLowerCase() === "i") {
        event.preventDefault();
        setCaptureOpen(true);
      }
      if (mod && event.shiftKey && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setSearchOpen(true);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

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
      />

      <CaptureOverlay open={captureOpen} onClose={() => setCaptureOpen(false)} onSubmit={handleCreate} />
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

function PetDesktopApp() {
  const [captureOpen, setCaptureOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [searchResults, setSearchResults] = useState<SearchResult[]>([]);
  const [bubble, setBubble] = useState<string | null>(null);
  const [todayCount, setTodayCount] = useState(0);
  const [toast, setToast] = useState<string | null>(null);
  const bubbleTimer = useRef<number | null>(null);
  const toastTimer = useRef<number | null>(null);

  useEffect(() => {
    document.body.dataset.window = "pet";
    return () => {
      delete document.body.dataset.window;
    };
  }, []);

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
    void setPetWindowExpanded(captureOpen || searchOpen);
  }, [captureOpen, searchOpen]);

  const flashBubble = useCallback((message: string) => {
    setBubble(message);
    if (bubbleTimer.current) window.clearTimeout(bubbleTimer.current);
    bubbleTimer.current = window.setTimeout(() => setBubble(null), 2800);
  }, []);

  const flashToast = useCallback((message: string) => {
    setToast(message);
    if (toastTimer.current) window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 1800);
  }, []);

  useEffect(() => {
    const cleanQuery = query.trim();
    if (!cleanQuery) {
      setSearchResults([]);
      return;
    }

    const timeout = window.setTimeout(async () => {
      const results = await searchNotes({ query: cleanQuery, limit: 8 });
      setSearchResults(results);
      flashBubble(results.length ? bubbleMessage("found", results.length) : bubbleMessage("miss"));
    }, 120);

    return () => window.clearTimeout(timeout);
  }, [flashBubble, query]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const mod = event.metaKey || event.ctrlKey;
      if (mod && event.shiftKey && event.key.toLowerCase() === "i") {
        event.preventDefault();
        setCaptureOpen(true);
      }
      if (mod && event.shiftKey && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setSearchOpen(true);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  async function handleCreate(rawText: string) {
    if (!rawText.trim()) {
      flashBubble(bubbleMessage("empty"));
      return;
    }

    try {
      await createNote({ rawText, source: "quick_capture" });
      setTodayCount((current) => current + 1);
      setCaptureOpen(false);
      flashBubble(bubbleMessage("received"));
      flashToast("收到了");
    } catch {
      flashBubble(bubbleMessage("error"));
    }
  }

  function handleOpenResult(result: SearchResult) {
    setSearchOpen(false);
    setQuery("");
    void showMainWindow();
    flashBubble(result.note.rawText.slice(0, 18));
  }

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
        onCapture={() => setCaptureOpen(true)}
        onSearch={() => setSearchOpen(true)}
        onOpenInbox={() => void showMainWindow()}
        onHide={() => void hidePetWindow()}
        onExit={() => void exitApp()}
      />
      <CaptureOverlay open={captureOpen} onClose={() => setCaptureOpen(false)} onSubmit={handleCreate} />
      <SearchOverlay
        open={searchOpen}
        initialQuery={query}
        results={searchResults}
        onClose={() => setSearchOpen(false)}
        onQueryChange={setQuery}
        onOpenResult={handleOpenResult}
      />
      <Toast message={toast} />
    </main>
  );
}
