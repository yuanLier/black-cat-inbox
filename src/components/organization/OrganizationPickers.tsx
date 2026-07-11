import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import type { Note } from "../../modules/notes/noteTypes";
import type { TagWithCount, TopicWithCount } from "../../modules/organization/organizationApi";

type TopicPickerPopoverProps = {
  note: Note;
  topics: TopicWithCount[];
  onSetTopic: (note: Note, topicId: string | null) => Promise<boolean>;
  onCreateAndSetTopic: (note: Note, name: string) => Promise<boolean>;
};

export function TopicPickerPopover({ note, topics, onSetTopic, onCreateAndSetTopic }: TopicPickerPopoverProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [busy, setBusy] = useState(false);
  const { anchorRef, popoverStyle } = useDockPopoverPosition(open, { alignOffset: 0, width: 244 });
  const popoverRef = useRef<HTMLDivElement | null>(null);
  const cleanQuery = query.trim();
  const normalizedQuery = normalizeOrganizationName(cleanQuery);
  const visibleTopics = useMemo(() => {
    const allTopics = [{ id: "", name: "未归类", noteCount: 0 }, ...topics];
    if (!normalizedQuery) return allTopics;
    return allTopics.filter((topic) => normalizeOrganizationName(topic.name).includes(normalizedQuery));
  }, [normalizedQuery, topics]);
  const canCreate = Boolean(cleanQuery) && !topics.some((topic) => normalizeOrganizationName(topic.name) === normalizedQuery) && normalizeOrganizationName("未归类") !== normalizedQuery;
  const closePopover = () => {
    if (busy) return;
    setQuery("");
    setOpen(false);
  };

  useDismissableDockPopover(open, closePopover, anchorRef, popoverRef);

  async function createTopic() {
    if (!canCreate || busy) return;
    setBusy(true);
    const succeeded = await onCreateAndSetTopic(note, cleanQuery);
    setBusy(false);
    if (succeeded) {
      setQuery("");
      setOpen(false);
    }
  }

  async function selectTopic(topicId: string | null) {
    if (busy) return;
    setBusy(true);
    const succeeded = await onSetTopic(note, topicId);
    setBusy(false);
    if (succeeded) {
      setQuery("");
      setOpen(false);
    }
  }

  return (
    <div className="dock-org-row">
      <span className="dock-org-label">主题</span>
      <div className="dock-picker-wrap">
        <button ref={anchorRef} className="dock-topic-chip" type="button" aria-expanded={open} aria-label="选择主题" disabled={busy} onClick={() => setOpen((current) => !current)}>
          {note.topic?.name ?? "未归类"}
          <span aria-hidden="true">⌄</span>
        </button>
        {open ? createPortal((
          <div ref={popoverRef} className="dock-popover dock-topic-popover" role="dialog" aria-label="选择主题" style={popoverStyle}>
            <input
              autoFocus
              aria-label="搜索或输入主题名"
              placeholder="搜索或输入主题名"
              value={query}
              disabled={busy}
              onChange={(event) => setQuery(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter" && canCreate) void createTopic();
              }}
            />
            <div className="dock-popover-list">
              {visibleTopics.map((topic) => {
                const selected = (note.topic?.id ?? "") === topic.id;
                return (
                  <button key={topic.id || "unclassified"} className="dock-popover-row" type="button" disabled={busy} data-active={selected} onClick={() => void selectTopic(topic.id || null)}>
                    <span>{topic.name}</span>
                    {selected ? <span className="dock-popover-status">当前</span> : null}
                  </button>
                );
              })}
              {canCreate ? (
                <button className="dock-popover-row dock-create-row" type="button" disabled={busy} onClick={() => void createTopic()}>
                  + 创建主题「{cleanQuery}」
                </button>
              ) : null}
              {!visibleTopics.length && !canCreate ? <p className="dock-popover-empty">没有匹配主题。</p> : null}
            </div>
          </div>
        ), document.body) : null}
      </div>
    </div>
  );
}

type TagPickerPopoverProps = {
  note: Note;
  tags: TagWithCount[];
  onAddTag: (note: Note, tagId: string) => Promise<boolean>;
  onRemoveTag: (note: Note, tagId: string) => Promise<boolean>;
  onCreateAndAddTag: (note: Note, name: string) => Promise<boolean>;
};

export function TagPickerPopover({ note, tags, onAddTag, onRemoveTag, onCreateAndAddTag }: TagPickerPopoverProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [busy, setBusy] = useState(false);
  const { anchorRef, popoverStyle } = useDockPopoverPosition(open, { alignOffset: -84, width: 260 });
  const popoverRef = useRef<HTMLDivElement | null>(null);
  const currentTagIds = useMemo(() => new Set((note.tags ?? []).map((tag) => tag.id)), [note.tags]);
  const atLimit = (note.tags ?? []).length >= 6;
  const cleanQuery = query.trim();
  const normalizedQuery = normalizeOrganizationName(cleanQuery);
  const visibleTags = useMemo(() => {
    if (!normalizedQuery) return tags;
    return tags.filter((tag) => normalizeOrganizationName(tag.name).includes(normalizedQuery));
  }, [normalizedQuery, tags]);
  const canCreate = Boolean(cleanQuery) && !atLimit && !tags.some((tag) => normalizeOrganizationName(tag.name) === normalizedQuery);
  const closePopover = () => {
    if (busy) return;
    setQuery("");
    setOpen(false);
  };

  useDismissableDockPopover(open, closePopover, anchorRef, popoverRef);

  async function createTag() {
    if (!canCreate || busy) return;
    setBusy(true);
    const succeeded = await onCreateAndAddTag(note, cleanQuery);
    setBusy(false);
    if (succeeded) {
      setQuery("");
      setOpen(false);
    }
  }

  async function addTag(tagId: string) {
    if (busy) return;
    setBusy(true);
    const succeeded = await onAddTag(note, tagId);
    setBusy(false);
    if (succeeded) {
      setQuery("");
      setOpen(false);
    }
  }

  return (
    <div className="dock-org-row">
      <span className="dock-org-label">标签</span>
      <div className="dock-tag-area">
        <div className="dock-chip-list">
          {(note.tags ?? []).length ? (note.tags ?? []).map((tag) => (
            <span className="dock-chip" key={tag.id}>
              {tag.name}
              <button type="button" aria-label={`移除标签 ${tag.name}`} onClick={() => void onRemoveTag(note, tag.id)}>×</button>
            </span>
          )) : <span className="dock-empty-chip">未打标</span>}
          {atLimit ? (
            <span className="dock-limit-chip">最多 6 个标签</span>
          ) : (
            <div className="dock-picker-wrap">
              <button ref={anchorRef} className="dock-add-tag" type="button" aria-expanded={open} disabled={busy} onClick={() => setOpen((current) => !current)}>
                + 添加标签
              </button>
              {open ? createPortal((
                <div ref={popoverRef} className="dock-popover dock-tag-popover" role="dialog" aria-label="添加标签" style={popoverStyle}>
                  <input
                    autoFocus
                    aria-label="搜索或输入标签名"
                    placeholder="搜索或输入标签名"
                    value={query}
                    disabled={busy}
                    onChange={(event) => setQuery(event.target.value)}
                    onKeyDown={(event) => {
                      if (event.key === "Enter" && canCreate) void createTag();
                    }}
                  />
                  <div className="dock-popover-list">
                    {visibleTags.map((tag) => {
                      const added = currentTagIds.has(tag.id);
                      return (
                        <button key={tag.id} className="dock-popover-row" type="button" disabled={added || busy} onClick={() => void addTag(tag.id)}>
                          <span>{tag.name}</span>
                          <span className="dock-popover-status">{added ? "已添加" : `${tag.noteCount} 张`}</span>
                        </button>
                      );
                    })}
                    {canCreate ? (
                      <button className="dock-popover-row dock-create-row" type="button" disabled={busy} onClick={() => void createTag()}>
                        + 创建标签「{cleanQuery}」
                      </button>
                    ) : null}
                    {!visibleTags.length && !canCreate ? <p className="dock-popover-empty">没有匹配标签。</p> : null}
                  </div>
                </div>
              ), document.body) : null}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function useDockPopoverPosition(open: boolean, { alignOffset, width }: { alignOffset: number; width: number }) {
  const anchorRef = useRef<HTMLButtonElement | null>(null);
  const [popoverStyle, setPopoverStyle] = useState<CSSProperties>({ visibility: "hidden" });

  useLayoutEffect(() => {
    if (!open || !anchorRef.current) return;

    const rect = anchorRef.current.getBoundingClientRect();
    const viewportWidth = window.innerWidth || document.documentElement.clientWidth || 1024;
    const left = clamp(rect.left + alignOffset, 16, Math.max(16, viewportWidth - width - 16));
    const top = Math.max(16, rect.top - 8);

    setPopoverStyle({
      position: "fixed",
      left,
      top,
      right: "auto",
      bottom: "auto",
      width,
      transform: "translateY(-100%)",
      visibility: "visible",
    });
  }, [alignOffset, open, width]);

  return { anchorRef, popoverStyle };
}

function useDismissableDockPopover(
  open: boolean,
  onClose: () => void,
  anchorRef: { current: HTMLElement | null },
  popoverRef: { current: HTMLElement | null },
) {
  useEffect(() => {
    if (!open) return;

    function handlePointerDown(event: PointerEvent) {
      const target = event.target;
      if (!(target instanceof Node)) return;
      if (anchorRef.current?.contains(target) || popoverRef.current?.contains(target)) return;
      onClose();
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
    }

    document.addEventListener("pointerdown", handlePointerDown, true);
    document.addEventListener("keydown", handleKeyDown, true);

    return () => {
      document.removeEventListener("pointerdown", handlePointerDown, true);
      document.removeEventListener("keydown", handleKeyDown, true);
    };
  }, [anchorRef, onClose, open, popoverRef]);
}

function clamp(value: number, min: number, max: number) {
  return Math.min(Math.max(value, min), max);
}

function normalizeOrganizationName(value: string) {
  return value.trim().replace(/\s+/g, "").toLowerCase();
}
