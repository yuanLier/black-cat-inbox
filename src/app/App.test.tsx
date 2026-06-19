import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

const api = vi.hoisted(() => ({
  created: false,
  createNote: vi.fn(),
  deleteNote: vi.fn(),
  listNotes: vi.fn(),
  restoreNote: vi.fn(),
  searchNotes: vi.fn(),
  toggleFavorite: vi.fn(),
}));

const newNote = vi.hoisted(() => ({
  id: "new-note",
  createdAt: "2026-06-19T10:00:00Z",
  updatedAt: "2026-06-19T10:00:00Z",
  rawText: "新灵感",
  source: "quick_capture" as const,
  isFavorite: false,
  isDeleted: false,
  digestStatus: "undigested" as const,
}));

vi.mock("../modules/notes/noteApi", () => ({
  createNote: api.createNote,
  deleteNote: api.deleteNote,
  listNotes: api.listNotes,
  restoreNote: api.restoreNote,
  toggleFavorite: api.toggleFavorite,
}));
vi.mock("../modules/search/searchApi", () => ({ searchNotes: api.searchNotes }));
vi.mock("../modules/app/windowApi", () => ({
  exitApp: vi.fn(),
  hidePetWindow: vi.fn(),
  setPetWindowExpanded: vi.fn(),
  showMainWindow: vi.fn(),
}));

vi.mock("../components/notes/NotesLayout", () => ({
  NotesLayout: (props: {
    notes: Array<{ rawText: string }>;
    counts: Record<string, number>;
    onOpenCapture: () => void;
    onToggleFavorite: (note: typeof newNote) => void;
    onDelete: (note: typeof newNote) => void;
    onRestore: (note: typeof newNote) => void;
  }) => (
    <div>
      <button onClick={props.onOpenCapture}>打开喂猫猫</button>
      <button onClick={() => props.onToggleFavorite(newNote)}>收藏纸条</button>
      <button onClick={() => props.onDelete(newNote)}>移入回收站</button>
      <button onClick={() => props.onRestore({ ...newNote, isDeleted: true })}>恢复纸条</button>
      <span>all:{props.counts.all}</span>
      <span>{props.notes.map((note) => note.rawText).join(",")}</span>
    </div>
  ),
}));
vi.mock("../components/capture/CaptureOverlay", () => ({
  CaptureOverlay: (props: { open: boolean; onSubmit: (rawText: string) => Promise<void> }) => (
    props.open ? <button onClick={() => void props.onSubmit("新灵感")}>确认收下</button> : null
  ),
}));
vi.mock("../components/search/SearchOverlay", () => ({ SearchOverlay: () => null }));
vi.mock("../components/ui/Toast", () => ({ Toast: ({ message }: { message: string | null }) => <div>{message}</div> }));

import App from "./App";

describe("MainInboxApp", () => {
  beforeEach(() => {
    window.history.replaceState({}, "", "/");
    api.created = false;
    api.createNote.mockReset();
    api.deleteNote.mockReset();
    api.listNotes.mockReset();
    api.restoreNote.mockReset();
    api.searchNotes.mockReset();
    api.toggleFavorite.mockReset();
    api.listNotes.mockImplementation(async () => api.created ? [newNote] : []);
    api.searchNotes.mockResolvedValue([]);
  });

  it("喂猫猫成功后刷新纸条和数量", async () => {
    api.createNote.mockImplementation(async () => {
      api.created = true;
      return newNote;
    });
    render(<App />);

    await userEvent.click(screen.getByRole("button", { name: "打开喂猫猫" }));
    await userEvent.click(screen.getByRole("button", { name: "确认收下" }));

    expect(api.createNote).toHaveBeenCalledWith({ rawText: "新灵感", source: "quick_capture" });
    await waitFor(() => expect(screen.getByText("新灵感")).toBeInTheDocument());
    expect(screen.getByText("all:1")).toBeInTheDocument();
    expect(screen.getByText("收到了")).toBeInTheDocument();
  });

  it("喂猫猫失败时显示可重试反馈", async () => {
    api.createNote.mockRejectedValue(new Error("database unavailable"));
    render(<App />);

    await userEvent.click(screen.getByRole("button", { name: "打开喂猫猫" }));
    await userEvent.click(screen.getByRole("button", { name: "确认收下" }));

    expect(await screen.findByText("保存失败了，再试一次吧。")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "确认收下" })).toBeInTheDocument();
  });

  it("收藏、移入回收站和恢复后刷新纸条箱", async () => {
    api.toggleFavorite.mockResolvedValue({ ...newNote, isFavorite: true });
    api.deleteNote.mockResolvedValue(undefined);
    api.restoreNote.mockResolvedValue(undefined);
    render(<App />);

    await userEvent.click(screen.getByRole("button", { name: "收藏纸条" }));
    await waitFor(() => expect(api.toggleFavorite).toHaveBeenCalledWith("new-note"));

    await userEvent.click(screen.getByRole("button", { name: "移入回收站" }));
    await waitFor(() => expect(api.deleteNote).toHaveBeenCalledWith("new-note"));
    expect(screen.getByText("纸条已放入回收站")).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "恢复纸条" }));
    await waitFor(() => expect(api.restoreNote).toHaveBeenCalledWith("new-note"));
    expect(screen.getByText("纸条已恢复")).toBeInTheDocument();
    expect(api.listNotes).toHaveBeenCalled();
  });
});
