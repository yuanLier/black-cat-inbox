import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NotesLayout } from "./NotesLayout";
import type { NoteFilter } from "../../modules/notes/noteTypes";

const counts: Record<NoteFilter, number> = {
  all: 0,
  today: 0,
  week: 0,
  favorite: 0,
  trash: 0,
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
      organizationWorkbench={null}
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

  it("renders and filters the tag workbench panel", async () => {
    const onTagQueryChange = vi.fn();
    const onSelectTag = vi.fn();
    const onManage = vi.fn();
    renderLayout({
      activeView: "tags",
      listTitle: "未打标",
      listSubtitle: "标签工作台 · 2 张日常纸条",
      tags: [
        { id: "tag-video", name: "视频", createdAt: "2026-07-08T00:00:00Z", updatedAt: "2026-07-08T00:00:00Z", noteCount: 3 },
        { id: "tag-book", name: "读书", createdAt: "2026-07-08T00:00:00Z", updatedAt: "2026-07-08T00:00:00Z", noteCount: 1 },
      ],
      organizationWorkbench: {
        kind: "tags",
        query: "",
        selectedId: null,
        virtualLabel: "未打标",
        virtualCount: 2,
        searchPlaceholder: "搜索标签",
        items: [
          { id: "tag-video", name: "视频", createdAt: "2026-07-08T00:00:00Z", updatedAt: "2026-07-08T00:00:00Z", noteCount: 3 },
          { id: "tag-book", name: "读书", createdAt: "2026-07-08T00:00:00Z", updatedAt: "2026-07-08T00:00:00Z", noteCount: 1 },
        ],
        onQueryChange: onTagQueryChange,
        onSelectItem: onSelectTag,
        onManage,
      },
    });

    await userEvent.type(screen.getByPlaceholderText("搜索标签"), "视");
    expect(onTagQueryChange).toHaveBeenCalledWith("视");

    await userEvent.click(screen.getByRole("button", { name: "未打标 2" }));
    expect(onSelectTag).toHaveBeenCalledWith(null);

    await userEvent.click(screen.getByRole("button", { name: "视频 3" }));
    expect(onSelectTag).toHaveBeenCalledWith("tag-video");

    await userEvent.click(screen.getByRole("button", { name: "管理标签" }));
    expect(onManage).toHaveBeenCalledOnce();
  });

  it("renders and filters the topic workbench panel", async () => {
    const onTopicQueryChange = vi.fn();
    const onSelectTopic = vi.fn();
    const onManage = vi.fn();
    renderLayout({
      activeView: "topics",
      listTitle: "未归类",
      listSubtitle: "主题工作台 · 4 张日常纸条",
      topics: [
        { id: "topic-product", name: "产品", createdAt: "2026-07-08T00:00:00Z", updatedAt: "2026-07-08T00:00:00Z", noteCount: 5 },
      ],
      organizationWorkbench: {
        kind: "topics",
        query: "",
        selectedId: null,
        virtualLabel: "未归类",
        virtualCount: 4,
        searchPlaceholder: "搜索主题",
        items: [
          { id: "topic-product", name: "产品", createdAt: "2026-07-08T00:00:00Z", updatedAt: "2026-07-08T00:00:00Z", noteCount: 5 },
        ],
        onQueryChange: onTopicQueryChange,
        onSelectItem: onSelectTopic,
        onManage,
      },
    });

    await userEvent.type(screen.getByPlaceholderText("搜索主题"), "产");
    expect(onTopicQueryChange).toHaveBeenCalledWith("产");

    await userEvent.click(screen.getByRole("button", { name: "未归类 4" }));
    expect(onSelectTopic).toHaveBeenCalledWith(null);

    await userEvent.click(screen.getByRole("button", { name: "产品 5" }));
    expect(onSelectTopic).toHaveBeenCalledWith("topic-product");

    await userEvent.click(screen.getByRole("button", { name: "管理主题" }));
    expect(onManage).toHaveBeenCalledOnce();
  });
});
