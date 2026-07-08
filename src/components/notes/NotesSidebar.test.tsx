import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NotesSidebar } from "./NotesSidebar";
import type { NoteFilter } from "../../modules/notes/noteTypes";

const counts: Record<NoteFilter, number> = {
  all: 12,
  today: 3,
  week: 7,
  favorite: 2,
  trash: 4,
};

function renderSidebar(overrides: Partial<Parameters<typeof NotesSidebar>[0]> = {}) {
  return render(
    <NotesSidebar
      activeView="all"
      counts={counts}
      tagCount={2}
      topicCount={3}
      onFilterChange={vi.fn()}
      onOpenTagWorkbench={vi.fn()}
      onOpenTopicWorkbench={vi.fn()}
      {...overrides}
    />,
  );
}

describe("NotesSidebar", () => {
  it("renders all five filter buttons with counts", () => {
    renderSidebar();

    expect(screen.getByText("全部纸条")).toBeDefined();
    expect(screen.getByText("今天")).toBeDefined();
    expect(screen.getByText("本周")).toBeDefined();
    expect(screen.getByText("收藏")).toBeDefined();
    expect(screen.getByText("回收站")).toBeDefined();
    expect(screen.getByText("标签")).toBeDefined();
    expect(screen.getByText("主题")).toBeDefined();

    expect(screen.getByText("12")).toBeDefined();
    expect(screen.getAllByText("3").length).toBe(2);
    expect(screen.getByText("7")).toBeDefined();
    expect(screen.getAllByText("2").length).toBe(2);
    expect(screen.getByText("4")).toBeDefined();

    const topicBtn = screen.getByText("主题").closest("button")!;
    const tagBtn = screen.getByText("标签").closest("button")!;
    expect(Boolean(topicBtn.compareDocumentPosition(tagBtn) & Node.DOCUMENT_POSITION_FOLLOWING)).toBe(true);
  });

  it("marks the active filter", () => {
    renderSidebar({ activeView: "favorite" });

    const favBtn = screen.getByText("收藏").closest("button")!;
    expect(favBtn.getAttribute("data-active")).toBe("true");

    const allBtn = screen.getByText("全部纸条").closest("button")!;
    expect(allBtn.getAttribute("data-active")).toBe("false");
  });

  it("calls onChange with the correct filter key", async () => {
    const onFilterChange = vi.fn();
    renderSidebar({ onFilterChange });

    await userEvent.click(screen.getByText("回收站"));
    expect(onFilterChange).toHaveBeenCalledWith("trash");

    await userEvent.click(screen.getByText("今天"));
    expect(onFilterChange).toHaveBeenCalledWith("today");

    expect(onFilterChange).toHaveBeenCalledTimes(2);
  });

  it("opens the tag workbench from the organization section", async () => {
    const onOpenTagWorkbench = vi.fn();
    renderSidebar({ onOpenTagWorkbench });

    await userEvent.click(screen.getByText("标签"));

    expect(onOpenTagWorkbench).toHaveBeenCalledOnce();
    expect(screen.getByText("标签").closest("button")).toHaveTextContent("2");
  });

  it("marks the tag workbench active", () => {
    renderSidebar({ activeView: "tags" });

    const tagBtn = screen.getByText("标签").closest("button")!;
    expect(tagBtn.getAttribute("data-active")).toBe("true");
  });

  it("opens and marks the topic workbench from the organization section", async () => {
    const onOpenTopicWorkbench = vi.fn();
    const { rerender } = renderSidebar({ onOpenTopicWorkbench });

    await userEvent.click(screen.getByText("主题"));
    expect(onOpenTopicWorkbench).toHaveBeenCalledOnce();
    expect(screen.getByText("主题").closest("button")).toHaveTextContent("3");

    rerender(
      <NotesSidebar
        activeView="topics"
        counts={counts}
        tagCount={2}
        topicCount={3}
        onFilterChange={vi.fn()}
        onOpenTagWorkbench={vi.fn()}
        onOpenTopicWorkbench={vi.fn()}
      />,
    );
    const topicBtn = screen.getByText("主题").closest("button")!;
    expect(topicBtn.getAttribute("data-active")).toBe("true");
  });

  it("renders future extension entries as disabled", () => {
    renderSidebar();

    for (const label of ["待消化", "灵感回顾"]) {
      const btn = screen.getByText(label).closest("button")!;
      expect(btn).toBeDisabled();
    }
  });

  it("shows future note disclaimer", () => {
    renderSidebar();
    expect(
      screen.getByText("灰色入口仅表示结构预留，当前不可用。"),
    ).toBeDefined();
  });

  it("remains functional with zero counts", () => {
    const zero: Record<NoteFilter, number> = {
      all: 0,
      today: 0,
      week: 0,
      favorite: 0,
      trash: 0,
    };
    renderSidebar({ counts: zero, tagCount: 0, topicCount: 0 });

    expect(screen.getAllByText("0").length).toBe(7);
  });
});
