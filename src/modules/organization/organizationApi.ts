import type { Note } from "../notes/noteTypes";
import { invoke } from "../shared/invoke";

export type OrganizationItem = {
  id: string;
  name: string;
  createdAt: string;
  updatedAt: string;
};

export type OrganizationItemWithCount = OrganizationItem & {
  noteCount: number;
};

export type Tag = OrganizationItem;
export type TagWithCount = OrganizationItemWithCount;
export type Topic = OrganizationItem;
export type TopicWithCount = OrganizationItemWithCount;

export function listTags(): Promise<TagWithCount[]> {
  return invoke<TagWithCount[]>("list_tags");
}

export function createTag(name: string): Promise<Tag> {
  return invoke<Tag>("create_tag", { input: { name } });
}

export function renameTag(id: string, name: string): Promise<Tag> {
  return invoke<Tag>("rename_tag", { input: { id, name } });
}

export function deleteTags(ids: string[]): Promise<number> {
  return invoke<number>("delete_tags", { input: { ids } });
}

export function addTagToNote(noteId: string, tagId: string): Promise<void> {
  return invoke<void>("add_tag_to_note", { input: { noteId, tagId } });
}

export function createAndAddTagToNote(noteId: string, name: string): Promise<Tag> {
  return invoke<Tag>("create_and_add_tag_to_note", { input: { noteId, name } });
}

export function removeTagFromNote(noteId: string, tagId: string): Promise<void> {
  return invoke<void>("remove_tag_from_note", { input: { noteId, tagId } });
}

export function listNotesByTag(id: string): Promise<Note[]> {
  return invoke<Note[]>("list_notes_by_tag", { input: { id } });
}

export function listUntaggedNotes(): Promise<Note[]> {
  return invoke<Note[]>("list_untagged_notes");
}

export function countUntaggedNotes(): Promise<number> {
  return invoke<number>("count_untagged_notes");
}

export function listTopics(): Promise<TopicWithCount[]> {
  return invoke<TopicWithCount[]>("list_topics");
}

export function createTopic(name: string): Promise<Topic> {
  return invoke<Topic>("create_topic", { input: { name } });
}

export function renameTopic(id: string, name: string): Promise<Topic> {
  return invoke<Topic>("rename_topic", { input: { id, name } });
}

export function deleteTopics(ids: string[]): Promise<number> {
  return invoke<number>("delete_topics", { input: { ids } });
}

export function setNoteTopic(noteId: string, topicId: string | null): Promise<void> {
  return invoke<void>("set_note_topic", { input: { noteId, topicId } });
}

export function createAndSetNoteTopic(noteId: string, name: string): Promise<Topic> {
  return invoke<Topic>("create_and_set_note_topic", { input: { noteId, name } });
}

export function clearNoteTopic(noteId: string): Promise<void> {
  return invoke<void>("clear_note_topic", { input: { id: noteId } });
}

export function listNotesByTopic(id: string): Promise<Note[]> {
  return invoke<Note[]>("list_notes_by_topic", { input: { id } });
}

export function listUnclassifiedNotes(): Promise<Note[]> {
  return invoke<Note[]>("list_unclassified_notes");
}

export function countUnclassifiedNotes(): Promise<number> {
  return invoke<number>("count_unclassified_notes");
}
