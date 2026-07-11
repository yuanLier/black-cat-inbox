import { beforeEach, describe, expect, it, vi } from "vitest";

const tauriInvoke = vi.hoisted(() => vi.fn());

vi.mock("@tauri-apps/api/core", () => ({ invoke: tauriInvoke }));

import { exitApp, hidePetAction, markPetActionReady, showMainWindow, showPetAction } from "../app/windowApi";
import {
  createNote,
  deleteNote,
  listNotes,
  purgeTrash,
  restoreNote,
  toggleFavorite,
  updateNoteText,
} from "../notes/noteApi";
import {
  addTagToNote,
  clearNoteTopic,
  countUnclassifiedNotes,
  countUntaggedNotes,
  createTag,
  createAndAddTagToNote,
  createAndSetNoteTopic,
  createTopic,
  deleteTags,
  deleteTopics,
  listNotesByTag,
  listNotesByTopic,
  listTags,
  listTopics,
  listUnclassifiedNotes,
  listUntaggedNotes,
  removeTagFromNote,
  renameTag,
  renameTopic,
  setNoteTopic,
} from "../organization/organizationApi";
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
    await updateNoteText({ id: "note-1", rawText: "更新后的纸条" });
    await toggleFavorite("note-1");
    await deleteNote("note-1");
    await restoreNote("note-1");
    await purgeTrash();

    expect(tauriInvoke).toHaveBeenNthCalledWith(1, "create_note", { input: createInput });
    expect(tauriInvoke).toHaveBeenNthCalledWith(2, "list_notes", {
      input: { filter: "favorite", limit: 20, offset: 5 },
    });
    expect(tauriInvoke).toHaveBeenNthCalledWith(3, "update_note_text", {
      input: { id: "note-1", rawText: "更新后的纸条" },
    });
    expect(tauriInvoke).toHaveBeenNthCalledWith(4, "toggle_favorite", { input: { id: "note-1" } });
    expect(tauriInvoke).toHaveBeenNthCalledWith(5, "delete_note", { input: { id: "note-1" } });
    expect(tauriInvoke).toHaveBeenNthCalledWith(6, "restore_note", { input: { id: "note-1" } });
    expect(tauriInvoke).toHaveBeenNthCalledWith(7, "purge_trash", undefined);
  });

  it("forwards organization commands with stable envelopes", async () => {
    await listTags();
    await createTag("视频");
    await renameTag("tag-1", "剪辑");
    await deleteTags(["tag-1"]);
    await addTagToNote("note-1", "tag-2");
    await removeTagFromNote("note-1", "tag-2");
    await listNotesByTag("tag-2");
    await listUntaggedNotes();
    await countUntaggedNotes();
    await listTopics();
    await createTopic("项目");
    await renameTopic("topic-1", "产品");
    await deleteTopics(["topic-1"]);
    await setNoteTopic("note-1", "topic-2");
    await setNoteTopic("note-1", null);
    await clearNoteTopic("note-1");
    await listNotesByTopic("topic-2");
    await listUnclassifiedNotes();
    await countUnclassifiedNotes();
    await createAndAddTagToNote("note-1", "脚本");
    await createAndSetNoteTopic("note-1", "内容创作");

    expect(tauriInvoke).toHaveBeenNthCalledWith(1, "list_tags", undefined);
    expect(tauriInvoke).toHaveBeenNthCalledWith(2, "create_tag", { input: { name: "视频" } });
    expect(tauriInvoke).toHaveBeenNthCalledWith(3, "rename_tag", {
      input: { id: "tag-1", name: "剪辑" },
    });
    expect(tauriInvoke).toHaveBeenNthCalledWith(4, "delete_tags", { input: { ids: ["tag-1"] } });
    expect(tauriInvoke).toHaveBeenNthCalledWith(5, "add_tag_to_note", {
      input: { noteId: "note-1", tagId: "tag-2" },
    });
    expect(tauriInvoke).toHaveBeenNthCalledWith(6, "remove_tag_from_note", {
      input: { noteId: "note-1", tagId: "tag-2" },
    });
    expect(tauriInvoke).toHaveBeenNthCalledWith(7, "list_notes_by_tag", { input: { id: "tag-2" } });
    expect(tauriInvoke).toHaveBeenNthCalledWith(8, "list_untagged_notes", undefined);
    expect(tauriInvoke).toHaveBeenNthCalledWith(9, "count_untagged_notes", undefined);
    expect(tauriInvoke).toHaveBeenNthCalledWith(10, "list_topics", undefined);
    expect(tauriInvoke).toHaveBeenNthCalledWith(11, "create_topic", { input: { name: "项目" } });
    expect(tauriInvoke).toHaveBeenNthCalledWith(12, "rename_topic", {
      input: { id: "topic-1", name: "产品" },
    });
    expect(tauriInvoke).toHaveBeenNthCalledWith(13, "delete_topics", { input: { ids: ["topic-1"] } });
    expect(tauriInvoke).toHaveBeenNthCalledWith(14, "set_note_topic", {
      input: { noteId: "note-1", topicId: "topic-2" },
    });
    expect(tauriInvoke).toHaveBeenNthCalledWith(15, "set_note_topic", {
      input: { noteId: "note-1", topicId: null },
    });
    expect(tauriInvoke).toHaveBeenNthCalledWith(16, "clear_note_topic", { input: { id: "note-1" } });
    expect(tauriInvoke).toHaveBeenNthCalledWith(17, "list_notes_by_topic", {
      input: { id: "topic-2" },
    });
    expect(tauriInvoke).toHaveBeenNthCalledWith(18, "list_unclassified_notes", undefined);
    expect(tauriInvoke).toHaveBeenNthCalledWith(19, "count_unclassified_notes", undefined);
    expect(tauriInvoke).toHaveBeenNthCalledWith(20, "create_and_add_tag_to_note", {
      input: { noteId: "note-1", name: "脚本" },
    });
    expect(tauriInvoke).toHaveBeenNthCalledWith(21, "create_and_set_note_topic", {
      input: { noteId: "note-1", name: "内容创作" },
    });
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
