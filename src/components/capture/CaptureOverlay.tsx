import { useEffect, useRef, useState } from "react";
import { Button } from "../ui/Button";
import { Kbd } from "../ui/Kbd";

type CaptureOverlayProps = {
  open: boolean;
  onClose: () => void;
  onSubmit: (rawText: string) => Promise<void>;
  focusOnOpen?: boolean;
  focusRequest?: number;
};

export function CaptureOverlay({
  open,
  onClose,
  onSubmit,
  focusOnOpen = true,
  focusRequest = 0
}: CaptureOverlayProps) {
  const [rawText, setRawText] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (open) {
      setRawText("");
      if (focusOnOpen) {
        requestAnimationFrame(() => textareaRef.current?.focus());
      }
    }
  }, [focusOnOpen, open]);

  useEffect(() => {
    if (!open || focusRequest <= 0) return;
    requestAnimationFrame(() => textareaRef.current?.focus());
  }, [focusRequest, open]);

  if (!open) return null;

  async function submit() {
    if (submitting) return;
    setSubmitting(true);
    try {
      await onSubmit(rawText);
      setRawText("");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="modal-backdrop show" role="presentation" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <section className="new-note" role="dialog" aria-modal="true" aria-label="喂猫猫输入浮层">
        <h2>喂猫猫</h2>
        <textarea
          ref={textareaRef}
          placeholder="想到什么，就喂给猫猫吧！"
          value={rawText}
          onChange={(event) => setRawText(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Escape") onClose();
            if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) {
              event.preventDefault();
              void submit();
            }
          }}
        />
        <div className="new-note-actions">
          <div className="hint-row">
            <Kbd>⌘ Enter</Kbd>
            <span>收下</span>
            <Kbd>Esc</Kbd>
            <span>关闭</span>
          </div>
          <div className="action-row">
            <Button onClick={onClose}>取消</Button>
            <Button variant="primary" onClick={() => void submit()} disabled={submitting}>{submitting ? "保存中" : "收下"}</Button>
          </div>
        </div>
      </section>
    </div>
  );
}
