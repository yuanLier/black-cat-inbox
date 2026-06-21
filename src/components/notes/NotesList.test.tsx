import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NotesList } from "./NotesList";
import type { Note } from "../../modules/notes/noteTypes";

const mkNote = (overrides: Partial<Note> = {}): Note => ({
  id: "test-1",
  createdAt: "2026-06-19T10:00:00+08:00",
  updatedAt: "2026-06-19T10:00:00+08:00",
  rawText: "测试纸条内容",
  source: "quick_capture",
  isFavorite: false,
  isDeleted: false,
  digestStatus: "undigested",
  ...overrides,
});

describe("NotesList", () => {
  it("renders list title and subtitle", () => {
    render(
      <NotesList
        title="全部纸条"
        subtitle="按创建时间倒序排列"
        notes={[]}
        selectedId={null}
        searchResults={null}
        filter="all"
        onSelect={vi.fn()}
      />,
    );
    expect(screen.getByText("全部纸条")).toBeDefined();
    expect(screen.getByText("按创建时间倒序排列")).toBeDefined();
  });

  it("renders notes", () => {
    const notes = [mkNote({ id: "1", rawText: "第一张纸条" }), mkNote({ id: "2", rawText: "第二张纸条" })];
    render(
      <NotesList
        title="全部纸条"
        subtitle=""
        notes={notes}
        selectedId={null}
        searchResults={null}
        filter="all"
        onSelect={vi.fn()}
      />,
    );
    expect(screen.getByText("第一张纸条")).toBeDefined();
    expect(screen.getByText("第二张纸条")).toBeDefined();
  });

  it("uses heart marker for favorite note cards", () => {
    render(
      <NotesList
        title="收藏"
        subtitle=""
        notes={[mkNote({ isFavorite: true })]}
        selectedId={null}
        searchResults={null}
        filter="favorite"
        onSelect={vi.fn()}
      />,
    );

    expect(screen.getByLabelText("已收藏")).toHaveTextContent("♥");
  });

  it("shows empty state when no notes", () => {
    render(
      <NotesList
        title="收藏"
        subtitle=""
        notes={[]}
        selectedId={null}
        searchResults={null}
        filter="favorite"
        onSelect={vi.fn()}
      />,
    );
    expect(screen.getByText("还没有收藏纸条。")).toBeDefined();
  });

  it("shows trash-specific empty state", () => {
    render(
      <NotesList
        title="回收站"
        subtitle=""
        notes={[]}
        selectedId={null}
        searchResults={null}
        filter="trash"
        onSelect={vi.fn()}
      />,
    );

    expect(screen.getByText("喵～回收站里空空的。")).toBeDefined();
    expect(screen.getByText("被清空的地方现在干干净净。")).toBeDefined();
  });

  it("keeps search empty copy when searching in trash", () => {
    render(
      <NotesList
        title="搜索结果"
        subtitle=""
        notes={[]}
        selectedId={null}
        searchResults={[]}
        filter="trash"
        onSelect={vi.fn()}
      />,
    );

    expect(screen.getByText("没找到特别像的纸条。")).toBeDefined();
  });

  it("calls onSelect when a note is clicked", async () => {
    const onSelect = vi.fn();
    const note = mkNote({ id: "1", rawText: "点击我" });
    render(
      <NotesList
        title="全部纸条"
        subtitle=""
        notes={[note]}
        selectedId={null}
        searchResults={null}
        filter="all"
        onSelect={onSelect}
      />,
    );

    await userEvent.click(screen.getByText("点击我"));
    expect(onSelect).toHaveBeenCalledWith(note);
  });
});
