import { useEffect, useRef, useState } from "react";
import catUrl from "../../assets/magic-black-cat.png";
import { startPetWindowDrag } from "../../modules/app/windowApi";
import { PetBubble } from "./PetBubble";
import { PetContextMenu } from "./PetContextMenu";

type PetWidgetProps = {
  visible: boolean;
  bubble: string | null;
  onCapture: () => void;
  onSearch: () => void;
  onOpenInbox: () => void;
  onHide: () => void;
  onExit: () => void;
};

export function PetWidget({ visible, bubble, onCapture, onSearch, onOpenInbox, onHide, onExit }: PetWidgetProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const pointerStart = useRef<{ x: number; y: number } | null>(null);
  const dragging = useRef(false);
  const suppressCaptureUntil = useRef(0);

  function stopDragging() {
    pointerStart.current = null;
    dragging.current = false;
  }

  useEffect(() => {
    if (!menuOpen) return;
    const close = () => setMenuOpen(false);
    window.addEventListener("click", close);
    return () => window.removeEventListener("click", close);
  }, [menuOpen]);

  useEffect(() => () => stopDragging(), []);

  if (!visible) return null;

  return (
    <div className="pet-layer">
      <PetBubble message={bubble} />
      <button
        className="pet-hit-area"
        type="button"
        aria-label="黑猫桌宠"
        onPointerDown={(event) => {
          if (event.button !== 0) return;
          event.currentTarget.setPointerCapture(event.pointerId);
          pointerStart.current = { x: event.screenX, y: event.screenY };
          dragging.current = false;
        }}
        onPointerMove={(event) => {
          const start = pointerStart.current;
          if (!start || dragging.current || (event.buttons & 1) === 0) return;
          if (Math.hypot(event.screenX - start.x, event.screenY - start.y) < 4) return;

          dragging.current = true;
          suppressCaptureUntil.current = Date.now() + 800;
          void startPetWindowDrag().catch(() => undefined);
        }}
        onPointerUp={(event) => {
          if (event.button !== 0) return;
          const shouldCapture = pointerStart.current !== null
            && !dragging.current
            && Date.now() > suppressCaptureUntil.current;
          stopDragging();
          if (shouldCapture) onCapture();
        }}
        onPointerCancel={() => {
          if (dragging.current) suppressCaptureUntil.current = Date.now() + 800;
          stopDragging();
        }}
        onContextMenu={(event) => {
          event.preventDefault();
          setMenuOpen(true);
        }}
      >
        <BlackCat />
      </button>
      <PetContextMenu
        open={menuOpen}
        onCapture={onCapture}
        onSearch={onSearch}
        onOpenInbox={onOpenInbox}
        onHide={onHide}
        onExit={onExit}
      />
    </div>
  );
}

function BlackCat() {
  return <img className="black-cat" src={catUrl} alt="" aria-hidden="true" draggable={false} />;
}
