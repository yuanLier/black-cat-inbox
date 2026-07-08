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
  noMatchTitle: string;
  searchPlaceholder: string;
  renamePrefix: string;
  cancelRenamePrefix: string;
  selectPrefix: string;
  deleteOnePrefix: string;
  deleteLabel: string;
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
    deleteLabel: "删除选中标签",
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
    deleteLabel: "删除选中主题",
  },
};

export function OrganizationManagementDialog({ open, kind, items, busy, onClose, onRename, onDelete }: OrganizationManagementDialogProps) {
  const copy = KIND_COPY[kind];
  const [drafts, setDrafts] = useState<Record<string, string>>({});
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
  const emptyItemIds = useMemo(() => items.filter((item) => item.noteCount === 0).map((item) => item.id), [items]);

  useEffect(() => {
    if (!open) return;
    setDrafts(Object.fromEntries(items.map((item) => [item.id, item.name])));
    setSelectedIds([]);
    setQuery("");
    setEmptyOnly(false);
  }, [items, open, kind]);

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
  }

  function cancelRename(item: OrganizationItemWithCount) {
    setDrafts((current) => ({ ...current, [item.id]: item.name }));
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
            <div className="management-filterbar">
              <label className="management-search">
                <input
                  type="text"
                  placeholder={copy.searchPlaceholder}
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  disabled={busy}
                />
              </label>
              <label className="management-empty-toggle">
                <input
                  type="checkbox"
                  checked={emptyOnly}
                  onChange={(event) => setEmptyOnly(event.target.checked)}
                  disabled={busy}
                />
                只看空项
              </label>
            </div>

            <div className="management-toolbar">
              <Button variant="ghost" onClick={selectAll} disabled={busy || visibleItems.length === 0 || selectedIds.length === visibleItems.length}>全选</Button>
              <Button variant="ghost" onClick={clearSelection} disabled={busy || selectedIds.length === 0}>清除选择</Button>
              <Button onClick={() => onDelete(emptyItemIds)} disabled={busy || emptyItemIds.length === 0}>清理空项</Button>
              <Button variant="danger" onClick={() => onDelete(selectedIds)} disabled={busy || selectedIds.length === 0}>
                {busy ? "处理中…" : copy.deleteLabel}
              </Button>
            </div>

            <div className="management-list">
              {visibleItems.length ? visibleItems.map((item) => {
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
                    <Button variant="ghost" onClick={() => cancelRename(item)} disabled={busy || draft === item.name}>
                      {copy.cancelRenamePrefix} {item.name}
                    </Button>
                    <Button variant="danger" onClick={() => onDelete([item.id])} disabled={busy}>
                      {copy.deleteOnePrefix} {item.name}
                    </Button>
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
