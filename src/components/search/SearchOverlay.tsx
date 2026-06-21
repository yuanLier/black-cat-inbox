import { useEffect, useMemo, useRef, useState } from "react";
import type { SearchResult } from "../../modules/search/searchTypes";
import catUrl from "../../assets/magic-black-cat.png";
import { Kbd } from "../ui/Kbd";
import { SearchResultCard } from "./SearchResultCard";

type SearchOverlayProps = {
  open: boolean;
  initialQuery: string;
  results: SearchResult[];
  onClose: () => void;
  onQueryChange: (query: string) => void;
  onOpenResult: (result: SearchResult) => void;
  focusOnOpen?: boolean;
  focusRequest?: number;
};

export function SearchOverlay({
  open,
  initialQuery,
  results,
  onClose,
  onQueryChange,
  onOpenResult,
  focusOnOpen = true,
  focusRequest = 0
}: SearchOverlayProps) {
  const [query, setQuery] = useState(initialQuery);
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const resultsRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (open) {
      setQuery(initialQuery);
      setSelectedIndex(0);
      if (focusOnOpen) {
        requestAnimationFrame(() => inputRef.current?.focus());
      }
    }
  }, [focusOnOpen, initialQuery, open]);

  useEffect(() => {
    if (!open || focusRequest <= 0) return;
    requestAnimationFrame(() => inputRef.current?.focus());
  }, [focusRequest, open]);

  useEffect(() => {
    if (!open) return;
    const timeout = window.setTimeout(() => onQueryChange(query), 120);
    return () => window.clearTimeout(timeout);
  }, [onQueryChange, open, query]);

  const selectedResult = useMemo(() => results[Math.min(selectedIndex, Math.max(0, results.length - 1))], [results, selectedIndex]);

  useEffect(() => {
    if (!open || !results.length) return;
    const selected = resultsRef.current?.querySelector<HTMLElement>(".mini-result.is-selected");
    selected?.scrollIntoView?.({ block: "nearest" });
  }, [open, results.length, selectedIndex]);

  if (!open) return null;

  return (
    <div className="search-overlay" role="presentation" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <section className="float-panel search-panel" role="dialog" aria-modal="true" aria-label="问猫猫搜索浮层">
        <input
          ref={inputRef}
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="想找哪张纸条？猫猫帮你看看～"
          onKeyDown={(event) => {
            if (event.key === "Escape") onClose();
            if (event.key === "ArrowDown") {
              event.preventDefault();
              setSelectedIndex((value) => Math.min(results.length - 1, value + 1));
            }
            if (event.key === "ArrowUp") {
              event.preventDefault();
              setSelectedIndex((value) => Math.max(0, value - 1));
            }
            if (event.key === "Enter" && selectedResult) {
              event.preventDefault();
              onOpenResult(selectedResult);
            }
          }}
        />

        {query.trim() ? (
          results.length ? (
            <div className="mini-results" ref={resultsRef}>
              {results.map((result, index) => (
                <SearchResultCard key={result.note.id} result={result} selected={index === selectedIndex} onOpen={onOpenResult} />
              ))}
            </div>
          ) : (
            <div className="empty-preview">
              <img className="empty-cat-img small" src={catUrl} alt="" aria-hidden="true" />
              <h4>没找到特别像的纸条。</h4>
              <p>换个说法试试，或者先喂给猫猫一张新纸条。</p>
            </div>
          )
        ) : null}

        <div className="float-foot">
          <span><Kbd>↑↓</Kbd> 选择</span>
          <span><Kbd>Enter</Kbd> 打开</span>
          <span><Kbd>Esc</Kbd> 关闭</span>
        </div>
      </section>
    </div>
  );
}
