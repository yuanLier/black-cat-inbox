import { useCallback, useRef, useState } from "react";

export function useToast(timeoutMs = 2200) {
  const [toast, setToast] = useState<string | null>(null);
  const toastTimer = useRef<number | null>(null);

  const flashToast = useCallback((message: string) => {
    setToast(message);
    if (toastTimer.current) window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), timeoutMs);
  }, [timeoutMs]);

  return { toast, flashToast };
}
