import { render, screen } from "@testing-library/react";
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
    onAddTag: vi.fn(),
    onRemoveTag: vi.fn(),
    onCreateAndAddTag: vi.fn(),
    onSetTopic: vi.fn(),
    onCreateAndSetTopic: vi.fn(),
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
    expect(screen.queryByRole("heading", { name: "纸条详情" })).not.toBeInTheDocument();
    expect(screen.queryByText("创建时间")).not.toBeInTheDocument();
    expect(screen.queryByText("编辑原文")).not.toBeInTheDocument();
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

  it("edits topic and tags from the cat dock", async () => {
    const onSetTopic = vi.fn();
    const onAddTag = vi.fn();
    const onRemoveTag = vi.fn();
    renderPage({ onSetTopic, onAddTag, onRemoveTag });

    await userEvent.selectOptions(screen.getByLabelText("选择主题"), "topic-video");
    await userEvent.selectOptions(screen.getByLabelText("添加标签"), "tag-script");
    await userEvent.click(screen.getByRole("button", { name: "移除标签 视频" }));

    expect(onSetTopic).toHaveBeenCalledWith(note, "topic-video");
    expect(onAddTag).toHaveBeenCalledWith(note, "tag-script");
    expect(onRemoveTag).toHaveBeenCalledWith(note, "tag-video");
  });
});
