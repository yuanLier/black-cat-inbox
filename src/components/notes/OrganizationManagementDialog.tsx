import { useEffect, useMemo, useState } from "react";
import type { OrganizationItemWithCount } from "../../modules/organization/organizationApi";
import { Button } from "../ui/Button";

type OrganizationKind = "tags" | "topics";

type OrganizationManagementDialogProps = {
  open: boolean;
  kind: OrganizationKind;
  items: OrganizationItemWithCount[];
  busy: boolean;
  onClose: () => void;
  onRename: (id: string, name: string) => void;
  onDelete: (ids: string[]) => void;
};

const KIND_COPY: Record<OrganizationKind, {
  title: string;
  ariaLabel: string;
  itemLabel: string;
  emptyTitle: string;
  renamePrefix: string;
  selectPrefix: string;
  deleteLabel: string;
}> = {
  tags: {
    title: "管理标签",
    ariaLabel: "标签管理弹窗",
    itemLabel: "标签",
    emptyTitle: "还没有标签。",
    renamePrefix: "重命名标签",
    selectPrefix: "选择标签",
    deleteLabel: "删除选中标签",
  },
  topics: {
    title: "管理主题",
    ariaLabel: "主题管理弹窗",
    itemLabel: "主题",
    emptyTitle: "还没有主题。",
    renamePrefix: "重命名主题",
    selectPrefix: "选择主题",
    deleteLabel: "删除选中主题",
  },
};

export function OrganizationManagementDialog({ open, kind, items, busy, onClose, onRename, onDelete }: OrganizationManagementDialogProps) {
  const copy = KIND_COPY[kind];
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);

  useEffect(() => {
    if (!open) return;
    setDrafts(Object.fromEntries(items.map((item) => [item.id, item.name])));
    setSelectedIds([]);
  }, [items, open, kind]);

  if (!open) return null;

  function toggleSelected(id: string) {
    setSelectedIds((current) => current.includes(id) ? current.filter((itemId) => itemId !== id) : [...current, id]);
  }

  function selectAll() {
    setSelectedIds(items.map((item) => item.id));
  }

  function clearSelection() {
    setSelectedIds([]);
  }

  function submitRename(item: OrganizationItemWithCount) {
    const nextName = drafts[item.id]?.trim() ?? "";
    if (!nextName || nextName === item.name) return;
    onRename(item.id, nextName);
  }

  return (
    <div className="modal-backdrop show" role="presentation" onMouseDown={(event) => event.target === event.currentTarget && !busy && onClose()}>
      <section className="management-dialog" role="dialog" aria-modal="true" aria-label={copy.ariaLabel}>
        <div className="management-head">
          <div>
            <h2>{copy.title}</h2>
            <p>{items.length} 个{copy.itemLabel}</p>
          </div>
          <button className="dialog-close" type="button" aria-label="关闭管理弹窗" onClick={onClose} disabled={busy}>×</button>
        </div>

        {items.length ? (
          <>
            <div className="management-toolbar">
              <Button variant="ghost" onClick={selectAll} disabled={busy || selectedIds.length === items.length}>全选</Button>
              <Button variant="ghost" onClick={clearSelection} disabled={busy || selectedIds.length === 0}>清除选择</Button>
              <Button variant="danger" onClick={() => onDelete(selectedIds)} disabled={busy || selectedIds.length === 0}>
                {busy ? "处理中…" : copy.deleteLabel}
              </Button>
            </div>

            <div className="management-list">
              {items.map((item) => {
                const draft = drafts[item.id] ?? item.name;
                const checked = selectedSet.has(item.id);
                return (
                  <div className="management-row" key={item.id}>
                    <label className="management-check">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleSelected(item.id)}
                        disabled={busy}
                        aria-label={`${copy.selectPrefix} ${item.name}`}
                      />
                    </label>
                    <input
                      aria-label={`${copy.itemLabel}名称 ${item.name}`}
                      value={draft}
                      onChange={(event) => setDrafts((current) => ({ ...current, [item.id]: event.target.value }))}
                      disabled={busy}
                    />
                    <span className="management-count">{item.noteCount} 张</span>
                    <Button onClick={() => submitRename(item)} disabled={busy || !draft.trim() || draft.trim() === item.name}>
                      {copy.renamePrefix} {item.name}
                    </Button>
                  </div>
                );
              })}
            </div>
          </>
        ) : (
          <div className="management-empty">{copy.emptyTitle}</div>
        )}
      </section>
    </div>
  );
}
