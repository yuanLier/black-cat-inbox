import type { Note } from "../../modules/notes/noteTypes";
import type { MatchReason } from "../../modules/search/searchTypes";
import { formatDateTime } from "./noteFormat";

type NoteCardProps = {
  note: Note;
  selected: boolean;
  matchReason?: MatchReason;
  onSelect: (note: Note) => void;
};

export function NoteCard({ note, selected, matchReason, onSelect }: NoteCardProps) {
  return (
    <button className="note-card" data-selected={selected} data-deleted={note.isDeleted} onClick={() => onSelect(note)} type="button">
      <p className="note-text">{note.rawText}</p>
      <div className="note-meta">
        <span>{formatDateTime(note.createdAt)}</span>
        <span className="reason">
          {matchReason ?? (note.isDeleted ? "回收站" : "最近记录")}
          {note.isFavorite ? <span className="favorite" aria-label="已收藏">♥</span> : null}
        </span>
      </div>
    </button>
  );
}
