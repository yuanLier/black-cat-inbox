export type OrganizationDeleteKind = "tags" | "topics";
export type OrganizationDeleteIntent = "items" | "empty";

type OrganizationDeleteConfirmDialogProps = {
  open: boolean;
  kind: OrganizationDeleteKind;
  intent: OrganizationDeleteIntent;
  busy: boolean;
  onCancel: () => void;
  onConfirm: () => void;
};

const COPY = {
  tags: {
    items: {
      title: "删除标签？",
      description: "这些标签会从相关纸条上移除，但不会删除纸条。",
    },
    empty: {
      title: "删除空标签？",
      description: "这些标签没有关联任何纸条，删除后不会影响纸条。",
    },
    ariaLabel: "标签删除确认",
  },
  topics: {
    items: {
      title: "删除主题？",
      description: "相关纸条会回到未归类，但不会被删除。",
    },
    empty: {
      title: "删除空主题？",
      description: "这些主题没有关联任何纸条，删除后不会影响纸条。",
    },
    ariaLabel: "主题删除确认",
  },
} as const;

export function OrganizationDeleteConfirmDialog({ open, kind, intent, busy, onCancel, onConfirm }: OrganizationDeleteConfirmDialogProps) {
  if (!open) return null;

  const copy = COPY[kind];
  const actionCopy = copy[intent];

  return (
    <div
      className="modal-backdrop show organization-confirm-backdrop"
      role="presentation"
      onMouseDown={(event) => event.target === event.currentTarget && !busy && onCancel()}
    >
      <section className="confirm-dialog" role="dialog" aria-modal="true" aria-label={copy.ariaLabel}>
        <h2>{actionCopy.title}</h2>
        <p>{actionCopy.description}</p>
        <div className="confirm-actions">
          <button className="btn btn-ghost" type="button" onClick={onCancel} disabled={busy}>取消</button>
          <button className="btn btn-danger" type="button" onClick={onConfirm} disabled={busy}>{busy ? "删除中…" : "确认删除"}</button>
        </div>
      </section>
    </div>
  );
}
