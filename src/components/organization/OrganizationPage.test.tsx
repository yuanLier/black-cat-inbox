import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { Note } from "../../modules/notes/noteTypes";
import { OrganizationPage, type OrganizationPageProps } from "./OrganizationPage";

const note: Note = {
  id: "note-1",
  createdAt: "2026-07-08T10:42:00Z",
  updatedAt: "2026-07-08T10:42:00Z",
  rawText: "可以录一个 30 秒小视频，展示黑猫从角落冒出气泡，然后打开纸条原文。",
  source: "quick_capture",
  isFavorite: false,
  isDeleted: false,
  digestStatus: "undigested",
  tags: [
    { id: "tag-video", name: "视频" },
    { id: "tag-vb", name: "VB小玩意" },
  ],
  topic: { id: "topic-video", name: "小视频创作" },
};

function renderPage(overrides: Partial<OrganizationPageProps> = {}) {
  const props: OrganizationPageProps = {
    kind: "tags",
    query: "",
    selectedId: "tag-video",
    virtualLabel: "未打标",
    virtualCount: 1,
    items: [
      { id: "tag-video", name: "视频", createdAt: "2026-07-08T00:00:00Z", updatedAt: "2026-07-08T00:00:00Z", noteCount: 6 },
      { id: "tag-ai", name: "AI", createdAt: "2026-07-08T00:00:00Z", updatedAt: "2026-07-08T00:00:00Z", noteCount: 4 },
    ],
    notes: [note],
    selectedNote: note,
    tags: [
      { id: "tag-video", name: "视频", createdAt: "2026-07-08T00:00:00Z", updatedAt: "2026-07-08T00:00:00Z", noteCount: 6 },
      { id: "tag-vb", name: "VB小玩意", createdAt: "2026-07-08T00:00:00Z", updatedAt: "2026-07-08T00:00:00Z", noteCount: 4 },
      { id: "tag-script", name: "脚本", createdAt: "2026-07-08T00:00:00Z", updatedAt: "2026-07-08T00:00:00Z", noteCount: 1 },
    ],
    topics: [{ id: "topic-video", name: "小视频创作", createdAt: "2026-07-08T00:00:00Z", updatedAt: "2026-07-08T00:00:00Z", noteCount: 3 }],
    onQueryChange: vi.fn(),
    onCreateItem: vi.fn(),
    onSelectItem: vi.fn(),
    onManage: vi.fn(),
    onSelectNote: vi.fn(),
    onAddTag: vi.fn().mockResolvedValue(true),
    onRemoveTag: vi.fn().mockResolvedValue(true),
    onCreateAndAddTag: vi.fn().mockResolvedValue(true),
    onSetTopic: vi.fn().mockResolvedValue(true),
    onCreateAndSetTopic: vi.fn().mockResolvedValue(true),
    ...overrides,
  };

  return { ...render(<OrganizationPage {...props} />), props };
}

describe("OrganizationPage", () => {
  it("renders tag index, cat dock, and related notes without NoteDetail chrome", () => {
    renderPage();

    expect(screen.getByRole("heading", { name: "标签" })).toBeInTheDocument();
    expect(screen.getByText("按标签查看纸条")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "视频 · 6 张纸条" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "整理这张纸条" })).toBeInTheDocument();
    expect(screen.getAllByText("小视频创作").length).toBeGreaterThan(0);
    expect(screen.getByText("小视频创作 · 视频 | VB小玩意")).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "纸条详情" })).not.toBeInTheDocument();
    expect(screen.queryByText("创建时间")).not.toBeInTheDocument();
    expect(screen.queryByText("编辑")).not.toBeInTheDocument();
  });

  it("shows the empty tag state and keeps the dock empty when no note is selected", () => {
    renderPage({
      selectedId: "tag-empty",
      items: [{ id: "tag-empty", name: "空标签", createdAt: "2026-07-08T00:00:00Z", updatedAt: "2026-07-08T00:00:00Z", noteCount: 0 }],
      notes: [],
      selectedNote: null,
    });

    expect(screen.getByRole("heading", { name: "空标签 · 0 张纸条" })).toBeInTheDocument();
    expect(screen.getByText("这个标签下还没有纸条。")).toBeInTheDocument();
    expect(screen.getByText("选择一张纸条后，可以在这里设置主题和标签。")).toBeInTheDocument();
  });

  it("updates only the selected workbench note when a related card is clicked", async () => {
    const onSelectNote = vi.fn();
    renderPage({ selectedNote: null, onSelectNote });

    await userEvent.click(screen.getByRole("button", { name: /可以录一个 30 秒小视频/ }));

    expect(onSelectNote).toHaveBeenCalledWith(note);
  });

  it("creates a new organization item from the search field with Enter", async () => {
    const onCreateItem = vi.fn();
    renderPage({ query: "ee", items: [], onCreateItem });

    await userEvent.type(screen.getByPlaceholderText("搜索或输入标签名"), "{enter}");

    expect(onCreateItem).toHaveBeenCalledWith("ee");
  });

  it("does not create a duplicate organization item from Enter", async () => {
    const onCreateItem = vi.fn();
    renderPage({ query: "视频", onCreateItem });

    await userEvent.type(screen.getByPlaceholderText("搜索或输入标签名"), "{enter}");

    expect(onCreateItem).not.toHaveBeenCalled();
  });

  it("uses compact topic and tag popovers from the cat dock", async () => {
    const onSetTopic = vi.fn().mockResolvedValue(true);
    const onAddTag = vi.fn().mockResolvedValue(true);
    const onRemoveTag = vi.fn();
    const onCreateAndSetTopic = vi.fn().mockResolvedValue(true);
    const onCreateAndAddTag = vi.fn().mockResolvedValue(true);
    renderPage({ onSetTopic, onAddTag, onRemoveTag, onCreateAndSetTopic, onCreateAndAddTag });

    expect(screen.queryByLabelText("新主题名")).not.toBeInTheDocument();
    expect(screen.queryByLabelText("新标签名")).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "选择主题" }));
    const topicDialog = screen.getByRole("dialog", { name: "选择主题" });
    expect(within(topicDialog).getByLabelText("搜索或输入主题名")).toBeInTheDocument();
    expect(within(topicDialog).getByRole("button", { name: "小视频创作 当前" })).toBeInTheDocument();

    await userEvent.type(within(topicDialog).getByLabelText("搜索或输入主题名"), "new idea");
    await userEvent.click(within(topicDialog).getByRole("button", { name: "+ 创建主题「new idea」" }));

    expect(onCreateAndSetTopic).toHaveBeenCalledWith(note, "new idea");

    await userEvent.click(screen.getByRole("button", { name: "选择主题" }));
    const reopenedTopicDialog = screen.getByRole("dialog", { name: "选择主题" });
    await userEvent.type(within(reopenedTopicDialog).getByLabelText("搜索或输入主题名"), "小");
    await userEvent.click(within(reopenedTopicDialog).getByRole("button", { name: "小视频创作 当前" }));

    expect(onSetTopic).toHaveBeenCalledWith(note, "topic-video");

    await userEvent.click(screen.getByRole("button", { name: "+ 添加标签" }));
    const tagDialog = screen.getByRole("dialog", { name: "添加标签" });
    expect(within(tagDialog).getByLabelText("搜索或输入标签名")).toBeInTheDocument();
    expect(within(tagDialog).getByRole("button", { name: "视频 已添加" })).toBeDisabled();
    await userEvent.click(within(tagDialog).getByRole("button", { name: "脚本 1 张" }));
    expect(onAddTag).toHaveBeenCalledWith(note, "tag-script");

    await userEvent.click(screen.getByRole("button", { name: "+ 添加标签" }));
    const createTagDialog = screen.getByRole("dialog", { name: "添加标签" });
    await userEvent.type(within(createTagDialog).getByLabelText("搜索或输入标签名"), "A");
    await userEvent.click(within(createTagDialog).getByRole("button", { name: "+ 创建标签「A」" }));
    expect(onCreateAndAddTag).toHaveBeenCalledWith(note, "A");

    await userEvent.click(screen.getByRole("button", { name: "移除标签 视频" }));

    expect(onRemoveTag).toHaveBeenCalledWith(note, "tag-video");
  });

  it("closes dock popovers when the user clicks outside", async () => {
    renderPage();

    await userEvent.click(screen.getByRole("button", { name: "选择主题" }));
    expect(screen.getByRole("dialog", { name: "选择主题" })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("heading", { name: "标签" }));
    expect(screen.queryByRole("dialog", { name: "选择主题" })).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "+ 添加标签" }));
    expect(screen.getByRole("dialog", { name: "添加标签" })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("heading", { name: "视频 · 6 张纸条" }));
    expect(screen.queryByRole("dialog", { name: "添加标签" })).not.toBeInTheDocument();
  });

  it("adds only the selected existing tag from the dock tag search", async () => {
    const onAddTag = vi.fn().mockResolvedValue(true);
    const onCreateAndAddTag = vi.fn();
    renderPage({
      onAddTag,
      onCreateAndAddTag,
      tags: [
        { id: "tag-video", name: "视频", createdAt: "2026-07-08T00:00:00Z", updatedAt: "2026-07-08T00:00:00Z", noteCount: 6 },
        { id: "tag-test", name: "test", createdAt: "2026-07-08T00:00:00Z", updatedAt: "2026-07-08T00:00:00Z", noteCount: 1 },
      ],
    });

    await userEvent.click(screen.getByRole("button", { name: "+ 添加标签" }));
    const tagDialog = screen.getByRole("dialog", { name: "添加标签" });
    await userEvent.type(within(tagDialog).getByLabelText("搜索或输入标签名"), "test");
    await userEvent.click(within(tagDialog).getByRole("button", { name: "test 1 张" }));

    expect(onAddTag).toHaveBeenCalledOnce();
    expect(onAddTag).toHaveBeenCalledWith(note, "tag-test");
    expect(onCreateAndAddTag).not.toHaveBeenCalled();
  });

  it("keeps a picker open when the mutation fails and closes it after success", async () => {
    const onAddTag = vi.fn()
      .mockResolvedValueOnce(false)
      .mockResolvedValueOnce(true);
    renderPage({ onAddTag });

    await userEvent.click(screen.getByRole("button", { name: "+ 添加标签" }));
    await userEvent.click(within(screen.getByRole("dialog", { name: "添加标签" })).getByRole("button", { name: "脚本 1 张" }));
    expect(screen.getByRole("dialog", { name: "添加标签" })).toBeInTheDocument();

    await userEvent.click(within(screen.getByRole("dialog", { name: "添加标签" })).getByRole("button", { name: "脚本 1 张" }));
    expect(screen.queryByRole("dialog", { name: "添加标签" })).not.toBeInTheDocument();
    expect(onAddTag).toHaveBeenCalledTimes(2);
  });

  it("does not synthesize selected tag context into stale note data", () => {
    const staleTagNote: Note = { ...note, tags: [], topic: null };
    renderPage({
      selectedId: "tag-tolstoy",
      items: [{ id: "tag-tolstoy", name: "托尔斯泰", createdAt: "2026-07-08T00:00:00Z", updatedAt: "2026-07-08T00:00:00Z", noteCount: 1 }],
      notes: [staleTagNote],
      selectedNote: staleTagNote,
      tags: [{ id: "tag-tolstoy", name: "托尔斯泰", createdAt: "2026-07-08T00:00:00Z", updatedAt: "2026-07-08T00:00:00Z", noteCount: 1 }],
    });

    const dock = within(screen.getByLabelText("猫猫整理 Dock"));
    expect(screen.getByRole("heading", { name: "托尔斯泰 · 1 张纸条" })).toBeInTheDocument();
    expect(screen.getByText("未归类 · 未打标")).toBeInTheDocument();
    expect(dock.getByText("未打标")).toBeInTheDocument();
    expect(dock.queryByText("托尔斯泰")).not.toBeInTheDocument();
  });

  it("does not synthesize selected topic context into stale note data", () => {
    const staleTopicNote: Note = { ...note, topic: null, tags: [] };
    renderPage({
      kind: "topics",
      selectedId: "topic-test",
      virtualLabel: "未归类",
      virtualCount: 0,
      items: [{ id: "topic-test", name: "Test", createdAt: "2026-07-08T00:00:00Z", updatedAt: "2026-07-08T00:00:00Z", noteCount: 3 }],
      notes: [staleTopicNote],
      selectedNote: staleTopicNote,
      topics: [{ id: "topic-test", name: "Test", createdAt: "2026-07-08T00:00:00Z", updatedAt: "2026-07-08T00:00:00Z", noteCount: 3 }],
    });

    const dock = within(screen.getByLabelText("猫猫整理 Dock"));
    expect(screen.getByRole("heading", { name: "Test · 3 张纸条" })).toBeInTheDocument();
    expect(screen.getByText("未归类 · 未打标")).toBeInTheDocument();
    expect(dock.getByRole("button", { name: "选择主题" })).toHaveTextContent("未归类");
    expect(dock.queryByText("Test")).not.toBeInTheDocument();
  });

  it("truncates long related note organization summaries and keeps the full value on hover", () => {
    const longNote: Note = {
      ...note,
      topic: { id: "topic-long", name: "一个非常非常非常长的主题名称用于验证右下角摘要截断" },
      tags: [
        { id: "tag-1", name: "第一枚很长的标签" },
        { id: "tag-2", name: "第二枚很长的标签" },
        { id: "tag-3", name: "第三枚很长的标签" },
        { id: "tag-4", name: "第四枚很长的标签" },
        { id: "tag-5", name: "第五枚很长的标签" },
        { id: "tag-6", name: "第六枚很长的标签" },
      ],
    };
    const fullSummary = "一个非常非常非常长的主题名称用于验证右下角摘要截断 · 第一枚很长的标签 | 第二枚很长的标签 | 第三枚很长的标签 | 第四枚很长的标签 | 第五枚很长的标签 | 第六枚很长的标签";

    renderPage({
      selectedId: "tag-1",
      items: [{ id: "tag-1", name: "第一枚很长的标签", createdAt: "2026-07-08T00:00:00Z", updatedAt: "2026-07-08T00:00:00Z", noteCount: 1 }],
      notes: [longNote],
      selectedNote: longNote,
      tags: [
        { id: "tag-1", name: "第一枚很长的标签", createdAt: "2026-07-08T00:00:00Z", updatedAt: "2026-07-08T00:00:00Z", noteCount: 1 },
        { id: "tag-2", name: "第二枚很长的标签", createdAt: "2026-07-08T00:00:00Z", updatedAt: "2026-07-08T00:00:00Z", noteCount: 1 },
      ],
    });

    const summary = screen.getByTitle(fullSummary);
    expect(summary.textContent).toMatch(/\.\.\.$/);
    expect(Array.from(summary.textContent ?? "").length).toBeLessThanOrEqual(80);
  });

  it("replaces the add tag affordance with the six tag limit chip", () => {
    const fullNote: Note = {
      ...note,
      tags: Array.from({ length: 6 }, (_, index) => ({ id: `tag-${index}`, name: `标签${index + 1}` })),
    };

    renderPage({ selectedNote: fullNote });

    expect(screen.getByText("最多 6 个标签")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "+ 添加标签" })).not.toBeInTheDocument();
  });
});
