import { useCallback, useState } from "react";
import { listNotes } from "../modules/notes/noteApi";
import type { NoteFilter } from "../modules/notes/noteTypes";

export const EMPTY_COUNTS: Record<NoteFilter, number> = {
  all: 0,
  today: 0,
  week: 0,
  favorite: 0,
  trash: 0
};

export function useNoteCounts() {
  const [counts, setCounts] = useState<Record<NoteFilter, number>>(EMPTY_COUNTS);

  const refreshCounts = useCallback(async () => {
    const [all, today, week, favorite, trash] = await Promise.all([
      listNotes({ filter: "all" }),
      listNotes({ filter: "today" }),
      listNotes({ filter: "week" }),
      listNotes({ filter: "favorite" }),
      listNotes({ filter: "trash" })
    ]);
    setCounts({
      all: all.length,
      today: today.length,
      week: week.length,
      favorite: favorite.length,
      trash: trash.length
    });
  }, []);

  return { counts, refreshCounts };
}
