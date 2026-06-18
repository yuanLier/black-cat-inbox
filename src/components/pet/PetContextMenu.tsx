type PetContextMenuProps = {
  open: boolean;
  onCapture: () => void;
  onSearch: () => void;
  onOpenInbox: () => void;
  onHide: () => void;
  onExit: () => void;
};

export function PetContextMenu({ open, onCapture, onSearch, onOpenInbox, onHide, onExit }: PetContextMenuProps) {
  if (!open) return null;
  return (
    <div className="context-menu pet-menu">
      <button type="button" onClick={onCapture}>喂猫猫</button>
      <button type="button" onClick={onSearch}>问猫猫</button>
      <button type="button" onClick={onOpenInbox}>打开纸条箱</button>
      <hr />
      <button type="button" onClick={onHide}>隐藏黑猫</button>
      <button type="button" onClick={onExit}>退出</button>
    </div>
  );
}
