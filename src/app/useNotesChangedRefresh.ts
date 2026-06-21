import { useEffect, useRef } from "react";
import { listenToNotesChanged } from "../modules/notes/noteEvents";

export function useNotesChangedRefresh(onChanged: () => void | Promise<void>) {
  const onChangedRef = useRef(onChanged);
  onChangedRef.current = onChanged;

  useEffect(() => {
    let disposed = false;
    let unlisten: (() => void) | undefined;
    void listenToNotesChanged(() => {
      void onChangedRef.current();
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
