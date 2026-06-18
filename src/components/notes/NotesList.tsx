import type { Note } from "../../modules/notes/noteTypes";
import type { MatchReason, SearchResult } from "../../modules/search/searchTypes";
import { EmptyState } from "./EmptyState";
import { NoteCard } from "./NoteCard";

type NotesListProps = {
  title: string;
  subtitle: string;
  notes: Note[];
  selectedId: string | null;
  searchResults: SearchResult[] | null;
  onSelect: (note: Note) => void;
};

export function NotesList({ title, subtitle, notes, selectedId, searchResults, onSelect }: NotesListProps) {
  const reasonById = new Map<string, MatchReason>();
  searchResults?.forEach((result) => reasonById.set(result.note.id, result.matchReason));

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
      </div>
      <div className="notes-list">
        {notes.length ? (
          notes.map((note) => (
            <NoteCard key={note.id} note={note} selected={selectedId === note.id} matchReason={reasonById.get(note.id)} onSelect={onSelect} />
          ))
        ) : (
          <EmptyState title="没找到特别像的纸条。" description="换个说法试试，或者先喂给猫猫一张新纸条。" />
        )}
      </div>
    </section>
  );
}
