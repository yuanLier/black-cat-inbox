import type { SearchResult } from "../../modules/search/searchTypes";
import { formatDateTime } from "../notes/noteFormat";

type SearchResultCardProps = {
  result: SearchResult;
  selected: boolean;
  onOpen: (result: SearchResult) => void;
};

export function SearchResultCard({ result, selected, onOpen }: SearchResultCardProps) {
  return (
    <button className={`mini-result ${selected ? "is-selected" : ""}`} type="button" onClick={() => onOpen(result)}>
      <strong>{result.snippet}</strong>
      <span>
        <em>{formatDateTime(result.note.createdAt)}</em>
        <em>{result.matchReason}</em>
      </span>
    </button>
  );
}
