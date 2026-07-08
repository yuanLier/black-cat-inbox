import { useMemo, useState, type CSSProperties } from "react";
import type { Note } from "../../modules/notes/noteTypes";
import type { TagWithCount, TopicWithCount } from "../../modules/organization/organizationApi";
import { Button } from "../ui/Button";
import { Icon } from "../ui/Icon";
import { EmptyState } from "../notes/EmptyState";
import { formatDateTime } from "../notes/noteFormat";

export type OrganizationKind = "tags" | "topics";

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
  const selectedName = props.selectedId ? props.items.find((item) => item.id === props.selectedId)?.name ?? copy.title : props.virtualLabel;
  const selectedCount = props.selectedId ? props.items.find((item) => item.id === props.selectedId)?.noteCount ?? props.notes.length : props.virtualCount;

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
            <RelatedNoteCard key={note.id} kind={kind} note={note} selected={selectedId === note.id} onSelect={onSelectNote} />
          ))
        ) : (
          <EmptyState title={emptyTitle} description={emptyDescription} />
        )}
      </div>
    </section>
  );
}

type RelatedNoteCardProps = {
  kind: OrganizationKind;
  note: Note;
  selected: boolean;
  onSelect: (note: Note) => void;
};

export function RelatedNoteCard({ kind, note, selected, onSelect }: RelatedNoteCardProps) {
  const secondary = kind === "tags"
    ? note.topic?.name ?? "未归类"
    : note.tags?.length ? note.tags.map((tag) => tag.name).join("、") : "未打标";

  return (
    <button className="related-note-card" type="button" data-selected={selected} onClick={() => onSelect(note)}>
      <p>{note.rawText}</p>
      <span className="related-note-meta">
        <span>{formatDateTime(note.createdAt)}</span>
        <span>{secondary}</span>
      </span>
    </button>
  );
}

type CatOrganizeDockProps = {
  note: Note | null;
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

type TopicPickerPopoverProps = {
  note: Note;
  topics: TopicWithCount[];
  onSetTopic: (note: Note, topicId: string | null) => void;
  onCreateAndSetTopic: (note: Note, name: string) => void;
};

export function TopicPickerPopover({ note, topics, onSetTopic, onCreateAndSetTopic }: TopicPickerPopoverProps) {
  const [newTopicName, setNewTopicName] = useState("");

  function createTopic() {
    if (!newTopicName.trim()) return;
    onCreateAndSetTopic(note, newTopicName);
    setNewTopicName("");
  }

  return (
    <div className="dock-org-row">
      <span className="dock-org-label">主题</span>
      <div className="dock-org-control">
        <select aria-label="选择主题" value={note.topic?.id ?? ""} onChange={(event) => onSetTopic(note, event.target.value || null)}>
          <option value="">未归类</option>
          {topics.map((topic) => (
            <option key={topic.id} value={topic.id}>{topic.name}</option>
          ))}
        </select>
        <input aria-label="新主题名" value={newTopicName} placeholder="新主题名" maxLength={24} onChange={(event) => setNewTopicName(event.target.value)} />
        <Button onClick={createTopic} disabled={!newTopicName.trim()}>新建主题</Button>
      </div>
    </div>
  );
}

type TagPickerPopoverProps = {
  note: Note;
  tags: TagWithCount[];
  onAddTag: (note: Note, tagId: string) => void;
  onRemoveTag: (note: Note, tagId: string) => void;
  onCreateAndAddTag: (note: Note, name: string) => void;
};

export function TagPickerPopover({ note, tags, onAddTag, onRemoveTag, onCreateAndAddTag }: TagPickerPopoverProps) {
  const [newTagName, setNewTagName] = useState("");
  const currentTagIds = useMemo(() => new Set((note.tags ?? []).map((tag) => tag.id)), [note.tags]);
  const availableTags = tags.filter((tag) => !currentTagIds.has(tag.id));
  const atLimit = (note.tags ?? []).length >= 6;

  function createTag() {
    if (!newTagName.trim() || atLimit) return;
    onCreateAndAddTag(note, newTagName);
    setNewTagName("");
  }

  return (
    <div className="dock-org-row">
      <span className="dock-org-label">标签</span>
      <div className="dock-tag-area">
        <div className="dock-chip-list">
          {(note.tags ?? []).length ? (note.tags ?? []).map((tag) => (
            <span className="dock-chip" key={tag.id}>
              {tag.name}
              <button type="button" aria-label={`移除标签 ${tag.name}`} onClick={() => onRemoveTag(note, tag.id)}>×</button>
            </span>
          )) : <span className="dock-empty-chip">未打标</span>}
        </div>
        <div className="dock-org-control">
          <select
            aria-label="添加标签"
            value=""
            disabled={atLimit || availableTags.length === 0}
            onChange={(event) => {
              if (event.target.value) onAddTag(note, event.target.value);
            }}
          >
            <option value="">{atLimit ? "最多 6 个标签" : "+ 添加标签"}</option>
            {availableTags.map((tag) => (
              <option key={tag.id} value={tag.id}>{tag.name}</option>
            ))}
          </select>
          <input aria-label="新标签名" value={newTagName} placeholder="新标签名" maxLength={24} disabled={atLimit} onChange={(event) => setNewTagName(event.target.value)} />
          <Button onClick={createTag} disabled={atLimit || !newTagName.trim()}>+ 添加标签</Button>
        </div>
      </div>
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
