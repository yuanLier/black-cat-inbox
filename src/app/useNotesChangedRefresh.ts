import { useEffect, useRef } from "react";
import { listenToNotesChanged } from "../modules/notes/noteEvents";

export function useNotesChangedRefresh(onChanged: () => void | Promise<void>) {
  const onChangedRef = useRef(onChanged);
  const refreshingRef = useRef(false);
  const pendingRef = useRef(false);
  onChangedRef.current = onChanged;

  async function refreshLatest() {
    if (refreshingRef.current) {
      pendingRef.current = true;
      return;
    }

    refreshingRef.current = true;
    try {
      do {
        pendingRef.current = false;
        try {
          await onChangedRef.current();
        } catch (error) {
          console.error("failed to refresh notes after notes-changed", error);
        }
      } while (pendingRef.current);
    } finally {
      refreshingRef.current = false;
    }
  }

  useEffect(() => {
    let disposed = false;
    let unlisten: (() => void) | undefined;
    void listenToNotesChanged(() => {
      void refreshLatest();
    })
      .then((stopListening) => {
        if (disposed) {
          stopListening();
        } else {
          unlisten = stopListening;
        }
      })
      .catch(() => {
        console.debug("浏览器模式不支持 Tauri 跨窗口事件，跳过 notes-changed 订阅。");
      });
    return () => {
      disposed = true;
      unlisten?.();
    };
  }, []);
}
