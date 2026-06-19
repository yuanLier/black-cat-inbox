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

describe("NotesSidebar", () => {
  it("renders all five filter buttons with counts", () => {
    render(
      <NotesSidebar activeFilter="all" counts={counts} onChange={vi.fn()} />,
    );

    expect(screen.getByText("全部纸条")).toBeDefined();
    expect(screen.getByText("今天")).toBeDefined();
    expect(screen.getByText("本周")).toBeDefined();
    expect(screen.getByText("收藏")).toBeDefined();
    expect(screen.getByText("回收站")).toBeDefined();

    expect(screen.getByText("12")).toBeDefined();
    expect(screen.getByText("3")).toBeDefined();
    expect(screen.getByText("7")).toBeDefined();
    expect(screen.getByText("2")).toBeDefined();
    expect(screen.getByText("4")).toBeDefined();
  });

  it("marks the active filter", () => {
    render(
      <NotesSidebar activeFilter="favorite" counts={counts} onChange={vi.fn()} />,
    );

    const favBtn = screen.getByText("收藏").closest("button")!;
    expect(favBtn.getAttribute("data-active")).toBe("true");

    const allBtn = screen.getByText("全部纸条").closest("button")!;
    expect(allBtn.getAttribute("data-active")).toBe("false");
  });

  it("calls onChange with the correct filter key", async () => {
    const onChange = vi.fn();
    render(
      <NotesSidebar activeFilter="all" counts={counts} onChange={onChange} />,
    );

    await userEvent.click(screen.getByText("回收站"));
    expect(onChange).toHaveBeenCalledWith("trash");

    await userEvent.click(screen.getByText("今天"));
    expect(onChange).toHaveBeenCalledWith("today");

    expect(onChange).toHaveBeenCalledTimes(2);
  });

  it("renders future extension entries as disabled", () => {
    render(
      <NotesSidebar activeFilter="all" counts={counts} onChange={vi.fn()} />,
    );

    for (const label of ["待消化", "标签", "主题", "灵感回顾"]) {
      const btn = screen.getByText(label).closest("button")!;
      expect(btn).toBeDisabled();
    }
  });

  it("shows future note disclaimer", () => {
    render(
      <NotesSidebar activeFilter="all" counts={counts} onChange={vi.fn()} />,
    );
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
    render(
      <NotesSidebar activeFilter="all" counts={zero} onChange={vi.fn()} />,
    );

    expect(screen.getAllByText("0").length).toBe(5);
  });
});
