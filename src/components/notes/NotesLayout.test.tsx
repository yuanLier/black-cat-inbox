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
      filter="all"
      query=""
      notes={[]}
      selectedNote={null}
      searchResults={null}
      counts={counts}
      listTitle="全部纸条"
      listSubtitle="按创建时间倒序排列"
      onFilterChange={vi.fn()}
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
});
