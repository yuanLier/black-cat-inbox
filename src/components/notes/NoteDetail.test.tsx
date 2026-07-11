import { describe, it, expect, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ComponentProps } from "react";
import { NoteDetail } from "./NoteDetail";
import type { Note } from "../../modules/notes/noteTypes";
import type { TagWithCount, TopicWithCount } from "../../modules/organization/organizationApi";

const tags: TagWithCount[] = [
  { id: "tag-1", name: "视频", createdAt: "2026-06-19T10:00:00+08:00", updatedAt: "2026-06-19T10:00:00+08:00", noteCount: 1 },
  { id: "tag-2", name: "剪辑", createdAt: "2026-06-19T10:00:00+08:00", updatedAt: "2026-06-19T10:00:00+08:00", noteCount: 0 },
];

const topics: TopicWithCount[] = [
  { id: "topic-1", name: "项目", createdAt: "2026-06-19T10:00:00+08:00", updatedAt: "2026-06-19T10:00:00+08:00", noteCount: 1 },
  { id: "topic-2", name: "灵感", createdAt: "2026-06-19T10:00:00+08:00", updatedAt: "2026-06-19T10:00:00+08:00", noteCount: 0 },
];

const normalNote: Note = {
  id: "note-1",
  createdAt: "2026-06-19T10:00:00+08:00",
  updatedAt: "2026-06-19T10:30:00+08:00",
  rawText: "今天去了一家很棒的咖啡馆，手冲咖啡非常好喝。",
  source: "quick_capture",
  isFavorite: false,
  isDeleted: false,
  digestStatus: "undigested",
  tags: [tags[0]],
  topic: topics[0],
};

const favoriteNote: Note = { ...normalNote, isFavorite: true };
const deletedNote: Note = {
  ...normalNote,
  id: "note-3",
  rawText: "已删除的纸条内容",
  isDeleted: true,
};

function renderDetail(note: Note | null, overrides: Partial<ComponentProps<typeof NoteDetail>> = {}) {
  const props: ComponentProps<typeof NoteDetail> = {
    note,
    tags,
    topics,
    onToggleFavorite: vi.fn(),
    onCopy: vi.fn(),
    onDelete: vi.fn(),
    onRestore: vi.fn(),
    onPurge: vi.fn(),
    onUpdateText: vi.fn(),
    onAddTag: vi.fn().mockResolvedValue(true),
    onRemoveTag: vi.fn().mockResolvedValue(true),
    onCreateAndAddTag: vi.fn().mockResolvedValue(true),
    onSetTopic: vi.fn().mockResolvedValue(true),
    onCreateAndSetTopic: vi.fn().mockResolvedValue(true),
    ...overrides,
  };
  return { ...render(<NoteDetail {...props} />), props };
}

describe("NoteDetail", () => {
  it("shows placeholder text when no note is selected", () => {
    renderDetail(null);

    expect(screen.getByText("还没有选中纸条。")).toBeDefined();
    expect(screen.getByText("从左侧列表点开一张，猫猫会把原文完整翻出来。")).toBeDefined();
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("displays raw text, metadata, organization, and normal actions", () => {
    renderDetail(normalNote);

    expect(screen.getByText(normalNote.rawText)).toBeDefined();
    expect(screen.getByText("正常保存")).toBeDefined();
    expect(screen.getByText("快速喂猫猫")).toBeDefined();
    expect(screen.getByText("视频")).toBeDefined();
    expect(screen.getAllByText("项目").length).toBeGreaterThan(0);
    expect(screen.getByText("完整原文与状态")).toBeDefined();
    expect(screen.getByRole("button", { name: "编辑" })).toBeDefined();
    expect(screen.getByRole("button", { name: "收藏" })).toBeDefined();
    expect(screen.getByRole("button", { name: "复制" })).toBeDefined();
    expect(screen.getByRole("button", { name: "删除" })).toBeDefined();

    const meta = screen.getByText("创建时间").closest(".meta-grid")!;
    const organization = screen.getByLabelText("整理信息");
    expect(Boolean(meta.compareDocumentPosition(organization) & Node.DOCUMENT_POSITION_FOLLOWING)).toBe(true);
  });

  it("edits raw text", async () => {
    const onUpdateText = vi.fn();
    renderDetail(normalNote, { onUpdateText });
    const paper = screen.getByText(normalNote.rawText).closest(".paper")!;
    const meta = screen.getByText("创建时间").closest(".meta-grid")!;
    vi.spyOn(paper, "getBoundingClientRect").mockReturnValue({
      bottom: 320,
      height: 280,
      left: 0,
      right: 640,
      top: 40,
      width: 640,
      x: 0,
      y: 40,
      toJSON: () => ({}),
    });
    vi.spyOn(meta, "getBoundingClientRect").mockReturnValue({
      bottom: 520,
      height: 180,
      left: 0,
      right: 640,
      top: 340,
      width: 640,
      x: 0,
      y: 340,
      toJSON: () => ({}),
    });

    await userEvent.click(screen.getByRole("button", { name: "编辑" }));
    const editor = screen.getByLabelText("编辑纸条原文");
    expect(editor.closest(".paper")).toHaveAttribute("data-editing", "true");
    expect(paper).toHaveStyle({ height: "480px" });
    expect(screen.queryByText("创建时间")).not.toBeInTheDocument();
    await userEvent.clear(editor);
    await userEvent.type(editor, "新的原文");
    await userEvent.click(screen.getByRole("button", { name: "保存原文" }));

    expect(onUpdateText).toHaveBeenCalledWith(normalNote, "新的原文");
    expect(screen.getByText("创建时间")).toBeInTheDocument();
  });

  it("uses the header edit button to exit editing without saving", async () => {
    const onUpdateText = vi.fn();
    renderDetail(normalNote, { onUpdateText });

    await userEvent.click(screen.getByRole("button", { name: "编辑" }));
    const editor = screen.getByLabelText("编辑纸条原文");
    await userEvent.clear(editor);
    await userEvent.type(editor, "尚未保存的草稿");
    await userEvent.click(screen.getByRole("button", { name: "编辑" }));

    expect(screen.queryByLabelText("编辑纸条原文")).not.toBeInTheDocument();
    expect(screen.getByText(normalNote.rawText)).toBeInTheDocument();
    expect(screen.getByText("创建时间")).toBeInTheDocument();
    expect(onUpdateText).not.toHaveBeenCalled();
  });

  it("adds and removes tags", async () => {
    const onAddTag = vi.fn().mockResolvedValue(true);
    const onRemoveTag = vi.fn();
    renderDetail(normalNote, { onAddTag, onRemoveTag });

    await userEvent.click(screen.getByRole("button", { name: "+ 添加标签" }));
    await userEvent.click(within(screen.getByRole("dialog", { name: "添加标签" })).getByRole("button", { name: "剪辑 0 张" }));
    await userEvent.click(screen.getByRole("button", { name: "移除标签 视频" }));

    expect(onAddTag).toHaveBeenCalledWith(normalNote, "tag-2");
    expect(onRemoveTag).toHaveBeenCalledWith(normalNote, "tag-1");
  });

  it("creates a new tag and topic from the detail panel", async () => {
    const onCreateAndAddTag = vi.fn().mockResolvedValue(true);
    const onCreateAndSetTopic = vi.fn().mockResolvedValue(true);
    renderDetail(normalNote, { onCreateAndAddTag, onCreateAndSetTopic });

    await userEvent.click(screen.getByRole("button", { name: "+ 添加标签" }));
    const tagDialog = screen.getByRole("dialog", { name: "添加标签" });
    await userEvent.type(within(tagDialog).getByLabelText("搜索或输入标签名"), "待看");
    await userEvent.click(within(tagDialog).getByRole("button", { name: "+ 创建标签「待看」" }));

    await userEvent.click(screen.getByRole("button", { name: "选择主题" }));
    const topicDialog = screen.getByRole("dialog", { name: "选择主题" });
    await userEvent.type(within(topicDialog).getByLabelText("搜索或输入主题名"), "作品");
    await userEvent.click(within(topicDialog).getByRole("button", { name: "+ 创建主题「作品」" }));

    expect(onCreateAndAddTag).toHaveBeenCalledWith(normalNote, "待看");
    expect(onCreateAndSetTopic).toHaveBeenCalledWith(normalNote, "作品");
  });

  it("sets and clears topic selection", async () => {
    const onSetTopic = vi.fn().mockResolvedValue(true);
    renderDetail(normalNote, { onSetTopic });

    await userEvent.click(screen.getByRole("button", { name: "选择主题" }));
    await userEvent.click(within(screen.getByRole("dialog", { name: "选择主题" })).getByRole("button", { name: "灵感" }));
    await userEvent.click(screen.getByRole("button", { name: "选择主题" }));
    await userEvent.click(within(screen.getByRole("dialog", { name: "选择主题" })).getByRole("button", { name: "未归类" }));

    expect(onSetTopic).toHaveBeenNthCalledWith(1, normalNote, "topic-2");
    expect(onSetTopic).toHaveBeenNthCalledWith(2, normalNote, null);
  });

  it("shows unfavorite button for favorite notes", () => {
    renderDetail(favoriteNote);

    expect(screen.getByText("已收藏")).toBeDefined();
    expect(screen.getByRole("button", { name: "取消收藏" })).toBeDefined();
    expect(screen.queryByRole("button", { name: "收藏" })).toBeNull();
  });

  it("uses trash actions and disables editing/organization for deleted notes", () => {
    renderDetail(deletedNote);

    expect(screen.getByText("回收站")).toBeDefined();
    expect(screen.getByRole("button", { name: "恢复" })).toBeDefined();
    expect(screen.getByRole("button", { name: "复制" })).toBeDefined();
    expect(screen.getByRole("button", { name: "清空回收站" })).toBeDefined();
    expect(screen.queryByRole("button", { name: "编辑" })).toBeNull();
    expect(screen.queryByRole("button", { name: "+ 添加标签" })).toBeNull();
    expect(screen.queryByRole("button", { name: "选择主题" })).toBeNull();
    expect(screen.queryByRole("button", { name: "移除标签 视频" })).toBeNull();
  });
});
