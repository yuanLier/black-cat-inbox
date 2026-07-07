import type { ReactNode } from "react";
import type { Note, NoteFilter } from "../../modules/notes/noteTypes";
import type { MatchReason, SearchResult } from "../../modules/search/searchTypes";
import { EmptyState } from "./EmptyState";
import { NoteCard } from "./NoteCard";

type EmptyCopy = {
  title: string;
  description: string;
};

type NotesListProps = {
  title: string;
  subtitle: string;
  notes: Note[];
  selectedId: string | null;
  searchResults: SearchResult[] | null;
  filter: NoteFilter;
  headerAddon?: ReactNode;
  emptyCopy?: EmptyCopy;
  onSelect: (note: Note) => void;
};

const EMPTY_COPY: Record<NoteFilter, EmptyCopy> = {
  all: {
    title: "还没有纸条。",
    description: "先喂给猫猫一张新纸条吧。"
  },
  today: {
    title: "今天还没有新纸条。",
    description: "有灵感时，随手喂给猫猫就好。"
  },
  week: {
    title: "本周还没有纸条。",
    description: "这周的灵感小鱼干还在路上。"
  },
  favorite: {
    title: "还没有收藏纸条。",
    description: "遇到想反复看的纸条，可以点小爱心收藏。"
  },
  trash: {
    title: "喵～回收站里空空的。",
    description: "被清空的地方现在干干净净。"
  }
};

const SEARCH_EMPTY_COPY = {
  title: "没找到特别像的纸条。",
  description: "换个说法试试，或者先喂给猫猫一张新纸条。"
};

export function NotesList({ title, subtitle, notes, selectedId, searchResults, filter, headerAddon, emptyCopy: customEmptyCopy, onSelect }: NotesListProps) {
  const reasonById = new Map<string, MatchReason>();
  searchResults?.forEach((result) => reasonById.set(result.note.id, result.matchReason));
  const emptyCopy = searchResults ? SEARCH_EMPTY_COPY : customEmptyCopy ?? EMPTY_COPY[filter];

  return (
    <section className="pane list-pane">
      <div className="list-status">
        <div className="status-line">
          <div>
            <h2>{title}</h2>
            <p>{subtitle}</p>
          </div>
          <span className="sort-copy">最近优先</span>
        </div>
        {headerAddon}
      </div>
      <div className="notes-list">
        {notes.length ? (
          notes.map((note) => (
            <NoteCard key={note.id} note={note} selected={selectedId === note.id} matchReason={reasonById.get(note.id)} onSelect={onSelect} />
          ))
        ) : (
          <EmptyState title={emptyCopy.title} description={emptyCopy.description} />
        )}
      </div>
    </section>
  );
}
