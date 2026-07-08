import { describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NotesLayout } from "./NotesLayout";
import type { Note, NoteFilter } from "../../modules/notes/noteTypes";

const counts: Record<NoteFilter, number> = {
  all: 0,
  today: 0,
  week: 0,
  favorite: 0,
  trash: 0,
};

const baseNote: Note = {
  id: "note-video",
  createdAt: "2026-07-08T10:00:00Z",
  updatedAt: "2026-07-08T10:00:00Z",
  rawText: "想起来了，想做的小视频似乎是：介绍一下自己的 vb 小玩意？",
  source: "quick_capture",
  isFavorite: false,
  isDeleted: false,
  digestStatus: "undigested",
  tags: [{ id: "tag-video", name: "视频" }],
  topic: { id: "topic-creation", name: "小视频创作" },
};

function renderLayout(overrides: Partial<Parameters<typeof NotesLayout>[0]> = {}) {
  return render(
    <NotesLayout
      activeView="all"
      filter="all"
      query=""
      notes={[]}
      selectedNote={null}
      searchResults={null}
      counts={counts}
      listTitle="全部纸条"
      listSubtitle="按创建时间倒序排列"
      organizationPage={null}
      onFilterChange={vi.fn()}
      onOpenTagWorkbench={vi.fn()}
      onOpenTopicWorkbench={vi.fn()}
      onQueryChange={vi.fn()}
      onOpenCapture={vi.fn()}
      onOpenSearch={vi.fn()}
      onSelectNote={vi.fn()}
      onToggleFavorite={vi.fn()}
      onCopy={vi.fn()}
      onDelete={vi.fn()}
      onRestore={vi.fn()}
      onPurge={vi.fn()}
      tags={[]}
      topics={[]}
      onUpdateText={vi.fn()}
      onAddTag={vi.fn()}
      onRemoveTag={vi.fn()}
      onCreateAndAddTag={vi.fn()}
      onSetTopic={vi.fn()}
      onCreateAndSetTopic={vi.fn()}
      {...overrides}
    />,
  );
}

describe("NotesLayout", () => {
  it("describes only implemented local organization capabilities", () => {
    renderLayout();

    expect(screen.getByText("本地数据库 · 手动整理")).toBeInTheDocument();
    expect(screen.queryByText("本地数据库 · 可导出 Markdown")).not.toBeInTheDocument();
  });

  it("clears the search query without opening the search overlay", async () => {
    const onQueryChange = vi.fn();
    const onOpenSearch = vi.fn();
    renderLayout({
      query: "让我想想喂点什么给猫猫",
      onQueryChange,
      onOpenSearch,
    });

    await userEvent.click(screen.getByRole("button", { name: "清空搜索" }));

    expect(onQueryChange).toHaveBeenCalledWith("");
    expect(onOpenSearch).not.toHaveBeenCalled();
  });

  it("renders the tag workbench as an independent organization page", async () => {
    const onTagQueryChange = vi.fn();
    const onSelectTag = vi.fn();
    const onManage = vi.fn();
    const onCreateItem = vi.fn();
    const onSelectNote = vi.fn();
    renderLayout({
      activeView: "tags",
      listTitle: "未打标",
      listSubtitle: "标签工作台 · 2 张日常纸条",
      notes: [baseNote],
      selectedNote: null,
      tags: [
        { id: "tag-video", name: "视频", createdAt: "2026-07-08T00:00:00Z", updatedAt: "2026-07-08T00:00:00Z", noteCount: 3 },
        { id: "tag-book", name: "读书", createdAt: "2026-07-08T00:00:00Z", updatedAt: "2026-07-08T00:00:00Z", noteCount: 1 },
      ],
      organizationPage: {
        kind: "tags",
        query: "",
        selectedId: null,
        virtualLabel: "未打标",
        virtualCount: 2,
        items: [
          { id: "tag-video", name: "视频", createdAt: "2026-07-08T00:00:00Z", updatedAt: "2026-07-08T00:00:00Z", noteCount: 3 },
          { id: "tag-book", name: "读书", createdAt: "2026-07-08T00:00:00Z", updatedAt: "2026-07-08T00:00:00Z", noteCount: 1 },
        ],
        notes: [baseNote],
        selectedNote: null,
        tags: [
          { id: "tag-video", name: "视频", createdAt: "2026-07-08T00:00:00Z", updatedAt: "2026-07-08T00:00:00Z", noteCount: 3 },
          { id: "tag-book", name: "读书", createdAt: "2026-07-08T00:00:00Z", updatedAt: "2026-07-08T00:00:00Z", noteCount: 1 },
        ],
        topics: [{ id: "topic-creation", name: "小视频创作", createdAt: "2026-07-08T00:00:00Z", updatedAt: "2026-07-08T00:00:00Z", noteCount: 1 }],
        onQueryChange: onTagQueryChange,
        onCreateItem,
        onSelectItem: onSelectTag,
        onManage,
        onSelectNote,
        onAddTag: vi.fn(),
        onRemoveTag: vi.fn(),
        onCreateAndAddTag: vi.fn(),
        onSetTopic: vi.fn(),
        onCreateAndSetTopic: vi.fn(),
      },
      onSelectNote,
    });

    expect(screen.getByRole("heading", { name: "标签" })).toBeInTheDocument();
    expect(screen.getByText("按标签查看纸条")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "未打标 · 2 张纸条" })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "纸条详情" })).not.toBeInTheDocument();
    expect(screen.getByText("选择一张纸条后，可以在这里设置主题和标签。")).toBeInTheDocument();

    await userEvent.type(screen.getByPlaceholderText("搜索或输入标签名"), "视");
    expect(onTagQueryChange).toHaveBeenCalledWith("视");

    await userEvent.click(screen.getByRole("button", { name: "未打标 2" }));
    expect(onSelectTag).toHaveBeenCalledWith(null);

    await userEvent.click(screen.getByRole("button", { name: "视频 3" }));
    expect(onSelectTag).toHaveBeenCalledWith("tag-video");

    await userEvent.click(screen.getByRole("button", { name: "新建标签" }));
    expect(onCreateItem).toHaveBeenCalledWith("");

    await userEvent.click(screen.getByRole("button", { name: "管理标签" }));
    expect(onManage).toHaveBeenCalledOnce();

    await userEvent.click(screen.getByRole("button", { name: /想起来了/ }));
    expect(onSelectNote).toHaveBeenCalledWith(baseNote);
  });

  it("renders the topic workbench with dock controls for the selected note", async () => {
    const onTopicQueryChange = vi.fn();
    const onSelectTopic = vi.fn();
    const onManage = vi.fn();
    const onSetTopic = vi.fn();
    const onRemoveTag = vi.fn();
    renderLayout({
      activeView: "topics",
      listTitle: "未归类",
      listSubtitle: "主题工作台 · 4 张日常纸条",
      notes: [baseNote],
      selectedNote: baseNote,
      topics: [
        { id: "topic-product", name: "产品", createdAt: "2026-07-08T00:00:00Z", updatedAt: "2026-07-08T00:00:00Z", noteCount: 5 },
        { id: "topic-creation", name: "小视频创作", createdAt: "2026-07-08T00:00:00Z", updatedAt: "2026-07-08T00:00:00Z", noteCount: 1 },
      ],
      tags: [{ id: "tag-video", name: "视频", createdAt: "2026-07-08T00:00:00Z", updatedAt: "2026-07-08T00:00:00Z", noteCount: 3 }],
      organizationPage: {
        kind: "topics",
        query: "",
        selectedId: null,
        virtualLabel: "未归类",
        virtualCount: 4,
        items: [
          { id: "topic-product", name: "产品", createdAt: "2026-07-08T00:00:00Z", updatedAt: "2026-07-08T00:00:00Z", noteCount: 5 },
          { id: "topic-creation", name: "小视频创作", createdAt: "2026-07-08T00:00:00Z", updatedAt: "2026-07-08T00:00:00Z", noteCount: 1 },
        ],
        notes: [baseNote],
        selectedNote: baseNote,
        tags: [{ id: "tag-video", name: "视频", createdAt: "2026-07-08T00:00:00Z", updatedAt: "2026-07-08T00:00:00Z", noteCount: 3 }],
        topics: [
          { id: "topic-product", name: "产品", createdAt: "2026-07-08T00:00:00Z", updatedAt: "2026-07-08T00:00:00Z", noteCount: 5 },
          { id: "topic-creation", name: "小视频创作", createdAt: "2026-07-08T00:00:00Z", updatedAt: "2026-07-08T00:00:00Z", noteCount: 1 },
        ],
        onQueryChange: onTopicQueryChange,
        onCreateItem: vi.fn(),
        onSelectItem: onSelectTopic,
        onManage,
        onSelectNote: vi.fn(),
        onAddTag: vi.fn(),
        onRemoveTag,
        onCreateAndAddTag: vi.fn(),
        onSetTopic,
        onCreateAndSetTopic: vi.fn(),
      },
      onSetTopic,
      onRemoveTag,
    });

    expect(screen.getByRole("heading", { name: "主题" })).toBeInTheDocument();
    expect(screen.getByText("按主题归置纸条")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "未归类 · 4 张纸条" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "整理这张纸条" })).toBeInTheDocument();
    expect(screen.queryByText("完整原文和本地状态")).not.toBeInTheDocument();
    expect(screen.queryByText("创建时间")).not.toBeInTheDocument();

    await userEvent.type(screen.getByPlaceholderText("搜索或输入主题名"), "产");
    expect(onTopicQueryChange).toHaveBeenCalledWith("产");

    await userEvent.click(screen.getByRole("button", { name: "未归类 4" }));
    expect(onSelectTopic).toHaveBeenCalledWith(null);

    await userEvent.click(screen.getByRole("button", { name: "产品 5" }));
    expect(onSelectTopic).toHaveBeenCalledWith("topic-product");

    await userEvent.click(screen.getByRole("button", { name: "管理主题" }));
    expect(onManage).toHaveBeenCalledOnce();

    await userEvent.click(screen.getByRole("button", { name: "选择主题" }));
    await userEvent.click(within(screen.getByRole("dialog", { name: "选择主题" })).getByRole("button", { name: "产品" }));
    expect(onSetTopic).toHaveBeenCalledWith(baseNote, "topic-product");

    await userEvent.click(screen.getByRole("button", { name: "移除标签 视频" }));
    expect(onRemoveTag).toHaveBeenCalledWith(baseNote, "tag-video");
  });
});
