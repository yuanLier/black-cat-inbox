import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { CaptureOverlay } from "../components/capture/CaptureOverlay";
import { OrganizationDeleteConfirmDialog, type OrganizationDeleteIntent } from "../components/notes/OrganizationDeleteConfirmDialog";
import { OrganizationManagementDialog } from "../components/notes/OrganizationManagementDialog";
import { NotesLayout } from "../components/notes/NotesLayout";
import { SearchOverlay } from "../components/search/SearchOverlay";
import { Toast } from "../components/ui/Toast";
import { showMainWindow } from "../modules/app/windowApi";
import { createNote, deleteNote, getNote, listNotes, purgeTrash, restoreNote, toggleFavorite, updateNoteText } from "../modules/notes/noteApi";
import type { Note, NoteFilter } from "../modules/notes/noteTypes";
import {
  addTagToNote,
  countUnclassifiedNotes,
  countUntaggedNotes,
  createAndAddTagToNote,
  createAndSetNoteTopic,
  createTag,
  createTopic,
  deleteTags,
  deleteTopics,
  listNotesByTag,
  listNotesByTopic,
  listTags,
  listTopics,
  listUnclassifiedNotes,
  listUntaggedNotes,
  removeTagFromNote,
  renameTag,
  renameTopic,
  setNoteTopic,
} from "../modules/organization/organizationApi";
import type { TagWithCount, TopicWithCount } from "../modules/organization/organizationApi";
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
const SEARCH_SUBTITLE_SUFFIX = "按原文、主题、标签与相似度排序的纸条";

type MainView = NoteFilter | "tags" | "topics";
type RefreshListOptions = {
  keepMissingPreferred?: boolean;
};

type OrganizationDeleteRequest = {
  kind: "tags" | "topics";
  ids: string[];
  intent: OrganizationDeleteIntent;
};

function organizationMutationError(error: unknown, fallback: string) {
  const message = error instanceof Error ? error.message : String(error ?? "");
  return message || fallback;
}

export function MainInboxApp() {
  const [filter, setFilter] = useState<NoteFilter>("all");
  const [activeView, setActiveView] = useState<MainView>("all");
  const [query, setQuery] = useState("");
  const [notes, setNotes] = useState<Note[]>([]);
  const [selectedNote, setSelectedNote] = useState<Note | null>(null);
  const [searchResults, setSearchResults] = useState<SearchResult[] | null>(null);
  const [captureOpen, setCaptureOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [purgeConfirmOpen, setPurgeConfirmOpen] = useState(false);
  const [purgeBusy, setPurgeBusy] = useState(false);
  const [tags, setTags] = useState<TagWithCount[]>([]);
  const [topics, setTopics] = useState<TopicWithCount[]>([]);
  const [selectedTagId, setSelectedTagId] = useState<string | null>(null);
  const [tagQuery, setTagQuery] = useState("");
  const [untaggedCount, setUntaggedCount] = useState(0);
  const [selectedTopicId, setSelectedTopicId] = useState<string | null>(null);
  const [topicQuery, setTopicQuery] = useState("");
  const [unclassifiedCount, setUnclassifiedCount] = useState(0);
  const [managementKind, setManagementKind] = useState<"tags" | "topics" | null>(null);
  const [managementBusy, setManagementBusy] = useState(false);
  const [organizationDeleteRequest, setOrganizationDeleteRequest] = useState<OrganizationDeleteRequest | null>(null);
  const { counts, refreshCounts } = useNoteCounts();
  const { toast, flashToast } = useToast();
  const preferredNoteId = useRef<string | null>(null);

  const keepPreferredSelection = useCallback((nextNotes: Note[], options: RefreshListOptions = {}) => {
    setSelectedNote((current) => {
      const preferredId = preferredNoteId.current ?? current?.id ?? null;
      const selected = preferredId ? nextNotes.find((note) => note.id === preferredId) : undefined;
      if (selected) {
        preferredNoteId.current = null;
        return selected;
      }
      if (options.keepMissingPreferred !== false && preferredNoteId.current && current?.id === preferredNoteId.current) {
        return current;
      }
      preferredNoteId.current = null;
      return nextNotes[0] ?? null;
    });
  }, []);

  const refreshList = useCallback(async (options: RefreshListOptions = {}) => {
    const cleanQuery = query.trim();
    if (cleanQuery) {
      const searchScope = activeView === "tags" || activeView === "topics" ? "all" : filter;
      const results = await searchNotes({ query: cleanQuery, includeDeleted: searchScope === "trash", scope: searchScope });
      const nextNotes = results.map((result) => result.note);
      setSearchResults(results);
      setNotes(nextNotes);
      keepPreferredSelection(nextNotes, options);
      return nextNotes;
    }

    if (activeView === "tags") {
      const nextNotes = selectedTagId ? await listNotesByTag(selectedTagId) : await listUntaggedNotes();
      setSearchResults(null);
      setNotes(nextNotes);
      keepPreferredSelection(nextNotes, options);
      return nextNotes;
    }

    if (activeView === "topics") {
      const nextNotes = selectedTopicId ? await listNotesByTopic(selectedTopicId) : await listUnclassifiedNotes();
      setSearchResults(null);
      setNotes(nextNotes);
      keepPreferredSelection(nextNotes, options);
      return nextNotes;
    }

    const nextNotes = await listNotes({ filter });
    setSearchResults(null);
    setNotes(nextNotes);
    keepPreferredSelection(nextNotes, options);
    return nextNotes;
  }, [activeView, filter, keepPreferredSelection, query, selectedTagId, selectedTopicId]);

  const refreshOrganization = useCallback(async () => {
    const [nextTags, nextTopics, nextUntaggedCount, nextUnclassifiedCount] = await Promise.all([
      listTags(),
      listTopics(),
      countUntaggedNotes(),
      countUnclassifiedNotes(),
    ]);
    setTags(nextTags);
    setTopics(nextTopics);
    setUntaggedCount(nextUntaggedCount);
    setUnclassifiedCount(nextUnclassifiedCount);
  }, []);

  useNotesChangedRefresh(async () => {
    await Promise.all([refreshList(), refreshCounts(), refreshOrganization()]);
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

  useEffect(() => {
    void refreshOrganization();
  }, [refreshOrganization]);

  useEffect(() => {
    if (activeView === "tags" && selectedTagId && !tags.some((tag) => tag.id === selectedTagId)) {
      setSelectedTagId(null);
    }
  }, [activeView, selectedTagId, tags]);

  useEffect(() => {
    if (activeView === "topics" && selectedTopicId && !topics.some((topic) => topic.id === selectedTopicId)) {
      setSelectedTopicId(null);
    }
  }, [activeView, selectedTopicId, topics]);

  const activeTag = selectedTagId ? tags.find((tag) => tag.id === selectedTagId) : null;
  const activeTagName = selectedTagId ? activeTag?.name ?? "标签" : "未打标";
  const activeTagCount = selectedTagId ? activeTag?.noteCount ?? notes.length : untaggedCount;
  const activeTopic = selectedTopicId ? topics.find((topic) => topic.id === selectedTopicId) : null;
  const activeTopicName = selectedTopicId ? activeTopic?.name ?? "主题" : "未归类";
  const activeTopicCount = selectedTopicId ? activeTopic?.noteCount ?? notes.length : unclassifiedCount;
  const searchScopeTitle = activeView === "tags" || activeView === "topics" ? FILTER_TITLES.all : FILTER_TITLES[filter];
  const listTitle = query.trim()
    ? "搜索结果"
    : activeView === "tags"
      ? activeTagName
      : activeView === "topics"
        ? activeTopicName
        : FILTER_TITLES[filter];
  const listSubtitle = query.trim()
    ? `猫猫为你找到了「${searchScopeTitle}」中${SEARCH_SUBTITLE_SUFFIX}`
    : activeView === "tags"
      ? `标签工作台 · ${activeTagCount} 张日常纸条`
      : activeView === "topics"
        ? `主题工作台 · ${activeTopicCount} 张日常纸条`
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
      setActiveView("all");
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
    setActiveView("all");
    setFilter("all");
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

  async function refreshAfterNoteMutation(noteId: string) {
    preferredNoteId.current = noteId;
    const [updated, nextNotes] = await Promise.all([getNote(noteId), refreshList({ keepMissingPreferred: false }), refreshOrganization()]);
    if (nextNotes.some((note) => note.id === noteId)) {
      setNotes(nextNotes.map((note) => note.id === noteId ? updated : note));
      setSearchResults((current) => current?.map((result) => (
        result.note.id === noteId ? { ...result, note: updated } : result
      )) ?? current);
      setSelectedNote(updated);
    }
  }

  function handleFilterChange(nextFilter: NoteFilter) {
    setActiveView(nextFilter);
    setFilter(nextFilter);
  }

  function handleOpenTagWorkbench() {
    setActiveView("tags");
    setQuery("");
  }

  function handleOpenTopicWorkbench() {
    setActiveView("topics");
    setQuery("");
  }

  function closeManagement() {
    if (managementBusy) return;
    setOrganizationDeleteRequest(null);
    setManagementKind(null);
  }

  function requestOrganizationDelete(ids: string[], intent: OrganizationDeleteIntent) {
    if (!managementKind || !ids.length) return;
    setOrganizationDeleteRequest({ kind: managementKind, ids, intent });
  }

  function cancelOrganizationDelete() {
    if (!managementBusy) setOrganizationDeleteRequest(null);
  }

  async function confirmOrganizationDelete() {
    if (!organizationDeleteRequest || managementBusy) return;
    const succeeded = await handleDeleteOrganizations(organizationDeleteRequest.kind, organizationDeleteRequest.ids);
    if (succeeded) setOrganizationDeleteRequest(null);
  }

  function handleQueryChange(nextQuery: string) {
    if (nextQuery.trim() && (activeView === "tags" || activeView === "topics")) {
      setActiveView("all");
      setFilter("all");
    }
    setQuery(nextQuery);
  }

  async function handleUpdateText(note: Note, rawText: string) {
    try {
      const updated = await updateNoteText({ id: note.id, rawText });
      preferredNoteId.current = note.id;
      setSelectedNote(updated);
      flashToast("纸条已更新");
      await refreshList();
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      flashToast(message || "更新失败了，再试一次吧。");
    }
  }

  async function handleAddTag(note: Note, tagId: string) {
    try {
      await addTagToNote(note.id, tagId);
      flashToast("标签已更新");
      await refreshAfterNoteMutation(note.id);
      return true;
    } catch (error) {
      flashToast(organizationMutationError(error, "添加标签失败了，再试一次吧。"));
      return false;
    }
  }

  async function handleRemoveTag(note: Note, tagId: string) {
    try {
      await removeTagFromNote(note.id, tagId);
      flashToast("标签已更新");
      await refreshAfterNoteMutation(note.id);
      return true;
    } catch (error) {
      flashToast(organizationMutationError(error, "移除标签失败了，再试一次吧。"));
      return false;
    }
  }

  async function handleCreateAndAddTag(note: Note, name: string) {
    try {
      await createAndAddTagToNote(note.id, name);
      flashToast("标签已创建并添加");
      await refreshAfterNoteMutation(note.id);
      return true;
    } catch (error) {
      flashToast(organizationMutationError(error, "创建标签失败了，再试一次吧。"));
      return false;
    }
  }

  async function handleSetTopic(note: Note, topicId: string | null) {
    try {
      await setNoteTopic(note.id, topicId);
      flashToast("主题已更新");
      await refreshAfterNoteMutation(note.id);
      return true;
    } catch (error) {
      flashToast(organizationMutationError(error, "设置主题失败了，再试一次吧。"));
      return false;
    }
  }

  async function handleCreateAndSetTopic(note: Note, name: string) {
    try {
      await createAndSetNoteTopic(note.id, name);
      flashToast("主题已创建并设置");
      await refreshAfterNoteMutation(note.id);
      return true;
    } catch (error) {
      flashToast(organizationMutationError(error, "创建主题失败了，再试一次吧。"));
      return false;
    }
  }

  async function handleCreateOrganizationItem(kind: "tags" | "topics", name: string) {
    const cleanName = name.trim();
    if (!cleanName) {
      flashToast(kind === "tags" ? "先输入标签名" : "先输入主题名");
      return;
    }

    try {
      if (kind === "tags") {
        const existing = tags.find((tag) => normalizeOrganizationName(tag.name) === normalizeOrganizationName(cleanName));
        const tag = existing ?? await createTag(cleanName);
        setSelectedTagId(tag.id);
        setTagQuery("");
        const nextNotes = await listNotesByTag(tag.id);
        setSearchResults(null);
        setNotes(nextNotes);
        keepPreferredSelection(nextNotes, { keepMissingPreferred: false });
        flashToast(existing ? "已使用已有标签" : "标签已创建");
      } else {
        const existing = topics.find((topic) => normalizeOrganizationName(topic.name) === normalizeOrganizationName(cleanName));
        const topic = existing ?? await createTopic(cleanName);
        setSelectedTopicId(topic.id);
        setTopicQuery("");
        const nextNotes = await listNotesByTopic(topic.id);
        setSearchResults(null);
        setNotes(nextNotes);
        keepPreferredSelection(nextNotes, { keepMissingPreferred: false });
        flashToast(existing ? "已使用已有主题" : "主题已创建");
      }
      await refreshOrganization();
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      flashToast(message || (kind === "tags" ? "创建标签失败了，再试一次吧。" : "创建主题失败了，再试一次吧。"));
    }
  }

  async function handleRenameOrganization(kind: "tags" | "topics", id: string, name: string) {
    setManagementBusy(true);
    try {
      if (kind === "tags") {
        await renameTag(id, name);
        flashToast("标签已重命名");
      } else {
        await renameTopic(id, name);
        flashToast("主题已重命名");
      }
      await Promise.all([refreshOrganization(), refreshList({ keepMissingPreferred: false })]);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      flashToast(message || "重命名失败了，再试一次吧。");
    } finally {
      setManagementBusy(false);
    }
  }

  async function handleDeleteOrganizations(kind: "tags" | "topics", ids: string[]) {
    if (!ids.length) return false;

    setManagementBusy(true);
    try {
      if (kind === "tags") {
        const deleted = await deleteTags(ids);
        flashToast(deleted > 0 ? `已删除${deleted}个标签` : "没有可删除的标签");
        if (selectedTagId && ids.includes(selectedTagId)) {
          setSelectedTagId(null);
          const nextNotes = await listUntaggedNotes();
          setSearchResults(null);
          setNotes(nextNotes);
          keepPreferredSelection(nextNotes, { keepMissingPreferred: false });
        } else {
          await refreshList({ keepMissingPreferred: false });
        }
      } else {
        const deleted = await deleteTopics(ids);
        flashToast(deleted > 0 ? `已删除${deleted}个主题` : "没有可删除的主题");
        if (selectedTopicId && ids.includes(selectedTopicId)) {
          setSelectedTopicId(null);
          const nextNotes = await listUnclassifiedNotes();
          setSearchResults(null);
          setNotes(nextNotes);
          keepPreferredSelection(nextNotes, { keepMissingPreferred: false });
        } else {
          await refreshList({ keepMissingPreferred: false });
        }
      }
      await refreshOrganization();
      return true;
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      flashToast(message || "删除失败了，再试一次吧。");
      return false;
    } finally {
      setManagementBusy(false);
    }
  }

  return (
    <main className="page-shell">
      <NotesLayout
        activeView={activeView}
        filter={filter}
        query={query}
        notes={notes}
        selectedNote={selectedNote}
        searchResults={searchResults}
        counts={counts}
        listTitle={listTitle}
        listSubtitle={listSubtitle}
        organizationPage={activeView === "tags" && !query.trim() ? {
          kind: "tags",
          query: tagQuery,
          selectedId: selectedTagId,
          virtualLabel: "未打标",
          virtualCount: untaggedCount,
          items: tags,
          notes,
          selectedNote,
          tags,
          topics,
          onQueryChange: setTagQuery,
          onCreateItem: (name) => void handleCreateOrganizationItem("tags", name),
          onSelectItem: setSelectedTagId,
          onManage: () => setManagementKind("tags"),
          onSelectNote: setSelectedNote,
          onAddTag: handleAddTag,
          onRemoveTag: handleRemoveTag,
          onCreateAndAddTag: handleCreateAndAddTag,
          onSetTopic: handleSetTopic,
          onCreateAndSetTopic: handleCreateAndSetTopic,
        } : activeView === "topics" && !query.trim() ? {
          kind: "topics",
          query: topicQuery,
          selectedId: selectedTopicId,
          virtualLabel: "未归类",
          virtualCount: unclassifiedCount,
          items: topics,
          notes,
          selectedNote,
          tags,
          topics,
          onQueryChange: setTopicQuery,
          onCreateItem: (name) => void handleCreateOrganizationItem("topics", name),
          onSelectItem: setSelectedTopicId,
          onManage: () => setManagementKind("topics"),
          onSelectNote: setSelectedNote,
          onAddTag: handleAddTag,
          onRemoveTag: handleRemoveTag,
          onCreateAndAddTag: handleCreateAndAddTag,
          onSetTopic: handleSetTopic,
          onCreateAndSetTopic: handleCreateAndSetTopic,
        } : null}
        onFilterChange={handleFilterChange}
        onOpenTagWorkbench={handleOpenTagWorkbench}
        onOpenTopicWorkbench={handleOpenTopicWorkbench}
        onQueryChange={handleQueryChange}
        onOpenCapture={() => setCaptureOpen(true)}
        onOpenSearch={() => setSearchOpen(true)}
        onSelectNote={setSelectedNote}
        onToggleFavorite={(note) => void handleToggleFavorite(note)}
        onCopy={(note) => void handleCopy(note)}
        onDelete={(note) => void handleDelete(note)}
        onRestore={(note) => void handleRestore(note)}
        onPurge={() => void handlePurgeTrash()}
        tags={tags}
        topics={topics}
        onUpdateText={(note, rawText) => void handleUpdateText(note, rawText)}
        onAddTag={handleAddTag}
        onRemoveTag={handleRemoveTag}
        onCreateAndAddTag={handleCreateAndAddTag}
        onSetTopic={handleSetTopic}
        onCreateAndSetTopic={handleCreateAndSetTopic}
      />

      <CaptureOverlay open={captureOpen} onClose={() => setCaptureOpen(false)} onSubmit={handleCreate} />
      <PurgeConfirmDialog open={purgeConfirmOpen} trashCount={counts.trash} busy={purgeBusy} onCancel={cancelPurge} onConfirm={confirmPurge} />
      <OrganizationManagementDialog
        open={managementKind !== null}
        kind={managementKind ?? "tags"}
        items={managementKind === "topics" ? topics : tags}
        busy={managementBusy}
        onClose={closeManagement}
        onRename={(id, name) => managementKind && void handleRenameOrganization(managementKind, id, name)}
        onDelete={requestOrganizationDelete}
      />
      <OrganizationDeleteConfirmDialog
        open={organizationDeleteRequest !== null}
        kind={organizationDeleteRequest?.kind ?? "tags"}
        intent={organizationDeleteRequest?.intent ?? "items"}
        busy={managementBusy}
        onCancel={cancelOrganizationDelete}
        onConfirm={() => void confirmOrganizationDelete()}
      />
      <SearchOverlay
        open={searchOpen}
        initialQuery={query}
        results={searchOverlayResults}
        onClose={() => setSearchOpen(false)}
        onQueryChange={handleQueryChange}
        onOpenResult={handleOpenResult}
      />
      <Toast message={toast} />
    </main>
  );
}

function normalizeOrganizationName(value: string) {
  return value.trim().replace(/\s+/g, "").toLowerCase();
}
