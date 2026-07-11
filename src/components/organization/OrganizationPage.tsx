import { useMemo, type CSSProperties } from "react";
import type { Note } from "../../modules/notes/noteTypes";
import type { TagWithCount, TopicWithCount } from "../../modules/organization/organizationApi";
import { Button } from "../ui/Button";
import { EmptyState } from "../notes/EmptyState";
import { formatDateTime } from "../notes/noteFormat";
import { TagPickerPopover, TopicPickerPopover } from "./OrganizationPickers";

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
  onAddTag: (note: Note, tagId: string) => Promise<boolean>;
  onRemoveTag: (note: Note, tagId: string) => Promise<boolean>;
  onCreateAndAddTag: (note: Note, name: string) => Promise<boolean>;
  onSetTopic: (note: Note, topicId: string | null) => Promise<boolean>;
  onCreateAndSetTopic: (note: Note, name: string) => Promise<boolean>;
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

  return (
    <>
      <OrganizationIndexPane
        {...props}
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
        notes={props.notes}
        selectedId={props.selectedNote?.id ?? null}
        emptyTitle={copy.emptyNotesTitle}
        emptyDescription={copy.emptyNotesDescription}
        onSelectNote={props.onSelectNote}
      />
    </>
  );
}

type OrganizationIndexPaneProps = OrganizationPageProps & {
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
  const canCreateItem = Boolean(cleanQuery)
    && normalizeOrganizationName(virtualLabel) !== normalizeOrganizationName(cleanQuery)
    && !items.some((item) => normalizeOrganizationName(item.name) === normalizeOrganizationName(cleanQuery));

  function createItemFromQuery() {
    if (!canCreateItem) return;
    onCreateItem(cleanQuery);
  }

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
            onKeyDown={(event) => {
              if (event.key === "Enter") createItemFromQuery();
            }}
          />
        </label>
        <Button onClick={createItemFromQuery} disabled={!canCreateItem}>{createLabel}</Button>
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
  notes: Note[];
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
          notes.map((note) => (
            <RelatedNoteCard key={note.id} note={note} selected={selectedId === note.id} onSelect={onSelectNote} />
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
  selected: boolean;
  onSelect: (note: Note) => void;
};

export function RelatedNoteCard({ note, selected, onSelect }: RelatedNoteCardProps) {
  const organizationSummary = formatRelatedNoteOrganizationSummary(note);

  return (
    <button className="related-note-card" type="button" data-selected={selected} onClick={() => onSelect(note)}>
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
  tags: TagWithCount[];
  topics: TopicWithCount[];
  onAddTag: (note: Note, tagId: string) => Promise<boolean>;
  onRemoveTag: (note: Note, tagId: string) => Promise<boolean>;
  onCreateAndAddTag: (note: Note, name: string) => Promise<boolean>;
  onSetTopic: (note: Note, topicId: string | null) => Promise<boolean>;
  onCreateAndSetTopic: (note: Note, name: string) => Promise<boolean>;
};

export function CatOrganizeDock({
  note,
  tags,
  topics,
  onAddTag,
  onRemoveTag,
  onCreateAndAddTag,
  onSetTopic,
  onCreateAndSetTopic,
}: CatOrganizeDockProps) {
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
          <TopicPickerPopover note={note} topics={topics} onSetTopic={onSetTopic} onCreateAndSetTopic={onCreateAndSetTopic} />
          <TagPickerPopover note={note} tags={tags} onAddTag={onAddTag} onRemoveTag={onRemoveTag} onCreateAndAddTag={onCreateAndAddTag} />
        </div>
      ) : (
        <p className="cat-organize-empty">选择一张纸条后，可以在这里设置主题和标签。</p>
      )}
    </section>
  );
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
