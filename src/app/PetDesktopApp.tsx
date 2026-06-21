import { useCallback, useEffect, useRef, useState } from "react";
import { PetWidget } from "../components/pet/PetWidget";
import { exitApp, hidePetWindow, showMainWindow, showPetAction } from "../modules/app/windowApi";
import { listNotes } from "../modules/notes/noteApi";
import { listenToPetFeedback } from "../modules/pet/petActionEvents";
import { bubbleMessage } from "../modules/pet/petPresenter";
import { useNotesChangedRefresh } from "./useNotesChangedRefresh";

export function PetDesktopApp() {
  const [bubble, setBubble] = useState<string | null>(null);
  const [todayCount, setTodayCount] = useState(0);
  const bubbleTimer = useRef<number | null>(null);

  useEffect(() => {
    document.body.dataset.window = "pet";
    const preventNativeMenu = (event: MouseEvent) => event.preventDefault();
    document.addEventListener("contextmenu", preventNativeMenu);
    return () => {
      document.removeEventListener("contextmenu", preventNativeMenu);
      delete document.body.dataset.window;
    };
  }, []);

  // NOTE: keep the dependency array empty to avoid re-triggering the
  // notes-changed event listener effect — a new refreshTodayCount reference
  // would cause unlisten → re-listen and a brief count-stale window.
  const refreshTodayCount = useCallback(async () => {
    const todayNotes = await listNotes({ filter: "today" });
    setTodayCount(todayNotes.length);
  }, []);

  useEffect(() => {
    void refreshTodayCount();
    const interval = window.setInterval(() => void refreshTodayCount(), 30_000);
    return () => window.clearInterval(interval);
  }, [refreshTodayCount]);

  useNotesChangedRefresh(refreshTodayCount);

  const flashBubble = useCallback((message: string) => {
    setBubble(message);
    if (bubbleTimer.current) window.clearTimeout(bubbleTimer.current);
    bubbleTimer.current = window.setTimeout(() => setBubble(null), 2800);
  }, []);

  useEffect(() => {
    let disposed = false;
    let unlisten: (() => void) | undefined;
    void listenToPetFeedback((feedback) => {
      if (feedback.kind === "received") flashBubble(bubbleMessage("received"));
      if (feedback.kind === "error") flashBubble(bubbleMessage("error"));
      if (feedback.kind === "found") {
        flashBubble(feedback.count ? bubbleMessage("found", feedback.count) : bubbleMessage("miss"));
      }
      if (feedback.kind === "preview") flashBubble(feedback.text.slice(0, 18));
    })
      .then((stopListening) => {
        if (disposed) stopListening();
        else unlisten = stopListening;
      })
      .catch(() => {
        console.debug("浏览器模式不支持 Tauri 跨窗口事件，跳过 pet-feedback 订阅。");
      });
    return () => {
      disposed = true;
      unlisten?.();
    };
  }, [flashBubble]);

  const defaultBubble = todayCount > 0
    ? todayCount < 10
      ? `今天已收下${todayCount}张纸条。`
      : todayCount < 100
        ? `今日收下${todayCount}张纸条。`
        : "今日收下99+张纸条"
    : "喂给猫猫一些纸条吧！";

  return (
    <main className="pet-window-root">
      <PetWidget
        visible
        bubble={bubble ?? defaultBubble}
        onCapture={() => void showPetAction("capture")}
        onSearch={() => void showPetAction("search")}
        onOpenInbox={() => void showMainWindow()}
        onHide={() => void hidePetWindow()}
        onExit={() => void exitApp()}
      />
    </main>
  );
}
