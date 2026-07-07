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
      tagWorkbench={null}
      onFilterChange={vi.fn()}
      onOpenTagWorkbench={vi.fn()}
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
    renderLayout({
      activeView: "tags",
      listTitle: "未打标",
      listSubtitle: "标签工作台 · 2 张日常纸条",
      tags: [
        { id: "tag-video", name: "视频", createdAt: "2026-07-08T00:00:00Z", updatedAt: "2026-07-08T00:00:00Z", noteCount: 3 },
        { id: "tag-book", name: "读书", createdAt: "2026-07-08T00:00:00Z", updatedAt: "2026-07-08T00:00:00Z", noteCount: 1 },
      ],
      tagWorkbench: {
        query: "",
        selectedTagId: null,
        untaggedCount: 2,
        tags: [
          { id: "tag-video", name: "视频", createdAt: "2026-07-08T00:00:00Z", updatedAt: "2026-07-08T00:00:00Z", noteCount: 3 },
          { id: "tag-book", name: "读书", createdAt: "2026-07-08T00:00:00Z", updatedAt: "2026-07-08T00:00:00Z", noteCount: 1 },
        ],
        onQueryChange: onTagQueryChange,
        onSelectTag,
      },
    });

    await userEvent.type(screen.getByPlaceholderText("搜索标签"), "视");
    expect(onTagQueryChange).toHaveBeenCalledWith("视");

    await userEvent.click(screen.getByRole("button", { name: "未打标 2" }));
    expect(onSelectTag).toHaveBeenCalledWith(null);

    await userEvent.click(screen.getByRole("button", { name: "视频 3" }));
    expect(onSelectTag).toHaveBeenCalledWith("tag-video");
  });
});
