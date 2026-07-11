import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

const api = vi.hoisted(() => ({
  created: false,
  addTagToNote: vi.fn(),
  countUnclassifiedNotes: vi.fn(),
  countUntaggedNotes: vi.fn(),
  createAndAddTagToNote: vi.fn(),
  createAndSetNoteTopic: vi.fn(),
  createTag: vi.fn(),
  createTopic: vi.fn(),
  createNote: vi.fn(),
  deleteNote: vi.fn(),
  deleteTags: vi.fn(),
  deleteTopics: vi.fn(),
  getNote: vi.fn(),
  listNotesByTag: vi.fn(),
  listNotesByTopic: vi.fn(),
  listNotes: vi.fn(),
  listTags: vi.fn(),
  listTopics: vi.fn(),
  listUnclassifiedNotes: vi.fn(),
  listUntaggedNotes: vi.fn(),
  listenToNotesChanged: vi.fn(),
  listenToSearchResultOpen: vi.fn(),
  listenToPetFeedback: vi.fn(),
  notesChangedListener: undefined as (() => void) | undefined,
  searchResultOpenListener: undefined as ((payload: {
    result: {
      note: typeof newNote;
      score: number;
      matchReason: "原文命中";
      snippet: string;
    };
  }) => void) | undefined,
  feedbackListener: undefined as ((feedback: { kind: string }) => void) | undefined,
  markPetActionReady: vi.fn(),
  purgeTrash: vi.fn(),
  removeTagFromNote: vi.fn(),
  renameTag: vi.fn(),
  renameTopic: vi.fn(),
  restoreNote: vi.fn(),
  searchNotes: vi.fn(),
  emitSearchResultOpen: vi.fn(),
  setNoteTopic: vi.fn(),
  sendPetFeedback: vi.fn(),
  showPetAction: vi.fn(),
  showMainWindow: vi.fn(),
  hidePetAction: vi.fn(),
  toggleFavorite: vi.fn(),
  updateNoteText: vi.fn(),
}));

const newNote = vi.hoisted(() => ({
  id: "new-note",
  createdAt: "2026-06-19T10:00:00Z",
  updatedAt: "2026-06-19T10:00:00Z",
  rawText: "新灵感",
  source: "quick_capture" as const,
  isFavorite: false,
  isDeleted: false,
  digestStatus: "undigested" as const,
}));

vi.mock("../modules/notes/noteApi", () => ({
  createNote: api.createNote,
  deleteNote: api.deleteNote,
  getNote: api.getNote,
  listNotes: api.listNotes,
  purgeTrash: api.purgeTrash,
  restoreNote: api.restoreNote,
  toggleFavorite: api.toggleFavorite,
  updateNoteText: api.updateNoteText,
}));
vi.mock("../modules/organization/organizationApi", () => ({
  addTagToNote: api.addTagToNote,
  countUnclassifiedNotes: api.countUnclassifiedNotes,
  countUntaggedNotes: api.countUntaggedNotes,
  createTag: api.createTag,
  createTopic: api.createTopic,
  createAndAddTagToNote: api.createAndAddTagToNote,
  createAndSetNoteTopic: api.createAndSetNoteTopic,
  deleteTags: api.deleteTags,
  deleteTopics: api.deleteTopics,
  listNotesByTag: api.listNotesByTag,
  listNotesByTopic: api.listNotesByTopic,
  listTags: api.listTags,
  listTopics: api.listTopics,
  listUnclassifiedNotes: api.listUnclassifiedNotes,
  listUntaggedNotes: api.listUntaggedNotes,
  removeTagFromNote: api.removeTagFromNote,
  renameTag: api.renameTag,
  renameTopic: api.renameTopic,
  setNoteTopic: api.setNoteTopic,
}));
vi.mock("../modules/search/searchApi", () => ({ searchNotes: api.searchNotes }));
vi.mock("../modules/search/searchOpenEvents", () => ({
  emitSearchResultOpen: api.emitSearchResultOpen,
  listenToSearchResultOpen: api.listenToSearchResultOpen,
}));
vi.mock("../modules/notes/noteEvents", () => ({ listenToNotesChanged: api.listenToNotesChanged }));
vi.mock("../modules/pet/petActionEvents", () => ({
  listenToPetFeedback: api.listenToPetFeedback,
  sendPetFeedback: api.sendPetFeedback,
}));
vi.mock("../modules/app/windowApi", () => ({
  exitApp: vi.fn(),
  hidePetAction: api.hidePetAction,
  hidePetWindow: vi.fn(),
  markPetActionReady: api.markPetActionReady,
  showPetAction: api.showPetAction,
  showMainWindow: api.showMainWindow,
}));

vi.mock("../components/notes/NotesLayout", () => ({
  NotesLayout: (props: {
    activeView: "all" | "today" | "week" | "favorite" | "trash" | "tags" | "topics";
    notes: Array<{ rawText: string; tags?: Array<{ id: string; name: string }>; topic?: { id: string; name: string } | null }>;
    selectedNote: (typeof newNote & { tags?: Array<{ id: string; name: string }>; topic?: { id: string; name: string } | null }) | null;
    query: string;
    counts: Record<string, number>;
    listTitle: string;
    listSubtitle: string;
    organizationPage: {
      kind: "tags" | "topics";
      query: string;
      selectedId: string | null;
      onQueryChange: (query: string) => void;
      onSelectItem: (id: string | null) => void;
      onManage: () => void;
    } | null;
    onFilterChange: (filter: "all" | "today" | "week" | "favorite" | "trash") => void;
    onOpenTagWorkbench: () => void;
    onOpenTopicWorkbench: () => void;
    onQueryChange: (query: string) => void;
    onOpenCapture: () => void;
    onAddTag: (note: typeof newNote, tagId: string) => void;
    onCreateAndAddTag: (note: typeof newNote, name: string) => Promise<boolean>;
    onToggleFavorite: (note: typeof newNote) => void;
    onDelete: (note: typeof newNote) => void;
    onRemoveTag: (note: typeof newNote, tagId: string) => void;
    onSetTopic: (note: typeof newNote, topicId: string | null) => void;
    onCreateAndSetTopic: (note: typeof newNote, name: string) => Promise<boolean>;
    onPurge: () => void;
    onRestore: (note: typeof newNote) => void;
  }) => (
    <div>
      <button onClick={props.onOpenCapture}>打开喂猫猫</button>
      <button onClick={props.onOpenTagWorkbench}>打开标签工作台</button>
      <button onClick={props.onOpenTopicWorkbench}>打开主题工作台</button>
      <button onClick={() => props.onQueryChange("喂喂猫猫")}>输入搜索词</button>
      <button onClick={() => props.onQueryChange("")}>清空搜索词</button>
      <button onClick={() => props.onFilterChange("favorite")}>切到收藏</button>
      <button onClick={() => props.onFilterChange("today")}>切到今天</button>
      <button onClick={() => props.organizationPage?.onSelectItem(null)}>选择未打标</button>
      <button onClick={() => props.organizationPage?.onSelectItem("tag-video")}>选择视频标签</button>
      <button onClick={() => props.organizationPage?.onQueryChange("视")}>输入标签搜索词</button>
      <button onClick={() => props.organizationPage?.kind === "tags" && props.organizationPage.onManage()}>管理标签</button>
      <button onClick={() => props.organizationPage?.onSelectItem(null)}>选择未归类</button>
      <button onClick={() => props.organizationPage?.onSelectItem("topic-product")}>选择产品主题</button>
      <button onClick={() => props.organizationPage?.onQueryChange("产")}>输入主题搜索词</button>
      <button onClick={() => props.organizationPage?.kind === "topics" && props.organizationPage.onManage()}>管理主题</button>
      <button onClick={() => props.selectedNote && props.onAddTag(props.selectedNote, "tag-test")}>添加 test 标签</button>
      <button onClick={() => props.selectedNote && void props.onCreateAndAddTag(props.selectedNote, "新标签")}>创建并添加标签</button>
      <button onClick={() => props.selectedNote && props.onRemoveTag(props.selectedNote, "tag-video")}>移除当前标签</button>
      <button onClick={() => props.selectedNote && props.onSetTopic(props.selectedNote, null)}>清空当前主题</button>
      <button onClick={() => props.selectedNote && void props.onCreateAndSetTopic(props.selectedNote, "新主题")}>创建并设置主题</button>
      <button onClick={() => props.onToggleFavorite(newNote)}>收藏纸条</button>
      <button onClick={() => props.onDelete(newNote)}>移入回收站</button>
      <button onClick={() => props.onRestore({ ...newNote, isDeleted: true })}>恢复纸条</button>
      <button onClick={props.onPurge}>清空回收站</button>
      <span>activeView:{props.activeView}</span>
      <span>all:{props.counts.all}</span>
      <span>query:{props.query}</span>
      <span>tagQuery:{props.organizationPage?.kind === "tags" ? props.organizationPage.query : "none"}</span>
      <span>selectedTag:{props.organizationPage?.kind === "tags" ? props.organizationPage.selectedId ?? "untagged" : "untagged"}</span>
      <span>topicQuery:{props.organizationPage?.kind === "topics" ? props.organizationPage.query : "none"}</span>
      <span>selectedTopic:{props.organizationPage?.kind === "topics" ? props.organizationPage.selectedId ?? "unclassified" : "unclassified"}</span>
      <span>title:{props.listTitle}</span>
      <span>subtitle:{props.listSubtitle}</span>
      <span>selected:{props.selectedNote?.rawText ?? "none"}</span>
      <span>selectedTags:{props.selectedNote?.tags?.map((tag) => tag.name).join("|") ?? "none"}</span>
      <span>noteTags:{props.notes.map((note) => note.tags?.map((tag) => tag.name).join("|") ?? "none").join(";")}</span>
      <span>{props.notes.map((note) => note.rawText).join(",")}</span>
    </div>
  ),
}));
vi.mock("../components/capture/CaptureOverlay", () => ({
  CaptureOverlay: (props: { open: boolean; onSubmit: (rawText: string) => Promise<void> }) => (
    props.open ? <button onClick={() => void props.onSubmit("新灵感")}>确认收下</button> : null
  ),
}));
vi.mock("../components/search/SearchOverlay", () => ({
  SearchOverlay: (props: {
    open: boolean;
    onOpenResult: (result: {
      note: typeof newNote;
      score: number;
      matchReason: "原文命中";
      snippet: string;
    }) => void;
  }) => props.open ? (
    <button
      onClick={() => props.onOpenResult({
        note: newNote,
        score: 1,
        matchReason: "原文命中",
        snippet: newNote.rawText
      })}
    >
      打开搜索结果
    </button>
  ) : null
}));
vi.mock("../components/ui/Toast", () => ({ Toast: ({ message }: { message: string | null }) => <div>{message}</div> }));

import App from "./App";

describe("MainInboxApp", () => {
  beforeEach(() => {
    window.history.replaceState({}, "", "/");
    api.created = false;
    api.addTagToNote.mockReset();
    api.countUnclassifiedNotes.mockReset();
    api.countUntaggedNotes.mockReset();
    api.createAndAddTagToNote.mockReset();
    api.createAndSetNoteTopic.mockReset();
    api.createTag.mockReset();
    api.createTopic.mockReset();
    api.createNote.mockReset();
    api.deleteNote.mockReset();
    api.deleteTags.mockReset();
    api.deleteTopics.mockReset();
    api.getNote.mockReset();
    api.listNotesByTag.mockReset();
    api.listNotesByTopic.mockReset();
    api.listNotes.mockReset();
    api.listTags.mockReset();
    api.listTopics.mockReset();
    api.listUnclassifiedNotes.mockReset();
    api.listUntaggedNotes.mockReset();
    api.listenToNotesChanged.mockReset();
    api.listenToSearchResultOpen.mockReset();
    api.notesChangedListener = undefined;
    api.searchResultOpenListener = undefined;
    api.listenToNotesChanged.mockImplementation(async (listener: () => void) => {
      api.notesChangedListener = listener;
      return vi.fn();
    });
    api.listenToSearchResultOpen.mockImplementation(async (listener: typeof api.searchResultOpenListener) => {
      api.searchResultOpenListener = listener;
      return vi.fn();
    });
    api.restoreNote.mockReset();
    api.purgeTrash.mockReset();
    api.removeTagFromNote.mockReset();
    api.renameTag.mockReset();
    api.renameTopic.mockReset();
    api.searchNotes.mockReset();
    api.setNoteTopic.mockReset();
    api.toggleFavorite.mockReset();
    api.updateNoteText.mockReset();
    api.showPetAction.mockReset();
    api.showMainWindow.mockReset();
    api.showMainWindow.mockResolvedValue(undefined);
    api.getNote.mockResolvedValue(newNote);
    api.countUnclassifiedNotes.mockResolvedValue(0);
    api.countUntaggedNotes.mockResolvedValue(0);
    api.deleteTags.mockResolvedValue(0);
    api.deleteTopics.mockResolvedValue(0);
    api.createAndAddTagToNote.mockResolvedValue(undefined);
    api.createAndSetNoteTopic.mockResolvedValue(undefined);
    api.listNotesByTag.mockResolvedValue([]);
    api.listNotesByTopic.mockResolvedValue([]);
    api.listTags.mockResolvedValue([]);
    api.listTopics.mockResolvedValue([]);
    api.listUnclassifiedNotes.mockResolvedValue([]);
    api.listUntaggedNotes.mockResolvedValue([]);
    api.renameTag.mockResolvedValue(undefined);
    api.renameTopic.mockResolvedValue(undefined);
    api.listNotes.mockImplementation(async () => api.created ? [newNote] : []);
    api.searchNotes.mockResolvedValue([]);
  });

  it("喂猫猫成功后刷新纸条和数量", async () => {
    api.createNote.mockImplementation(async () => {
      api.created = true;
      return newNote;
    });
    render(<App />);

    await userEvent.click(screen.getByRole("button", { name: "打开喂猫猫" }));
    await userEvent.click(screen.getByRole("button", { name: "确认收下" }));

    expect(api.createNote).toHaveBeenCalledWith({ rawText: "新灵感", source: "quick_capture" });
    await waitFor(() => expect(screen.getByText("新灵感")).toBeInTheDocument());
    expect(screen.getByText("all:1")).toBeInTheDocument();
    expect(screen.getByText("收到了")).toBeInTheDocument();
  });

  it("喂猫猫失败时显示可重试反馈", async () => {
    api.createNote.mockRejectedValue(new Error("database unavailable"));
    render(<App />);

    await userEvent.click(screen.getByRole("button", { name: "打开喂猫猫" }));
    await userEvent.click(screen.getByRole("button", { name: "确认收下" }));

    expect(await screen.findByText("保存失败了，再试一次吧。")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "确认收下" })).toBeInTheDocument();
  });

  it("独立窗口写入后通过跨窗口事件立即刷新纸条箱", async () => {
    render(<App />);

    expect(screen.queryByText("新灵感")).not.toBeInTheDocument();
    await waitFor(() => expect(api.notesChangedListener).toBeDefined());
    await act(async () => {
      await new Promise((resolve) => window.setTimeout(resolve, 160));
    });
    api.listNotes.mockClear();

    api.created = true;
    await act(async () => {
      api.notesChangedListener?.();
      await new Promise((resolve) => window.setTimeout(resolve, 0));
    });

    expect(api.listNotes).toHaveBeenCalled();
    expect(await screen.findByText("新灵感")).toBeInTheDocument();
    expect(screen.getByText("all:1")).toBeInTheDocument();
  });

  it("收到独立问猫猫打开结果事件后定位到目标纸条", async () => {
    const targetNote = { ...newNote, id: "target-note", rawText: "让我想想喂点什么给猫猫" };
    api.searchNotes.mockResolvedValue([{
      note: targetNote,
      score: 1,
      matchReason: "原文命中",
      snippet: targetNote.rawText,
    }]);
    render(<App />);

    await waitFor(() => expect(api.searchResultOpenListener).toBeDefined());
    await act(async () => {
      api.searchResultOpenListener?.({
        result: {
          note: targetNote,
          score: 1,
          matchReason: "原文命中",
          snippet: targetNote.rawText,
        },
      });
      await new Promise((resolve) => window.setTimeout(resolve, 160));
    });

    expect(screen.getByText("query:让我想想喂点什么给猫猫")).toBeInTheDocument();
    expect(screen.getByText("selected:让我想想喂点什么给猫猫")).toBeInTheDocument();
    expect(await screen.findByText("让我想想喂点什么给猫猫")).toBeInTheDocument();
    await waitFor(() => expect(api.showMainWindow).toHaveBeenCalledOnce());
  });

  it("保留搜索词切换侧边栏时，在当前范围内搜索纸条", async () => {
    const favoriteNote = {
      ...newNote,
      id: "favorite-note",
      rawText: "喂喂猫猫收藏灵感",
      isFavorite: true,
    };
    const normalNote = {
      ...newNote,
      id: "normal-note",
      rawText: "喂喂猫猫普通灵感",
      isFavorite: false,
    };
    api.searchNotes.mockImplementation(async (input?: { scope?: "all" | "today" | "week" | "favorite" | "trash" }) => {
      if (input?.scope === "favorite") {
        return [{ note: favoriteNote, score: 1, matchReason: "原文命中", snippet: favoriteNote.rawText }];
      }
      return [
        { note: favoriteNote, score: 1, matchReason: "原文命中", snippet: favoriteNote.rawText },
        { note: normalNote, score: 0.9, matchReason: "字符相似", snippet: normalNote.rawText },
      ];
    });
    render(<App />);

    await userEvent.click(screen.getByRole("button", { name: "输入搜索词" }));
    await waitFor(() => expect(screen.getByText("喂喂猫猫收藏灵感,喂喂猫猫普通灵感")).toBeInTheDocument());

    await userEvent.click(screen.getByRole("button", { name: "切到收藏" }));

    await waitFor(() => expect(api.searchNotes).toHaveBeenCalledWith(expect.objectContaining({ scope: "favorite" })));
    await waitFor(() => expect(screen.getByText("喂喂猫猫收藏灵感")).toBeInTheDocument());
    expect(screen.queryByText("喂喂猫猫收藏灵感,喂喂猫猫普通灵感")).not.toBeInTheDocument();
    expect(screen.getByText("query:喂喂猫猫")).toBeInTheDocument();
    expect(screen.getByText("title:搜索结果")).toBeInTheDocument();
    expect(screen.getByText("subtitle:猫猫为你找到了「收藏」中按原文、主题、标签与相似度排序的纸条")).toBeInTheDocument();
  });

  it("清空搜索词后保留当前侧边栏范围", async () => {
    api.searchNotes.mockResolvedValue([{
      note: { ...newNote, rawText: "喂喂猫猫收藏灵感", isFavorite: true },
      score: 1,
      matchReason: "原文命中",
      snippet: "喂喂猫猫收藏灵感",
    }]);
    api.listNotes.mockImplementation(async (input?: { filter?: string }) => input?.filter === "favorite" ? [{ ...newNote, rawText: "收藏纸条", isFavorite: true }] : []);
    render(<App />);

    await userEvent.click(screen.getByRole("button", { name: "输入搜索词" }));
    await userEvent.click(screen.getByRole("button", { name: "切到收藏" }));
    await waitFor(() => expect(screen.getByText("title:搜索结果")).toBeInTheDocument());

    await userEvent.click(screen.getByRole("button", { name: "清空搜索词" }));

    await waitFor(() => expect(screen.getByText("title:收藏")).toBeInTheDocument());
    expect(screen.getByText("query:")).toBeInTheDocument();
    expect(screen.getByText("收藏纸条")).toBeInTheDocument();
  });

  it("打开标签工作台后默认展示未打标纸条", async () => {
    const untaggedNote = { ...newNote, id: "untagged-note", rawText: "还没打标签的纸条" };
    api.countUntaggedNotes.mockResolvedValue(1);
    api.listTags.mockResolvedValue([
      { id: "tag-video", name: "视频", createdAt: "2026-07-08T00:00:00Z", updatedAt: "2026-07-08T00:00:00Z", noteCount: 2 },
    ]);
    api.listUntaggedNotes.mockResolvedValue([untaggedNote]);
    render(<App />);

    await userEvent.click(screen.getByRole("button", { name: "打开标签工作台" }));

    await waitFor(() => expect(api.listUntaggedNotes).toHaveBeenCalled());
    expect(screen.getByText("activeView:tags")).toBeInTheDocument();
    expect(screen.getByText("selectedTag:untagged")).toBeInTheDocument();
    expect(screen.getByText("title:未打标")).toBeInTheDocument();
    expect(screen.getByText("subtitle:标签工作台 · 1 张日常纸条")).toBeInTheDocument();
    expect(screen.getByText("还没打标签的纸条")).toBeInTheDocument();
  });

  it("在标签工作台选择真实标签后按标签列出纸条", async () => {
    const videoNote = {
      ...newNote,
      id: "video-note",
      rawText: "视频剪辑灵感",
      tags: [{ id: "tag-video", name: "视频" }],
    };
    api.listTags.mockResolvedValue([
      { id: "tag-video", name: "视频", createdAt: "2026-07-08T00:00:00Z", updatedAt: "2026-07-08T00:00:00Z", noteCount: 1 },
    ]);
    api.listNotesByTag.mockResolvedValue([videoNote]);
    render(<App />);

    await userEvent.click(screen.getByRole("button", { name: "打开标签工作台" }));
    await userEvent.click(screen.getByRole("button", { name: "选择视频标签" }));

    await waitFor(() => expect(api.listNotesByTag).toHaveBeenCalledWith("tag-video"));
    expect(screen.getByText("selectedTag:tag-video")).toBeInTheDocument();
    expect(screen.getByText("title:视频")).toBeInTheDocument();
    expect(screen.getByText("视频剪辑灵感")).toBeInTheDocument();
  });

  it("标签工作台中间栏搜索只过滤标签名", async () => {
    api.listTags.mockResolvedValue([
      { id: "tag-video", name: "视频", createdAt: "2026-07-08T00:00:00Z", updatedAt: "2026-07-08T00:00:00Z", noteCount: 1 },
    ]);
    render(<App />);

    await userEvent.click(screen.getByRole("button", { name: "打开标签工作台" }));
    await waitFor(() => expect(screen.getByText("activeView:tags")).toBeInTheDocument());
    api.searchNotes.mockClear();
    await userEvent.click(screen.getByRole("button", { name: "输入标签搜索词" }));

    expect(screen.getByText("tagQuery:视")).toBeInTheDocument();
    expect(screen.getByText("query:")).toBeInTheDocument();
    expect(screen.getByText("activeView:tags")).toBeInTheDocument();
    expect(api.searchNotes).not.toHaveBeenCalled();
  });

  it("标签工作台顶部搜索跳回全局纸条搜索", async () => {
    const globalNote = { ...newNote, id: "global-note", rawText: "视频之外的全局灵感" };
    api.listUntaggedNotes.mockResolvedValue([{ ...newNote, rawText: "未打标纸条" }]);
    api.searchNotes.mockResolvedValue([
      { note: globalNote, score: 1, matchReason: "标签命中", snippet: globalNote.rawText },
    ]);
    render(<App />);

    await userEvent.click(screen.getByRole("button", { name: "打开标签工作台" }));
    await waitFor(() => expect(screen.getByText("activeView:tags")).toBeInTheDocument());
    await userEvent.click(screen.getByRole("button", { name: "输入搜索词" }));

    await waitFor(() => expect(api.searchNotes).toHaveBeenCalledWith(expect.objectContaining({ scope: "all", includeDeleted: false })));
    expect(screen.getByText("activeView:all")).toBeInTheDocument();
    expect(screen.getByText("title:搜索结果")).toBeInTheDocument();
    expect(screen.getByText("subtitle:猫猫为你找到了「全部纸条」中按原文、主题、标签与相似度排序的纸条")).toBeInTheDocument();
  });

  it("当前纸条移出所选标签后立即离开工作台列表", async () => {
    const taggedNote = {
      ...newNote,
      id: "tagged-note",
      rawText: "带视频标签的纸条",
      tags: [{ id: "tag-video", name: "视频" }],
    };
    const nextNote = {
      ...newNote,
      id: "next-note",
      rawText: "下一张视频纸条",
      tags: [{ id: "tag-video", name: "视频" }],
    };
    api.listTags.mockResolvedValue([
      { id: "tag-video", name: "视频", createdAt: "2026-07-08T00:00:00Z", updatedAt: "2026-07-08T00:00:00Z", noteCount: 2 },
    ]);
    api.listNotesByTag
      .mockResolvedValueOnce([taggedNote])
      .mockResolvedValueOnce([nextNote]);
    api.getNote.mockResolvedValue({ ...taggedNote, tags: [] });
    api.removeTagFromNote.mockResolvedValue(undefined);
    render(<App />);

    await userEvent.click(screen.getByRole("button", { name: "打开标签工作台" }));
    await userEvent.click(screen.getByRole("button", { name: "选择视频标签" }));
    await waitFor(() => expect(screen.getByText("selected:带视频标签的纸条")).toBeInTheDocument());

    await userEvent.click(screen.getByRole("button", { name: "移除当前标签" }));

    await waitFor(() => expect(api.removeTagFromNote).toHaveBeenCalledWith("tagged-note", "tag-video"));
    await waitFor(() => expect(screen.getByText("selected:下一张视频纸条")).toBeInTheDocument());
    expect(screen.queryByText("带视频标签的纸条,下一张视频纸条")).not.toBeInTheDocument();
  });

  it("标签工作台添加标签后同步更新右侧列表中的纸条摘要数据", async () => {
    const taggedNote = {
      ...newNote,
      id: "tagged-note",
      rawText: "托尔斯泰标签下的纸条",
      tags: [{ id: "tag-video", name: "托尔斯泰" }],
    };
    const updatedNote = {
      ...taggedNote,
      tags: [
        { id: "tag-video", name: "托尔斯泰" },
        { id: "tag-test", name: "test" },
      ],
    };
    api.listTags.mockResolvedValue([
      { id: "tag-video", name: "托尔斯泰", createdAt: "2026-07-08T00:00:00Z", updatedAt: "2026-07-08T00:00:00Z", noteCount: 1 },
      { id: "tag-new", name: "新标签", createdAt: "2026-07-08T00:00:00Z", updatedAt: "2026-07-08T00:00:00Z", noteCount: 1 },
      { id: "tag-test", name: "test", createdAt: "2026-07-08T00:00:00Z", updatedAt: "2026-07-08T00:00:00Z", noteCount: 1 },
    ]);
    api.listNotesByTag
      .mockResolvedValueOnce([taggedNote])
      .mockResolvedValueOnce([taggedNote]);
    api.getNote.mockResolvedValue(updatedNote);
    api.addTagToNote.mockResolvedValue(undefined);
    render(<App />);

    await userEvent.click(screen.getByRole("button", { name: "打开标签工作台" }));
    await userEvent.click(screen.getByRole("button", { name: "选择视频标签" }));
    await waitFor(() => expect(screen.getByText("selected:托尔斯泰标签下的纸条")).toBeInTheDocument());

    await userEvent.click(screen.getByRole("button", { name: "添加 test 标签" }));

    await waitFor(() => expect(api.addTagToNote).toHaveBeenCalledWith("tagged-note", "tag-test"));
    expect(api.addTagToNote).toHaveBeenCalledTimes(1);
    expect(api.createTag).not.toHaveBeenCalled();
    await waitFor(() => expect(screen.getByText("selectedTags:托尔斯泰|test")).toBeInTheDocument());
    expect(screen.getByText("noteTags:托尔斯泰|test")).toBeInTheDocument();
  });

  it("创建标签并绑定纸条只调用一次原子命令", async () => {
    const note = { ...newNote, tags: [] };
    const updatedNote = { ...note, tags: [{ id: "tag-new", name: "新标签" }] };
    api.listNotes.mockResolvedValue([note]);
    api.getNote.mockResolvedValue(updatedNote);
    render(<App />);
    await waitFor(() => expect(screen.getByText("selected:新灵感")).toBeInTheDocument());
    api.getNote.mockClear();

    await userEvent.click(screen.getByRole("button", { name: "创建并添加标签" }));

    await waitFor(() => expect(api.createAndAddTagToNote).toHaveBeenCalledWith("new-note", "新标签"));
    expect(api.createTag).not.toHaveBeenCalled();
    expect(api.addTagToNote).not.toHaveBeenCalled();
    await waitFor(() => expect(screen.getByText("selectedTags:新标签")).toBeInTheDocument());
  });

  it("整理写入失败时显示反馈且不刷新纸条", async () => {
    api.listNotes.mockResolvedValue([newNote]);
    api.createAndSetNoteTopic.mockRejectedValue(new Error("主题写入失败"));
    render(<App />);
    await waitFor(() => expect(screen.getByText("selected:新灵感")).toBeInTheDocument());
    api.getNote.mockClear();

    await userEvent.click(screen.getByRole("button", { name: "创建并设置主题" }));

    expect(await screen.findByText("主题写入失败")).toBeInTheDocument();
    expect(api.getNote).not.toHaveBeenCalled();
  });

  it("打开主题工作台后默认展示未归类纸条", async () => {
    const unclassifiedNote = { ...newNote, id: "unclassified-note", rawText: "还没归主题的纸条" };
    api.countUnclassifiedNotes.mockResolvedValue(1);
    api.listTopics.mockResolvedValue([
      { id: "topic-product", name: "产品", createdAt: "2026-07-08T00:00:00Z", updatedAt: "2026-07-08T00:00:00Z", noteCount: 2 },
    ]);
    api.listUnclassifiedNotes.mockResolvedValue([unclassifiedNote]);
    render(<App />);

    await userEvent.click(screen.getByRole("button", { name: "打开主题工作台" }));

    await waitFor(() => expect(api.listUnclassifiedNotes).toHaveBeenCalled());
    expect(screen.getByText("activeView:topics")).toBeInTheDocument();
    expect(screen.getByText("selectedTopic:unclassified")).toBeInTheDocument();
    expect(screen.getByText("title:未归类")).toBeInTheDocument();
    expect(screen.getByText("subtitle:主题工作台 · 1 张日常纸条")).toBeInTheDocument();
    expect(screen.getByText("还没归主题的纸条")).toBeInTheDocument();
  });

  it("在主题工作台选择真实主题后按主题列出纸条", async () => {
    const productNote = {
      ...newNote,
      id: "product-note",
      rawText: "产品路线灵感",
      topic: { id: "topic-product", name: "产品" },
    };
    api.listTopics.mockResolvedValue([
      { id: "topic-product", name: "产品", createdAt: "2026-07-08T00:00:00Z", updatedAt: "2026-07-08T00:00:00Z", noteCount: 1 },
    ]);
    api.listNotesByTopic.mockResolvedValue([productNote]);
    render(<App />);

    await userEvent.click(screen.getByRole("button", { name: "打开主题工作台" }));
    await userEvent.click(screen.getByRole("button", { name: "选择产品主题" }));

    await waitFor(() => expect(api.listNotesByTopic).toHaveBeenCalledWith("topic-product"));
    expect(screen.getByText("selectedTopic:topic-product")).toBeInTheDocument();
    expect(screen.getByText("title:产品")).toBeInTheDocument();
    expect(screen.getByText("产品路线灵感")).toBeInTheDocument();
  });

  it("主题工作台中间栏搜索只过滤主题名", async () => {
    api.listTopics.mockResolvedValue([
      { id: "topic-product", name: "产品", createdAt: "2026-07-08T00:00:00Z", updatedAt: "2026-07-08T00:00:00Z", noteCount: 1 },
    ]);
    render(<App />);

    await userEvent.click(screen.getByRole("button", { name: "打开主题工作台" }));
    await waitFor(() => expect(screen.getByText("activeView:topics")).toBeInTheDocument());
    api.searchNotes.mockClear();
    await userEvent.click(screen.getByRole("button", { name: "输入主题搜索词" }));

    expect(screen.getByText("topicQuery:产")).toBeInTheDocument();
    expect(screen.getByText("query:")).toBeInTheDocument();
    expect(screen.getByText("activeView:topics")).toBeInTheDocument();
    expect(api.searchNotes).not.toHaveBeenCalled();
  });

  it("主题工作台顶部搜索跳回全局纸条搜索", async () => {
    const globalNote = { ...newNote, id: "global-topic-note", rawText: "主题之外的全局灵感" };
    api.listUnclassifiedNotes.mockResolvedValue([{ ...newNote, rawText: "未归类纸条" }]);
    api.searchNotes.mockResolvedValue([
      { note: globalNote, score: 1, matchReason: "主题命中", snippet: globalNote.rawText },
    ]);
    render(<App />);

    await userEvent.click(screen.getByRole("button", { name: "打开主题工作台" }));
    await waitFor(() => expect(screen.getByText("activeView:topics")).toBeInTheDocument());
    await userEvent.click(screen.getByRole("button", { name: "输入搜索词" }));

    await waitFor(() => expect(api.searchNotes).toHaveBeenCalledWith(expect.objectContaining({ scope: "all", includeDeleted: false })));
    expect(screen.getByText("activeView:all")).toBeInTheDocument();
    expect(screen.getByText("title:搜索结果")).toBeInTheDocument();
    expect(screen.getByText("subtitle:猫猫为你找到了「全部纸条」中按原文、主题、标签与相似度排序的纸条")).toBeInTheDocument();
  });

  it("当前纸条移出所选主题后立即离开工作台列表", async () => {
    const topicNote = {
      ...newNote,
      id: "topic-note",
      rawText: "产品主题纸条",
      topic: { id: "topic-product", name: "产品" },
    };
    const nextNote = {
      ...newNote,
      id: "next-topic-note",
      rawText: "下一张产品纸条",
      topic: { id: "topic-product", name: "产品" },
    };
    api.listTopics.mockResolvedValue([
      { id: "topic-product", name: "产品", createdAt: "2026-07-08T00:00:00Z", updatedAt: "2026-07-08T00:00:00Z", noteCount: 2 },
    ]);
    api.listNotesByTopic
      .mockResolvedValueOnce([topicNote])
      .mockResolvedValueOnce([nextNote]);
    api.getNote.mockResolvedValue({ ...topicNote, topic: null });
    api.setNoteTopic.mockResolvedValue(undefined);
    render(<App />);

    await userEvent.click(screen.getByRole("button", { name: "打开主题工作台" }));
    await userEvent.click(screen.getByRole("button", { name: "选择产品主题" }));
    await waitFor(() => expect(screen.getByText("selected:产品主题纸条")).toBeInTheDocument());

    await userEvent.click(screen.getByRole("button", { name: "清空当前主题" }));

    await waitFor(() => expect(api.setNoteTopic).toHaveBeenCalledWith("topic-note", null));
    await waitFor(() => expect(screen.getByText("selected:下一张产品纸条")).toBeInTheDocument());
    expect(screen.queryByText("产品主题纸条,下一张产品纸条")).not.toBeInTheDocument();
  });

  it("在标签管理弹窗中重命名标签", async () => {
    api.listTags.mockResolvedValue([
      { id: "tag-video", name: "视频", createdAt: "2026-07-08T00:00:00Z", updatedAt: "2026-07-08T00:00:00Z", noteCount: 1 },
    ]);
    api.renameTag.mockResolvedValue({ id: "tag-video", name: "剪辑", createdAt: "2026-07-08T00:00:00Z", updatedAt: "2026-07-08T00:00:00Z" });
    render(<App />);

    await userEvent.click(screen.getByRole("button", { name: "打开标签工作台" }));
    await userEvent.click(screen.getByRole("button", { name: "管理标签" }));
    expect(await screen.findByRole("dialog", { name: "标签管理弹窗" })).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "重命名标签 视频" }));
    await userEvent.clear(screen.getByLabelText("标签名称 视频"));
    await userEvent.type(screen.getByLabelText("标签名称 视频"), "剪辑");
    await userEvent.click(screen.getByRole("button", { name: "重命名标签 视频" }));

    await waitFor(() => expect(api.renameTag).toHaveBeenCalledWith("tag-video", "剪辑"));
    expect(screen.getByText("标签已重命名")).toBeInTheDocument();
  });

  it("删除当前标签后回到未打标列表", async () => {
    const taggedNote = {
      ...newNote,
      id: "tagged-note",
      rawText: "会被移出视频标签的纸条",
      tags: [{ id: "tag-video", name: "视频" }],
    };
    const untaggedNote = { ...newNote, id: "untagged-after-delete", rawText: "删除标签后的未打标纸条" };
    api.listTags.mockResolvedValue([
      { id: "tag-video", name: "视频", createdAt: "2026-07-08T00:00:00Z", updatedAt: "2026-07-08T00:00:00Z", noteCount: 1 },
    ]);
    api.listNotesByTag.mockResolvedValue([taggedNote]);
    api.listUntaggedNotes.mockResolvedValue([untaggedNote]);
    api.deleteTags.mockResolvedValue(1);
    render(<App />);

    await userEvent.click(screen.getByRole("button", { name: "打开标签工作台" }));
    await userEvent.click(screen.getByRole("button", { name: "选择视频标签" }));
    await waitFor(() => expect(screen.getByText("selected:会被移出视频标签的纸条")).toBeInTheDocument());
    await userEvent.click(screen.getByRole("button", { name: "管理标签" }));
    await userEvent.click(await screen.findByLabelText("选择标签 视频"));
    await userEvent.click(screen.getByRole("button", { name: "删除标签" }));

    expect(api.deleteTags).not.toHaveBeenCalled();
    expect(screen.getByRole("dialog", { name: "标签删除确认" })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "确认删除" }));
    await waitFor(() => expect(api.deleteTags).toHaveBeenCalledWith(["tag-video"]));
    await waitFor(() => expect(screen.getByText("selectedTag:untagged")).toBeInTheDocument());
    expect(screen.getByText("删除标签后的未打标纸条")).toBeInTheDocument();
    expect(screen.getByText("已删除1个标签")).toBeInTheDocument();
  });

  it("取消删除标签确认时不调用后端", async () => {
    api.listTags.mockResolvedValue([
      { id: "tag-video", name: "视频", createdAt: "2026-07-08T00:00:00Z", updatedAt: "2026-07-08T00:00:00Z", noteCount: 1 },
    ]);
    render(<App />);

    await userEvent.click(screen.getByRole("button", { name: "打开标签工作台" }));
    await userEvent.click(screen.getByRole("button", { name: "管理标签" }));
    await userEvent.click(await screen.findByRole("button", { name: "删除标签 视频" }));
    expect(screen.getByRole("dialog", { name: "标签删除确认" })).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "取消" }));

    expect(api.deleteTags).not.toHaveBeenCalled();
    expect(screen.queryByRole("dialog", { name: "标签删除确认" })).not.toBeInTheDocument();
    expect(screen.getByRole("dialog", { name: "标签管理弹窗" })).toBeInTheDocument();
  });

  it("删除标签失败时保留确认层并显示错误", async () => {
    api.listTags.mockResolvedValue([
      { id: "tag-video", name: "视频", createdAt: "2026-07-08T00:00:00Z", updatedAt: "2026-07-08T00:00:00Z", noteCount: 1 },
    ]);
    api.deleteTags.mockRejectedValue(new Error("database is locked"));
    render(<App />);

    await userEvent.click(screen.getByRole("button", { name: "打开标签工作台" }));
    await userEvent.click(screen.getByRole("button", { name: "管理标签" }));
    await userEvent.click(await screen.findByRole("button", { name: "删除标签 视频" }));
    await userEvent.click(screen.getByRole("button", { name: "确认删除" }));

    expect(await screen.findByText("database is locked")).toBeInTheDocument();
    expect(screen.getByRole("dialog", { name: "标签删除确认" })).toBeInTheDocument();
  });

  it("在主题管理弹窗中重命名主题", async () => {
    api.listTopics.mockResolvedValue([
      { id: "topic-product", name: "产品", createdAt: "2026-07-08T00:00:00Z", updatedAt: "2026-07-08T00:00:00Z", noteCount: 1 },
    ]);
    api.renameTopic.mockResolvedValue({ id: "topic-product", name: "项目", createdAt: "2026-07-08T00:00:00Z", updatedAt: "2026-07-08T00:00:00Z" });
    render(<App />);

    await userEvent.click(screen.getByRole("button", { name: "打开主题工作台" }));
    await userEvent.click(screen.getByRole("button", { name: "管理主题" }));
    expect(await screen.findByRole("dialog", { name: "主题管理弹窗" })).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "重命名主题 产品" }));
    await userEvent.clear(screen.getByLabelText("主题名称 产品"));
    await userEvent.type(screen.getByLabelText("主题名称 产品"), "项目");
    await userEvent.click(screen.getByRole("button", { name: "重命名主题 产品" }));

    await waitFor(() => expect(api.renameTopic).toHaveBeenCalledWith("topic-product", "项目"));
    expect(screen.getByText("主题已重命名")).toBeInTheDocument();
  });

  it("删除当前主题后回到未归类列表", async () => {
    const topicNote = {
      ...newNote,
      id: "topic-note",
      rawText: "会被移出产品主题的纸条",
      topic: { id: "topic-product", name: "产品" },
    };
    const unclassifiedNote = { ...newNote, id: "unclassified-after-delete", rawText: "删除主题后的未归类纸条" };
    api.listTopics.mockResolvedValue([
      { id: "topic-product", name: "产品", createdAt: "2026-07-08T00:00:00Z", updatedAt: "2026-07-08T00:00:00Z", noteCount: 1 },
    ]);
    api.listNotesByTopic.mockResolvedValue([topicNote]);
    api.listUnclassifiedNotes.mockResolvedValue([unclassifiedNote]);
    api.deleteTopics.mockResolvedValue(1);
    render(<App />);

    await userEvent.click(screen.getByRole("button", { name: "打开主题工作台" }));
    await userEvent.click(screen.getByRole("button", { name: "选择产品主题" }));
    await waitFor(() => expect(screen.getByText("selected:会被移出产品主题的纸条")).toBeInTheDocument());
    await userEvent.click(screen.getByRole("button", { name: "管理主题" }));
    await userEvent.click(await screen.findByLabelText("选择主题 产品"));
    await userEvent.click(screen.getByRole("button", { name: "删除主题" }));

    expect(api.deleteTopics).not.toHaveBeenCalled();
    expect(screen.getByRole("dialog", { name: "主题删除确认" })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "确认删除" }));
    await waitFor(() => expect(api.deleteTopics).toHaveBeenCalledWith(["topic-product"]));
    await waitFor(() => expect(screen.getByText("selectedTopic:unclassified")).toBeInTheDocument());
    expect(screen.getByText("删除主题后的未归类纸条")).toBeInTheDocument();
    expect(screen.getByText("已删除1个主题")).toBeInTheDocument();
  });

  it("收藏、移入回收站和恢复后刷新纸条箱", async () => {
    api.toggleFavorite.mockResolvedValue({ ...newNote, isFavorite: true });
    api.deleteNote.mockResolvedValue(undefined);
    api.restoreNote.mockResolvedValue(undefined);
    api.purgeTrash.mockResolvedValue(1);
    render(<App />);

    await userEvent.click(screen.getByRole("button", { name: "收藏纸条" }));
    await waitFor(() => expect(api.toggleFavorite).toHaveBeenCalledWith("new-note"));

    await userEvent.click(screen.getByRole("button", { name: "移入回收站" }));
    await waitFor(() => expect(api.deleteNote).toHaveBeenCalledWith("new-note"));
    expect(screen.getByText("纸条已放入回收站")).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "恢复纸条" }));
    await waitFor(() => expect(api.restoreNote).toHaveBeenCalledWith("new-note"));
    expect(screen.getByText("纸条已恢复")).toBeInTheDocument();
    expect(api.listNotes).toHaveBeenCalled();
  });

  it("清空整个回收站前二次确认，确认后永久删除并刷新", async () => {
    api.purgeTrash.mockResolvedValue(1);
    api.listNotes.mockImplementation(async (input?: { filter?: string }) => input?.filter === "trash" ? [{ ...newNote, isDeleted: true }] : []);
    render(<App />);

    await waitFor(() => expect(screen.getByText("all:0")).toBeInTheDocument());
    await userEvent.click(screen.getByRole("button", { name: "清空回收站" }));

    expect(screen.getByRole("dialog", { name: "清空回收站确认" })).toBeInTheDocument();
    expect(screen.getByText("清空整个回收站？")).toBeInTheDocument();
    expect(screen.getByText("这个操作无法撤销。清空后，回收站中的 1 张纸条会被彻底删除。")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "确认清空" }));

    await waitFor(() => expect(api.purgeTrash).toHaveBeenCalledWith());
    expect(screen.getByText("已清空1张回收站纸条")).toBeInTheDocument();
    expect(api.listNotes).toHaveBeenCalled();
  });

  it("清空失败时显示错误反馈", async () => {
    api.purgeTrash.mockRejectedValue(new Error("database is locked"));
    api.listNotes.mockImplementation(async (input?: { filter?: string }) => input?.filter === "trash" ? [{ ...newNote, isDeleted: true }] : []);
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => undefined);
    render(<App />);

    await userEvent.click(screen.getByRole("button", { name: "清空回收站" }));
    await userEvent.click(screen.getByRole("button", { name: "确认清空" }));

    await waitFor(() => expect(api.purgeTrash).toHaveBeenCalledWith());
    expect(screen.getByText("清空失败：database is locked")).toBeInTheDocument();
    errorSpy.mockRestore();
  });

  it("取消二次确认时不清空回收站纸条", async () => {
    api.listNotes.mockImplementation(async (input?: { filter?: string }) => input?.filter === "trash" ? [{ ...newNote, isDeleted: true }] : []);
    render(<App />);

    await userEvent.click(screen.getByRole("button", { name: "清空回收站" }));
    await userEvent.click(screen.getByRole("button", { name: "取消" }));

    expect(api.purgeTrash).not.toHaveBeenCalled();
    expect(screen.queryByRole("dialog", { name: "清空回收站确认" })).not.toBeInTheDocument();
  });
});

describe("PetDesktopApp", () => {
  beforeEach(() => {
    window.history.replaceState({}, "", "/?window=pet");
    api.listNotes.mockReset();
    api.listenToNotesChanged.mockReset();
    api.notesChangedListener = undefined;
    api.feedbackListener = undefined;
    api.searchNotes.mockReset();
    api.searchNotes.mockResolvedValue([]);
    api.showPetAction.mockReset();
    api.showPetAction.mockResolvedValue(undefined);
    api.listenToNotesChanged.mockImplementation(async (listener: () => void) => {
      api.notesChangedListener = listener;
      return vi.fn();
    });
    api.listenToPetFeedback.mockImplementation(async (listener: (feedback: { kind: string }) => void) => {
      api.feedbackListener = listener;
      return vi.fn();
    });
  });

  it("收到跨窗口纸条变更后立即刷新今日计数", async () => {
    api.listNotes
      .mockResolvedValueOnce(Array.from({ length: 4 }, () => newNote))
      .mockResolvedValue(Array.from({ length: 5 }, () => newNote));
    render(<App />);

    expect(await screen.findByText("今天已收下4张纸条。")).toBeInTheDocument();
    await waitFor(() => expect(api.notesChangedListener).toBeDefined());
    await act(async () => {
      api.notesChangedListener?.();
    });

    expect(await screen.findByText("今天已收下5张纸条。")).toBeInTheDocument();
  });

  it("右键点击猫猫时显示产品自绘菜单且不直接打开交互窗口", async () => {
    api.listNotes.mockResolvedValue([]);
    render(<App />);
    const pet = await screen.findByRole("button", { name: "黑猫桌宠" });

    fireEvent.contextMenu(pet);
    expect(screen.getByRole("button", { name: "打开纸条箱" })).toBeInTheDocument();
    expect(api.showPetAction).not.toHaveBeenCalled();
  });

  it("点击猫猫时打开独立喂猫猫窗口", async () => {
    api.listNotes.mockResolvedValue([]);
    render(<App />);

    const pet = await screen.findByRole("button", { name: "黑猫桌宠" });
    Object.defineProperty(pet, "setPointerCapture", { value: vi.fn() });
    fireEvent.pointerDown(pet, { button: 0, pointerId: 1, screenX: 100, screenY: 100 });
    fireEvent.pointerUp(pet, { button: 0, pointerId: 1, screenX: 100, screenY: 100 });
    expect(api.showPetAction).toHaveBeenCalledWith("capture");
  });
});

describe("PetActionApp", () => {
  beforeEach(() => {
    window.history.replaceState({}, "", "/?window=pet-action&mode=capture");
    api.createNote.mockReset();
    api.createNote.mockResolvedValue(newNote);
    api.hidePetAction.mockReset();
    api.hidePetAction.mockResolvedValue(undefined);
    api.markPetActionReady.mockReset();
    api.markPetActionReady.mockResolvedValue(undefined);
    api.sendPetFeedback.mockReset();
    api.sendPetFeedback.mockResolvedValue(undefined);
    api.emitSearchResultOpen.mockReset();
    api.emitSearchResultOpen.mockResolvedValue(undefined);
    api.showMainWindow.mockReset();
    api.showMainWindow.mockResolvedValue(undefined);
  });

  it("在独立窗口完成喂猫猫后发送反馈并隐藏窗口", async () => {
    render(<App />);
    await waitFor(() => expect(api.markPetActionReady).toHaveBeenCalledWith("capture"));

    await userEvent.click(await screen.findByRole("button", { name: "确认收下" }));

    expect(api.createNote).toHaveBeenCalledWith({ rawText: "新灵感", source: "quick_capture" });
    expect(api.sendPetFeedback).toHaveBeenCalledWith({ kind: "received" });
    expect(api.hidePetAction).toHaveBeenCalledOnce();
  });

  it("反馈事件发送失败时仍按保存成功关闭窗口", async () => {
    api.sendPetFeedback.mockRejectedValueOnce(new Error("pet feedback unavailable"));
    render(<App />);
    await waitFor(() => expect(api.markPetActionReady).toHaveBeenCalledWith("capture"));

    await userEvent.click(await screen.findByRole("button", { name: "确认收下" }));

    expect(api.createNote).toHaveBeenCalledWith({ rawText: "新灵感", source: "quick_capture" });
    await waitFor(() => expect(api.hidePetAction).toHaveBeenCalledOnce());
    expect(screen.queryByText("保存失败了，再试一次吧。")).not.toBeInTheDocument();
  });

  it("直接根据窗口 URL 渲染模式并在内容挂载后报告 ready", async () => {
    render(<App />);

    expect(await screen.findByRole("button", { name: "确认收下" })).toBeInTheDocument();
    expect(api.markPetActionReady).toHaveBeenCalledWith("capture");
  });

  it("焦点不在输入框时也能用 Escape 关闭交互窗口", async () => {
    render(<App />);
    const submit = await screen.findByRole("button", { name: "确认收下" });
    submit.focus();

    fireEvent.keyDown(submit, { key: "Escape" });

    expect(api.hidePetAction).toHaveBeenCalledOnce();
  });

  it("打开搜索结果时先通知主后台再关闭交互窗口", async () => {
    window.history.replaceState({}, "", "/?window=pet-action&mode=search");
    api.sendPetFeedback.mockRejectedValueOnce(new Error("pet feedback unavailable"));
    let finishClosing: (() => void) | undefined;
    api.hidePetAction.mockImplementation(() => new Promise<void>((resolve) => {
      finishClosing = resolve;
    }));
    render(<App />);

    await userEvent.click(await screen.findByRole("button", { name: "打开搜索结果" }));

    expect(api.emitSearchResultOpen).toHaveBeenCalledWith({
      result: {
        note: newNote,
        score: 1,
        matchReason: "原文命中",
        snippet: newNote.rawText,
      },
    });
    expect(api.hidePetAction).toHaveBeenCalledOnce();

    finishClosing?.();
    expect(api.showMainWindow).not.toHaveBeenCalled();
  });
});
