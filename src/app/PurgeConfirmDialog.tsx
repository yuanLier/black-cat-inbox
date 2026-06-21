type PurgeConfirmDialogProps = {
  open: boolean;
  trashCount: number;
  busy: boolean;
  onCancel: () => void;
  onConfirm: () => void;
};

export function PurgeConfirmDialog({ open, trashCount, busy, onCancel, onConfirm }: PurgeConfirmDialogProps) {
  if (!open) return null;

  return (
    <div className="modal-backdrop show" role="presentation" onMouseDown={(event) => event.target === event.currentTarget && onCancel()}>
      <section className="confirm-dialog" role="dialog" aria-modal="true" aria-label="清空回收站确认">
        <h2>清空整个回收站？</h2>
        <p>这个操作无法撤销。清空后，回收站中的 {trashCount} 张纸条会被彻底删除。</p>
        <div className="confirm-actions">
          <button className="btn btn-default" type="button" onClick={onCancel} disabled={busy}>取消</button>
          <button className="btn btn-danger" type="button" onClick={onConfirm} disabled={busy}>{busy ? "清空中…" : "确认清空"}</button>
        </div>
      </section>
    </div>
  );
}
