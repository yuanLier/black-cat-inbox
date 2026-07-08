import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import type { Note } from "../../modules/notes/noteTypes";
import type { TagWithCount, TopicWithCount } from "../../modules/organization/organizationApi";
import { Button } from "../ui/Button";
import { Icon } from "../ui/Icon";
import { EmptyState } from "../notes/EmptyState";
import { formatDateTime } from "../notes/noteFormat";

export type OrganizationKind = "tags" | "topics";

const RELATED_NOTE_ORGANIZATION_SUMMARY_LIMIT = 80;

export type OrganizationPageProps = {
  kind: OrganizationKind;
  query: string;
  selectedId: string | null;
  virtualLabel: string;
  virtualCount: number;
  items: Array<{ id: string; name: string; noteCount: number; createdAt?: string; updatedAt?: string }>;
  notes: Note[];
  selectedNote: Note | null;
  tags: TagWithCount[];
  topics: TopicWithCount[];
  onQueryChange: (query: string) => void;
  onCreateItem: (name: string) => void;
  onSelectItem: (id: string | null) => void;
  onManage: () => void;
  onSelectNote: (note: Note) => void;
  onAddTag: (note: Note, tagId: string) => void;
  onRemoveTag: (note: Note, tagId: string) => void;
  onCreateAndAddTag: (note: Note, name: string) => void;
  onSetTopic: (note: Note, topicId: string | null) => void;
  onCreateAndSetTopic: (note: Note, name: string) => void;
};

const COPY = {
  tags: {
    title: "标签",
    subtitle: "按标签查看纸条",
    searchPlaceholder: "搜索或输入标签名",
    createLabel: "新建标签",
    manageLabel: "管理标签",
    emptyCatalog: "没有匹配标签，可以直接新建。",
    emptyNotesTitle: "这个标签下还没有纸条。",
    emptyNotesDescription: "换个标签看看，或者先在普通详情页给纸条贴上这个标签。",
  },
  topics: {
    title: "主题",
    subtitle: "按主题归置纸条",
    searchPlaceholder: "搜索或输入主题名",
    createLabel: "新建主题",
    manageLabel: "管理主题",
    emptyCatalog: "没有匹配主题，可以直接新建。",
    emptyNotesTitle: "这个主题下还没有纸条。",
    emptyNotesDescription: "换个主题看看，或者先在普通详情页把纸条归到这个主题。",
  },
} satisfies Record<OrganizationKind, {
  title: string;
  subtitle: string;
  searchPlaceholder: string;
  createLabel: string;
  manageLabel: string;
  emptyCatalog: string;
  emptyNotesTitle: string;
  emptyNotesDescription: string;
}>;

export function OrganizationPage(props: OrganizationPageProps) {
  const copy = COPY[props.kind];
  const selectedItem = props.selectedId ? props.items.find((item) => item.id === props.selectedId) ?? null : null;
  const selectedName = props.selectedId ? selectedItem?.name ?? copy.title : props.virtualLabel;
  const selectedCount = props.selectedId ? selectedItem?.noteCount ?? props.notes.length : props.virtualCount;
  const organizationContext = { kind: props.kind, id: props.selectedId, name: selectedName };
  const contextualNotes = useMemo(
    () => props.notes.map((note) => ({ displayNote: withOrganizationContext(note, organizationContext), sourceNote: note })),
    [organizationContext.id, organizationContext.kind, organizationContext.name, props.notes],
  );
  const contextualSelectedNote = useMemo(
    () => props.selectedNote ? withOrganizationContext(props.selectedNote, organizationContext) : null,
    [organizationContext.id, organizationContext.kind, organizationContext.name, props.selectedNote],
  );

  return (
    <>
      <OrganizationIndexPane
        {...props}
        selectedNote={contextualSelectedNote}
        sourceSelectedNote={props.selectedNote}
        title={copy.title}
        subtitle={copy.subtitle}
        searchPlaceholder={copy.searchPlaceholder}
        createLabel={copy.createLabel}
        manageLabel={copy.manageLabel}
        emptyCatalog={copy.emptyCatalog}
      />
      <OrganizationRelatedNotesPane
        kind={props.kind}
        title={`${selectedName} · ${selectedCount} 张纸条`}
        notes={contextualNotes}
        selectedId={contextualSelectedNote?.id ?? null}
        emptyTitle={copy.emptyNotesTitle}
        emptyDescription={copy.emptyNotesDescription}
        onSelectNote={props.onSelectNote}
      />
    </>
  );
}

type OrganizationIndexPaneProps = OrganizationPageProps & {
  sourceSelectedNote: Note | null;
  title: string;
  subtitle: string;
  searchPlaceholder: string;
  createLabel: string;
  manageLabel: string;
  emptyCatalog: string;
};

export function OrganizationIndexPane({
  kind,
  title,
  subtitle,
  query,
  selectedId,
  virtualLabel,
  virtualCount,
  searchPlaceholder,
  createLabel,
  manageLabel,
  emptyCatalog,
  items,
  selectedNote,
  sourceSelectedNote,
  tags,
  topics,
  onQueryChange,
  onCreateItem,
  onSelectItem,
  onManage,
  onAddTag,
  onRemoveTag,
  onCreateAndAddTag,
  onSetTopic,
  onCreateAndSetTopic,
}: OrganizationIndexPaneProps) {
  const cleanQuery = query.trim();
  const visibleItems = useMemo(() => {
    const normalized = cleanQuery.toLowerCase();
    return normalized ? items.filter((item) => item.name.toLowerCase().includes(normalized)) : items;
  }, [cleanQuery, items]);
  const showVirtualItem = !cleanQuery || virtualLabel.toLowerCase().includes(cleanQuery.toLowerCase());

  return (
    <section className="pane organization-index-pane" aria-label={kind === "tags" ? "标签整理工作台" : "主题整理工作台"}>
      <div className="organization-index-head">
        <div>
          <h2>{title}</h2>
          <p>{subtitle}</p>
        </div>
        <span className="sort-copy">整理工作台</span>
      </div>

      <div className="organization-tools">
        <label className="organization-search" htmlFor={`${kind}OrganizationSearch`}>
          <input
            id={`${kind}OrganizationSearch`}
            type="text"
            placeholder={searchPlaceholder}
            autoComplete="off"
            value={query}
            onChange={(event) => onQueryChange(event.target.value)}
          />
        </label>
        <Button onClick={() => onCreateItem(cleanQuery)}>{createLabel}</Button>
        <Button onClick={onManage}>{manageLabel}</Button>
      </div>

      <div className="organization-scroll">
        <OrganizationList
          kind={kind}
          selectedId={selectedId}
          virtualLabel={virtualLabel}
          virtualCount={virtualCount}
          showVirtualItem={showVirtualItem}
          items={visibleItems}
          emptyCopy={emptyCatalog}
          onSelectItem={onSelectItem}
        />
      </div>

      <CatOrganizeDock
        note={selectedNote}
        sourceNote={sourceSelectedNote}
        tags={tags}
        topics={topics}
        onAddTag={onAddTag}
        onRemoveTag={onRemoveTag}
        onCreateAndAddTag={onCreateAndAddTag}
        onSetTopic={onSetTopic}
        onCreateAndSetTopic={onCreateAndSetTopic}
      />
    </section>
  );
}

type OrganizationListProps = {
  kind: OrganizationKind;
  selectedId: string | null;
  virtualLabel: string;
  virtualCount: number;
  showVirtualItem: boolean;
  items: OrganizationPageProps["items"];
  emptyCopy: string;
  onSelectItem: (id: string | null) => void;
};

export function OrganizationList({ kind, selectedId, virtualLabel, virtualCount, showVirtualItem, items, emptyCopy, onSelectItem }: OrganizationListProps) {
  return (
    <div className="organization-list" aria-label={kind === "tags" ? "标签列表" : "主题列表"}>
      {showVirtualItem ? (
        <OrganizationRow name={virtualLabel} count={virtualCount} selected={selectedId === null} tone="virtual" onSelect={() => onSelectItem(null)} />
      ) : null}
      {items.map((item) => (
        <OrganizationRow key={item.id} name={item.name} count={item.noteCount} selected={selectedId === item.id} tone={item.name} onSelect={() => onSelectItem(item.id)} />
      ))}
      {!showVirtualItem && items.length === 0 ? <div className="organization-empty-row">{emptyCopy}</div> : null}
    </div>
  );
}

type OrganizationRowProps = {
  name: string;
  count: number;
  selected: boolean;
  tone: string;
  onSelect: () => void;
};

export function OrganizationRow({ name, count, selected, tone, onSelect }: OrganizationRowProps) {
  return (
    <button className="organization-list-row" type="button" data-selected={selected} onClick={onSelect}>
      <span className="organization-main">
        <i className="color-dot" style={{ "--dot-color": colorForName(tone) } as CSSProperties} aria-hidden="true" />
        <span>{name}</span>
      </span>
      <span className="count">{count}</span>
    </button>
  );
}

type OrganizationRelatedNotesPaneProps = {
  kind: OrganizationKind;
  title: string;
  notes: Array<{ displayNote: Note; sourceNote: Note }>;
  selectedId: string | null;
  emptyTitle: string;
  emptyDescription: string;
  onSelectNote: (note: Note) => void;
};

export function OrganizationRelatedNotesPane({ kind, title, notes, selectedId, emptyTitle, emptyDescription, onSelectNote }: OrganizationRelatedNotesPaneProps) {
  return (
    <section className="pane organization-related-pane" aria-label={kind === "tags" ? "当前标签下的纸条" : "当前主题下的纸条"}>
      <div className="organization-related-head">
        <div>
          <h2>{title}</h2>
          <p>最近优先</p>
        </div>
      </div>
      <div className="related-note-list">
        {notes.length ? (
          notes.map(({ displayNote, sourceNote }) => (
            <RelatedNoteCard key={sourceNote.id} note={displayNote} sourceNote={sourceNote} selected={selectedId === sourceNote.id} onSelect={onSelectNote} />
          ))
        ) : (
          <EmptyState title={emptyTitle} description={emptyDescription} />
        )}
      </div>
    </section>
  );
}

type RelatedNoteCardProps = {
  note: Note;
  sourceNote: Note;
  selected: boolean;
  onSelect: (note: Note) => void;
};

export function RelatedNoteCard({ note, sourceNote, selected, onSelect }: RelatedNoteCardProps) {
  const organizationSummary = formatRelatedNoteOrganizationSummary(note);

  return (
    <button className="related-note-card" type="button" data-selected={selected} onClick={() => onSelect(sourceNote)}>
      <p>{note.rawText}</p>
      <span className="related-note-meta">
        <span>{formatDateTime(note.createdAt)}</span>
        <span title={organizationSummary.full}>{organizationSummary.display}</span>
      </span>
    </button>
  );
}

type CatOrganizeDockProps = {
  note: Note | null;
  sourceNote: Note | null;
  tags: TagWithCount[];
  topics: TopicWithCount[];
  onAddTag: (note: Note, tagId: string) => void;
  onRemoveTag: (note: Note, tagId: string) => void;
  onCreateAndAddTag: (note: Note, name: string) => void;
  onSetTopic: (note: Note, topicId: string | null) => void;
  onCreateAndSetTopic: (note: Note, name: string) => void;
};

export function CatOrganizeDock({
  note,
  sourceNote,
  tags,
  topics,
  onAddTag,
  onRemoveTag,
  onCreateAndAddTag,
  onSetTopic,
  onCreateAndSetTopic,
}: CatOrganizeDockProps) {
  const actionNote = sourceNote ?? note;

  return (
    <section className="cat-organize-dock" aria-label="猫猫整理 Dock">
      <svg className="dock-ears" viewBox="0 0 340 70" aria-hidden="true">
        <path className="ear-fill" d="M42 66 C52 51 67 34 88 22 C109 34 122 51 132 66" />
        <path className="ear-fill" d="M208 66 C218 51 233 34 254 22 C275 34 288 51 298 66" />
        <path className="ear-line" d="M68 55 C75 45 82 38 88 34 C96 39 102 47 108 55" />
        <path className="ear-line" d="M234 55 C241 45 248 38 254 34 C262 39 268 47 274 55" />
      </svg>
      <div className="cat-organize-head">
        <h3>整理这张纸条</h3>
      </div>
      {note ? (
        <div className="cat-organize-controls">
          <TopicPickerPopover note={note} actionNote={actionNote ?? note} topics={topics} onSetTopic={onSetTopic} onCreateAndSetTopic={onCreateAndSetTopic} />
          <TagPickerPopover note={note} actionNote={actionNote ?? note} tags={tags} onAddTag={onAddTag} onRemoveTag={onRemoveTag} onCreateAndAddTag={onCreateAndAddTag} />
        </div>
      ) : (
        <p className="cat-organize-empty">选择一张纸条后，可以在这里设置主题和标签。</p>
      )}
    </section>
  );
}

type TopicPickerPopoverProps = {
  note: Note;
  actionNote: Note;
  topics: TopicWithCount[];
  onSetTopic: (note: Note, topicId: string | null) => void;
  onCreateAndSetTopic: (note: Note, name: string) => void;
};

export function TopicPickerPopover({ note, actionNote, topics, onSetTopic, onCreateAndSetTopic }: TopicPickerPopoverProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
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
    setQuery("");
    setOpen(false);
  };

  useDismissableDockPopover(open, closePopover, anchorRef, popoverRef);

  function createTopic() {
    if (!canCreate) return;
    onCreateAndSetTopic(actionNote, cleanQuery);
    closePopover();
  }

  function selectTopic(topicId: string | null) {
    onSetTopic(actionNote, topicId);
    closePopover();
  }

  return (
    <div className="dock-org-row">
      <span className="dock-org-label">主题</span>
      <div className="dock-picker-wrap">
        <button ref={anchorRef} className="dock-topic-chip" type="button" aria-expanded={open} aria-label="选择主题" onClick={() => setOpen((current) => !current)}>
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
              onChange={(event) => setQuery(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter" && canCreate) createTopic();
              }}
            />
            <div className="dock-popover-list">
              {visibleTopics.map((topic) => {
                const selected = (note.topic?.id ?? "") === topic.id;
                return (
                  <button key={topic.id || "unclassified"} className="dock-popover-row" type="button" data-active={selected} onClick={() => selectTopic(topic.id || null)}>
                    <span>{topic.name}</span>
                    {selected ? <span className="dock-popover-status">当前</span> : null}
                  </button>
                );
              })}
              {canCreate ? (
                <button className="dock-popover-row dock-create-row" type="button" onClick={createTopic}>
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
  actionNote: Note;
  tags: TagWithCount[];
  onAddTag: (note: Note, tagId: string) => void;
  onRemoveTag: (note: Note, tagId: string) => void;
  onCreateAndAddTag: (note: Note, name: string) => void;
};

export function TagPickerPopover({ note, actionNote, tags, onAddTag, onRemoveTag, onCreateAndAddTag }: TagPickerPopoverProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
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
    setQuery("");
    setOpen(false);
  };

  useDismissableDockPopover(open, closePopover, anchorRef, popoverRef);

  function createTag() {
    if (!canCreate) return;
    onCreateAndAddTag(actionNote, cleanQuery);
    closePopover();
  }

  function addTag(tagId: string) {
    onAddTag(actionNote, tagId);
    closePopover();
  }

  return (
    <div className="dock-org-row">
      <span className="dock-org-label">标签</span>
      <div className="dock-tag-area">
        <div className="dock-chip-list">
          {(note.tags ?? []).length ? (note.tags ?? []).map((tag) => (
            <span className="dock-chip" key={tag.id}>
              {tag.name}
              <button type="button" aria-label={`移除标签 ${tag.name}`} onClick={() => onRemoveTag(actionNote, tag.id)}>×</button>
            </span>
          )) : <span className="dock-empty-chip">未打标</span>}
          {atLimit ? (
            <span className="dock-limit-chip">最多 6 个标签</span>
          ) : (
            <div className="dock-picker-wrap">
              <button ref={anchorRef} className="dock-add-tag" type="button" aria-expanded={open} onClick={() => setOpen((current) => !current)}>
                + 添加标签
              </button>
              {open ? createPortal((
                <div ref={popoverRef} className="dock-popover dock-tag-popover" role="dialog" aria-label="添加标签" style={popoverStyle}>
                  <input
                    autoFocus
                    aria-label="搜索或输入标签名"
                    placeholder="搜索或输入标签名"
                    value={query}
                    onChange={(event) => setQuery(event.target.value)}
                    onKeyDown={(event) => {
                      if (event.key === "Enter" && canCreate) createTag();
                    }}
                  />
                  <div className="dock-popover-list">
                    {visibleTags.map((tag) => {
                      const added = currentTagIds.has(tag.id);
                      return (
                        <button key={tag.id} className="dock-popover-row" type="button" disabled={added} onClick={() => addTag(tag.id)}>
                          <span>{tag.name}</span>
                          <span className="dock-popover-status">{added ? "已添加" : `${tag.noteCount} 张`}</span>
                        </button>
                      );
                    })}
                    {canCreate ? (
                      <button className="dock-popover-row dock-create-row" type="button" onClick={createTag}>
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

type OrganizationContext = {
  kind: OrganizationKind;
  id: string | null;
  name: string;
};

function withOrganizationContext(note: Note, context: OrganizationContext): Note {
  if (context.kind === "tags") {
    if (!context.id) return { ...note, tags: [] };
    const tags = note.tags ?? [];
    if (tags.some((tag) => tag.id === context.id)) return note;
    return { ...note, tags: [...tags, { id: context.id, name: context.name }] };
  }

  if (!context.id) return { ...note, topic: null };
  if (note.topic?.id === context.id && note.topic.name === context.name) return note;
  return { ...note, topic: { id: context.id, name: context.name } };
}

function formatRelatedNoteOrganizationSummary(note: Note) {
  const topicName = note.topic?.name ?? "未归类";
  const tagNames = note.tags?.length ? note.tags.map((tag) => tag.name).join(" | ") : "未打标";
  const full = `${topicName} · ${tagNames}`;

  return {
    full,
    display: truncateOrganizationSummary(full),
  };
}

function truncateOrganizationSummary(value: string) {
  const characters = Array.from(value);
  if (characters.length <= RELATED_NOTE_ORGANIZATION_SUMMARY_LIMIT) return value;
  return `${characters.slice(0, RELATED_NOTE_ORGANIZATION_SUMMARY_LIMIT - 3).join("").trimEnd()}...`;
}

function clamp(value: number, min: number, max: number) {
  return Math.min(Math.max(value, min), max);
}

function normalizeOrganizationName(value: string) {
  return value.trim().replace(/\s+/g, "").toLowerCase();
}

function colorForName(name: string) {
  const palette = ["#13a98d", "#e3a22a", "#8f9692", "#d88933", "#6f9ec8", "#c6769d", "#7e9d5b", "#a58d59"];
  let hash = 0;
  for (const char of name) {
    hash = (hash * 31 + char.charCodeAt(0)) % palette.length;
  }
  return palette[hash];
}
