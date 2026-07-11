import { useEffect, useMemo, useState } from "react";
import type { CSSProperties } from "react";
import type { OrganizationItemWithCount } from "../../modules/organization/organizationApi";
import type { OrganizationDeleteIntent } from "./OrganizationDeleteConfirmDialog";

type OrganizationKind = "tags" | "topics";

type OrganizationManagementDialogProps = {
  open: boolean;
  kind: OrganizationKind;
  items: OrganizationItemWithCount[];
  busy: boolean;
  onClose: () => void;
  onRename: (id: string, name: string) => void;
  onDelete: (ids: string[], intent: OrganizationDeleteIntent) => void;
};

const KIND_COPY: Record<OrganizationKind, {
  title: string;
  ariaLabel: string;
  itemLabel: string;
  emptyTitle: string;
  noMatchTitle: string;
  searchPlaceholder: string;
  renamePrefix: string;
  cancelRenamePrefix: string;
  selectPrefix: string;
  deleteOnePrefix: string;
  deleteLabel: string;
  allFilter: string;
  emptyFilter: string;
  emptyAction: string;
  subtitle: string;
}> = {
  tags: {
    title: "管理标签",
    ariaLabel: "标签管理弹窗",
    itemLabel: "标签",
    emptyTitle: "还没有标签。",
    noMatchTitle: "没有匹配的标签。",
    searchPlaceholder: "搜索标签",
    renamePrefix: "重命名标签",
    cancelRenamePrefix: "取消重命名标签",
    selectPrefix: "选择标签",
    deleteOnePrefix: "删除标签",
    deleteLabel: "删除标签",
    allFilter: "全部标签",
    emptyFilter: "空标签",
    emptyAction: "清理空标签",
    subtitle: "搜索、筛选、重命名或清理低频标签。",
  },
  topics: {
    title: "管理主题",
    ariaLabel: "主题管理弹窗",
    itemLabel: "主题",
    emptyTitle: "还没有主题。",
    noMatchTitle: "没有匹配的主题。",
    searchPlaceholder: "搜索主题",
    renamePrefix: "重命名主题",
    cancelRenamePrefix: "取消重命名主题",
    selectPrefix: "选择主题",
    deleteOnePrefix: "删除主题",
    deleteLabel: "删除主题",
    allFilter: "全部主题",
    emptyFilter: "空主题",
    emptyAction: "清理空主题",
    subtitle: "搜索、筛选、重命名或清理低频主题。",
  },
};

export function OrganizationManagementDialog({ open, kind, items, busy, onClose, onRename, onDelete }: OrganizationManagementDialogProps) {
  const copy = KIND_COPY[kind];
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [editingId, setEditingId] = useState<string | null>(null);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [query, setQuery] = useState("");
  const [emptyOnly, setEmptyOnly] = useState(false);
  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);
  const visibleItems = useMemo(() => {
    const cleanQuery = query.trim().toLowerCase();
    return items.filter((item) => {
      const matchesQuery = !cleanQuery || item.name.toLowerCase().includes(cleanQuery);
      const matchesEmptyOnly = !emptyOnly || item.noteCount === 0;
      return matchesQuery && matchesEmptyOnly;
    });
  }, [emptyOnly, items, query]);
  const emptyIds = useMemo(() => items.filter((item) => item.noteCount === 0).map((item) => item.id), [items]);

  useEffect(() => {
    if (!open) return;
    setEditingId(null);
    setSelectedIds([]);
    setQuery("");
    setEmptyOnly(false);
  }, [open, kind]);

  useEffect(() => {
    if (!open) return;
    const itemIds = new Set(items.map((item) => item.id));
    setDrafts(Object.fromEntries(items.map((item) => [item.id, item.name])));
    setSelectedIds((current) => current.filter((id) => itemIds.has(id)));
    setEditingId((current) => current && itemIds.has(current) ? current : null);
  }, [items, open]);

  if (!open) return null;

  function toggleSelected(id: string) {
    setSelectedIds((current) => current.includes(id) ? current.filter((itemId) => itemId !== id) : [...current, id]);
  }

  function selectAll() {
    setSelectedIds(visibleItems.map((item) => item.id));
  }

  function clearSelection() {
    setSelectedIds([]);
  }

  function submitRename(item: OrganizationItemWithCount) {
    const nextName = drafts[item.id]?.trim() ?? "";
    if (!nextName || nextName === item.name) return;
    onRename(item.id, nextName);
    setEditingId(null);
  }

  function cancelRename(item: OrganizationItemWithCount) {
    setDrafts((current) => ({ ...current, [item.id]: item.name }));
    setEditingId(null);
  }

  function closeDialog() {
    if (!busy) onClose();
  }

  return (
    <div className="modal-backdrop show" role="presentation" onMouseDown={(event) => event.target === event.currentTarget && closeDialog()}>
      <section className="management-dialog" role="dialog" aria-modal="true" aria-label={copy.ariaLabel}>
        <div className="management-head">
          <div>
            <h2>{copy.title}</h2>
            <p>{copy.subtitle}</p>
          </div>
          <button className="dialog-close" type="button" aria-label="关闭管理弹窗" onClick={closeDialog} disabled={busy}>×</button>
        </div>

        {items.length ? (
          <>
            <div className="management-controls">
              <label className="management-search">
                <input
                  type="text"
                  placeholder={copy.searchPlaceholder}
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  disabled={busy}
                />
              </label>
              <div className="management-filter-row">
                <div className="management-filter-tabs" role="group" aria-label={`${copy.itemLabel}筛选`}>
                  <button type="button" data-active={!emptyOnly} onClick={() => setEmptyOnly(false)} disabled={busy}>{copy.allFilter}</button>
                  <button type="button" data-active={emptyOnly} onClick={() => setEmptyOnly(true)} disabled={busy}>{copy.emptyFilter} {emptyIds.length}</button>
                </div>
                <div className="management-filter-actions">
                  <button className="management-clean-empty" type="button" onClick={() => onDelete(emptyIds, "empty")} disabled={busy || emptyIds.length === 0}>{copy.emptyAction}</button>
                  <button className="management-select-all" type="button" onClick={selectAll} disabled={busy || visibleItems.length === 0}>全选</button>
                </div>
              </div>
            </div>

            {selectedIds.length ? (
              <div className="management-selectionbar">
                <strong>已选择 {selectedIds.length} 个{copy.itemLabel}</strong>
                <div>
                  <button className="management-danger-outline" type="button" onClick={() => onDelete(selectedIds, "items")} disabled={busy}>{busy ? "处理中…" : copy.deleteLabel}</button>
                  <button className="management-soft-button" type="button" onClick={clearSelection} disabled={busy}>取消</button>
                </div>
              </div>
            ) : null}

            <div className="management-list">
              {visibleItems.length ? visibleItems.map((item) => {
                const draft = drafts[item.id] ?? item.name;
                const checked = selectedSet.has(item.id);
                const editing = editingId === item.id;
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
                    <span className="management-name">
                      <i className="color-dot" style={{ "--dot-color": colorForName(item.name) } as CSSProperties} aria-hidden="true" />
                      {editing ? (
                        <input
                          autoFocus
                          aria-label={`${copy.itemLabel}名称 ${item.name}`}
                          value={draft}
                          onChange={(event) => setDrafts((current) => ({ ...current, [item.id]: event.target.value }))}
                          onKeyDown={(event) => {
                            if (event.key === "Enter") submitRename(item);
                            if (event.key === "Escape") cancelRename(item);
                          }}
                          disabled={busy}
                        />
                      ) : (
                        <span>{item.name}</span>
                      )}
                    </span>
                    <div className="management-row-meta">
                      <span className="management-count">{item.noteCount} 张</span>
                      <div className="management-row-actions">
                        {editing ? (
                          <>
                            <button className="management-row-action" type="button" onClick={() => submitRename(item)} disabled={busy || !draft.trim() || draft.trim() === item.name} aria-label={`${copy.renamePrefix} ${item.name}`}>保存</button>
                            <button className="management-row-action muted" type="button" onClick={() => cancelRename(item)} disabled={busy} aria-label={`${copy.cancelRenamePrefix} ${item.name}`}>取消</button>
                          </>
                        ) : (
                          <>
                            <button className="management-row-action" type="button" onClick={() => setEditingId(item.id)} disabled={busy} aria-label={`${copy.renamePrefix} ${item.name}`}>重命名</button>
                            <button className="management-row-action danger" type="button" onClick={() => onDelete([item.id], "items")} disabled={busy} aria-label={`${copy.deleteOnePrefix} ${item.name}`}>删除</button>
                          </>
                        )}
                      </div>
                    </div>
                  </div>
                );
              }) : <div className="management-empty">{copy.noMatchTitle}</div>}
            </div>
          </>
        ) : (
          <div className="management-empty">{copy.emptyTitle}</div>
        )}
      </section>
    </div>
  );
}

function colorForName(name: string) {
  const palette = ["#13a98d", "#e3a22a", "#8f9692", "#d88933", "#6f9ec8", "#c6769d", "#7e9d5b", "#a58d59"];
  let hash = 0;
  for (const char of name) {
    hash = (hash * 31 + char.charCodeAt(0)) % palette.length;
  }
  return palette[hash];
}
