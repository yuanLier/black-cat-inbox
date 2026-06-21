import { beforeEach, describe, expect, it, vi } from "vitest";

const tauriInvoke = vi.hoisted(() => vi.fn());

vi.mock("@tauri-apps/api/core", () => ({ invoke: tauriInvoke }));

import { exitApp, hidePetAction, markPetActionReady, showMainWindow, showPetAction } from "../app/windowApi";
import { createNote, deleteNote, listNotes, purgeTrash, restoreNote, toggleFavorite } from "../notes/noteApi";
import { searchNotes } from "../search/searchApi";

describe("Tauri API contracts", () => {
  beforeEach(() => {
    tauriInvoke.mockReset();
    tauriInvoke.mockResolvedValue(undefined);
  });

  it("forwards note commands with the backend input envelope", async () => {
    const createInput = { rawText: "新灵感", source: "quick_capture" as const };
    await createNote(createInput);
    await listNotes({ filter: "favorite", limit: 20, offset: 5 });
    await toggleFavorite("note-1");
    await deleteNote("note-1");
    await restoreNote("note-1");
    await purgeTrash();

    expect(tauriInvoke).toHaveBeenNthCalledWith(1, "create_note", { input: createInput });
    expect(tauriInvoke).toHaveBeenNthCalledWith(2, "list_notes", {
      input: { filter: "favorite", limit: 20, offset: 5 },
    });
    expect(tauriInvoke).toHaveBeenNthCalledWith(3, "toggle_favorite", { input: { id: "note-1" } });
    expect(tauriInvoke).toHaveBeenNthCalledWith(4, "delete_note", { input: { id: "note-1" } });
    expect(tauriInvoke).toHaveBeenNthCalledWith(5, "restore_note", { input: { id: "note-1" } });
    expect(tauriInvoke).toHaveBeenNthCalledWith(6, "purge_trash", undefined);
  });

  it("forwards search and window commands", async () => {
    await searchNotes({ query: "咖啡", limit: 8, includeDeleted: true, scope: "favorite" });
    await showMainWindow();
    await showPetAction("capture");
    await markPetActionReady("capture");
    await hidePetAction();
    await exitApp();

    expect(tauriInvoke).toHaveBeenNthCalledWith(1, "search_notes", {
      input: { query: "咖啡", limit: 8, includeDeleted: true, scope: "favorite" },
    });
    expect(tauriInvoke).toHaveBeenNthCalledWith(2, "show_main_window", undefined);
    expect(tauriInvoke).toHaveBeenNthCalledWith(3, "show_pet_action", { mode: "capture" });
    expect(tauriInvoke).toHaveBeenNthCalledWith(4, "mark_pet_action_ready", { mode: "capture" });
    expect(tauriInvoke).toHaveBeenNthCalledWith(5, "hide_pet_action", undefined);
    expect(tauriInvoke).toHaveBeenNthCalledWith(6, "exit_app", undefined);
  });

  it("propagates Tauri failures without falling back to browser storage", async () => {
    const failure = new Error("Tauri runtime is unavailable");
    const storageSpy = vi.spyOn(Storage.prototype, "setItem");
    tauriInvoke.mockRejectedValueOnce(failure);

    await expect(createNote({ rawText: "不应落到浏览器" })).rejects.toBe(failure);
    expect(storageSpy).not.toHaveBeenCalled();

    storageSpy.mockRestore();
  });
});
