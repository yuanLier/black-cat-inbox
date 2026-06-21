import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NoteDetail } from "./NoteDetail";
import type { Note } from "../../modules/notes/noteTypes";

const normalNote: Note = {
  id: "note-1",
  createdAt: "2026-06-19T10:00:00+08:00",
  updatedAt: "2026-06-19T10:30:00+08:00",
  rawText: "今天去了一家很棒的咖啡馆，手冲咖啡非常好喝。",
  source: "quick_capture",
  isFavorite: false,
  isDeleted: false,
  digestStatus: "undigested",
};

const favoriteNote: Note = { ...normalNote, isFavorite: true };

const deletedNote: Note = {
  ...normalNote,
  id: "note-3",
  rawText: "已删除的纸条内容",
  isDeleted: true,
};

describe("NoteDetail", () => {
  describe("empty state — no note selected", () => {
    it("shows placeholder text", () => {
      render(
        <NoteDetail
          note={null}
          onToggleFavorite={vi.fn()}
          onCopy={vi.fn()}
          onDelete={vi.fn()}
          onRestore={vi.fn()}
          onPurge={vi.fn()}
        />,
      );

      expect(screen.getByText("还没有选中纸条。")).toBeDefined();
      expect(screen.getByText("从左侧列表点开一张，猫猫会把原文完整翻出来。")).toBeDefined();
    });

    it("does not render action buttons", () => {
      render(
        <NoteDetail
          note={null}
          onToggleFavorite={vi.fn()}
          onCopy={vi.fn()}
          onDelete={vi.fn()}
          onRestore={vi.fn()}
          onPurge={vi.fn()}
        />,
      );

      expect(screen.queryByRole("button")).toBeNull();
    });
  });

  describe("normal note", () => {
    it("displays raw text, metadata, and correct action buttons", () => {
      render(
        <NoteDetail
          note={normalNote}
          onToggleFavorite={vi.fn()}
          onCopy={vi.fn()}
          onDelete={vi.fn()}
          onRestore={vi.fn()}
          onPurge={vi.fn()}
        />,
      );

      expect(screen.getByText(normalNote.rawText)).toBeDefined();
      expect(screen.getByText("正常保存")).toBeDefined();
      expect(screen.getByText("快速喂猫猫")).toBeDefined();

      expect(screen.getByRole("button", { name: "收藏" })).toBeDefined();
      expect(screen.getByRole("button", { name: "复制" })).toBeDefined();
      expect(screen.getByRole("button", { name: "删除" })).toBeDefined();
      expect(screen.queryByRole("button", { name: "恢复" })).toBeNull();
    });

    it("fires onToggleFavorite with correct note", async () => {
      const onToggleFavorite = vi.fn();
      render(
        <NoteDetail
          note={normalNote}
          onToggleFavorite={onToggleFavorite}
          onCopy={vi.fn()}
          onDelete={vi.fn()}
          onRestore={vi.fn()}
          onPurge={vi.fn()}
        />,
      );

      await userEvent.click(screen.getByRole("button", { name: "收藏" }));
      expect(onToggleFavorite).toHaveBeenCalledWith(normalNote);
    });

    it("fires onCopy", async () => {
      const onCopy = vi.fn();
      render(
        <NoteDetail
          note={normalNote}
          onToggleFavorite={vi.fn()}
          onCopy={onCopy}
          onDelete={vi.fn()}
          onRestore={vi.fn()}
          onPurge={vi.fn()}
        />,
      );

      await userEvent.click(screen.getByRole("button", { name: "复制" }));
      expect(onCopy).toHaveBeenCalledWith(normalNote);
    });

    it("fires onDelete", async () => {
      const onDelete = vi.fn();
      render(
        <NoteDetail
          note={normalNote}
          onToggleFavorite={vi.fn()}
          onCopy={vi.fn()}
          onDelete={onDelete}
          onRestore={vi.fn()}
          onPurge={vi.fn()}
        />,
      );

      await userEvent.click(screen.getByRole("button", { name: "删除" }));
      expect(onDelete).toHaveBeenCalledWith(normalNote);
    });
  });

  describe("favorite note", () => {
    it("shows unfavorite button instead of favorite", () => {
      render(
        <NoteDetail
          note={favoriteNote}
          onToggleFavorite={vi.fn()}
          onCopy={vi.fn()}
          onDelete={vi.fn()}
          onRestore={vi.fn()}
          onPurge={vi.fn()}
        />,
      );

      expect(screen.getByText("已收藏")).toBeDefined();
      expect(screen.getByRole("button", { name: "取消收藏" })).toBeDefined();
      expect(screen.queryByRole("button", { name: "收藏" })).toBeNull();
    });

    it("fires onToggleFavorite when unfavoriting", async () => {
      const onToggleFavorite = vi.fn();
      render(
        <NoteDetail
          note={favoriteNote}
          onToggleFavorite={onToggleFavorite}
          onCopy={vi.fn()}
          onDelete={vi.fn()}
          onRestore={vi.fn()}
          onPurge={vi.fn()}
        />,
      );

      await userEvent.click(screen.getByRole("button", { name: "取消收藏" }));
      expect(onToggleFavorite).toHaveBeenCalledWith(favoriteNote);
    });
  });

  describe("deleted note", () => {
    it("shows trash status and restore/copy/purge actions instead of favorite/delete", () => {
      render(
        <NoteDetail
          note={deletedNote}
          onToggleFavorite={vi.fn()}
          onCopy={vi.fn()}
          onDelete={vi.fn()}
          onRestore={vi.fn()}
          onPurge={vi.fn()}
        />,
      );

      expect(screen.getByText("回收站")).toBeDefined();
      expect(screen.getByRole("button", { name: "恢复" })).toBeDefined();
      expect(screen.getByRole("button", { name: "复制" })).toBeDefined();
      expect(screen.getByRole("button", { name: "清空回收站" })).toBeDefined();
      expect(screen.queryByRole("button", { name: "收藏" })).toBeNull();
      expect(screen.queryByRole("button", { name: "删除" })).toBeNull();
    });

    it("still allows copying", async () => {
      const onCopy = vi.fn();
      render(
        <NoteDetail
          note={deletedNote}
          onToggleFavorite={vi.fn()}
          onCopy={onCopy}
          onDelete={vi.fn()}
          onRestore={vi.fn()}
          onPurge={vi.fn()}
        />,
      );

      await userEvent.click(screen.getByRole("button", { name: "复制" }));
      expect(onCopy).toHaveBeenCalledWith(deletedNote);
    });

    it("fires onRestore", async () => {
      const onRestore = vi.fn();
      render(
        <NoteDetail
          note={deletedNote}
          onToggleFavorite={vi.fn()}
          onCopy={vi.fn()}
          onDelete={vi.fn()}
          onRestore={onRestore}
          onPurge={vi.fn()}
        />,
      );

      await userEvent.click(screen.getByRole("button", { name: "恢复" }));
      expect(onRestore).toHaveBeenCalledWith(deletedNote);
    });

    it("fires onPurge for the whole trash", async () => {
      const onPurge = vi.fn();
      render(
        <NoteDetail
          note={deletedNote}
          onToggleFavorite={vi.fn()}
          onCopy={vi.fn()}
          onDelete={vi.fn()}
          onRestore={vi.fn()}
          onPurge={onPurge}
        />,
      );

      await userEvent.click(screen.getByRole("button", { name: "清空回收站" }));
      expect(onPurge).toHaveBeenCalledWith();
    });
  });
});
