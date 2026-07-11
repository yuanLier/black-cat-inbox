import type { Note } from "../modules/notes/noteTypes";
import {
  addTagToNote,
  createAndAddTagToNote,
  createAndSetNoteTopic,
  removeTagFromNote,
  setNoteTopic,
} from "../modules/organization/organizationApi";

type OrganizationMutationDependencies = {
  flashToast: (message: string) => void;
  refreshNote: (noteId: string) => Promise<void>;
};

export function createOrganizationMutationHandlers({
  flashToast,
  refreshNote,
}: OrganizationMutationDependencies) {
  async function runMutation(
    mutation: () => Promise<unknown>,
    noteId: string,
    successMessage: string,
    fallbackError: string,
  ) {
    try {
      await mutation();
      flashToast(successMessage);
      await refreshNote(noteId);
      return true;
    } catch (error) {
      flashToast(toErrorMessage(error, fallbackError));
      return false;
    }
  }

  return {
    addTag(note: Note, tagId: string) {
      return runMutation(
        () => addTagToNote(note.id, tagId),
        note.id,
        "标签已更新",
        "添加标签失败了，再试一次吧。",
      );
    },
    removeTag(note: Note, tagId: string) {
      return runMutation(
        () => removeTagFromNote(note.id, tagId),
        note.id,
        "标签已更新",
        "移除标签失败了，再试一次吧。",
      );
    },
    createAndAddTag(note: Note, name: string) {
      return runMutation(
        () => createAndAddTagToNote(note.id, name),
        note.id,
        "标签已创建并添加",
        "创建标签失败了，再试一次吧。",
      );
    },
    setTopic(note: Note, topicId: string | null) {
      return runMutation(
        () => setNoteTopic(note.id, topicId),
        note.id,
        "主题已更新",
        "设置主题失败了，再试一次吧。",
      );
    },
    createAndSetTopic(note: Note, name: string) {
      return runMutation(
        () => createAndSetNoteTopic(note.id, name),
        note.id,
        "主题已创建并设置",
        "创建主题失败了，再试一次吧。",
      );
    },
  };
}

function toErrorMessage(error: unknown, fallback: string) {
  const message = error instanceof Error ? error.message : String(error ?? "");
  return message || fallback;
}
