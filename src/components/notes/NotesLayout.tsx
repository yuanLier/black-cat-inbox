import type { Note, NoteFilter } from "../../modules/notes/noteTypes";
import type { TagWithCount, TopicWithCount } from "../../modules/organization/organizationApi";
import type { SearchResult } from "../../modules/search/searchTypes";
import { Button } from "../ui/Button";
import { Icon } from "../ui/Icon";
import { Kbd } from "../ui/Kbd";
import { NoteDetail } from "./NoteDetail";
import { NotesList } from "./NotesList";
import { NotesSidebar, type SidebarView } from "./NotesSidebar";
import appIconUrl from "../../assets/petbox-app-icon.svg";

type OrganizationWorkbenchState = {
  kind: "tags" | "topics";
  query: string;
  selectedId: string | null;
  virtualLabel: string;
  virtualCount: number;
  searchPlaceholder: string;
  items: Array<{ id: string; name: string; noteCount: number; createdAt?: string; updatedAt?: string }>;
  onQueryChange: (query: string) => void;
  onSelectItem: (id: string | null) => void;
  onManage: () => void;
};

type NotesLayoutProps = {
  activeView: SidebarView;
  filter: NoteFilter;
  query: string;
  notes: Note[];
  selectedNote: Note | null;
  searchResults: SearchResult[] | null;
  counts: Record<NoteFilter, number>;
  listTitle: string;
  listSubtitle: string;
  organizationWorkbench: OrganizationWorkbenchState | null;
  onFilterChange: (filter: NoteFilter) => void;
  onOpenTagWorkbench: () => void;
  onOpenTopicWorkbench: () => void;
  onQueryChange: (query: string) => void;
  onOpenCapture: () => void;
  onOpenSearch: () => void;
  onSelectNote: (note: Note) => void;
  onToggleFavorite: (note: Note) => void;
  onCopy: (note: Note) => void;
  onDelete: (note: Note) => void;
  onRestore: (note: Note) => void;
  onPurge: () => void;
  tags: TagWithCount[];
  topics: TopicWithCount[];
  onUpdateText: (note: Note, rawText: string) => void;
  onAddTag: (note: Note, tagId: string) => void;
  onRemoveTag: (note: Note, tagId: string) => void;
  onCreateAndAddTag: (note: Note, name: string) => void;
  onSetTopic: (note: Note, topicId: string | null) => void;
  onCreateAndSetTopic: (note: Note, name: string) => void;
};

export function NotesLayout(props: NotesLayoutProps) {
  const organizationWorkbench = props.organizationWorkbench ? <OrganizationWorkbenchPanel {...props.organizationWorkbench} /> : null;
  const workbenchEmptyCopy = props.organizationWorkbench?.kind === "topics" ? TOPIC_WORKBENCH_EMPTY_COPY : TAG_WORKBENCH_EMPTY_COPY;

  return (
    <section className="mac-window">
      <div className="titlebar" aria-label="窗口栏" data-tauri-drag-region>
        <div className="titlebar-drag-spacer" aria-hidden="true" data-tauri-drag-region />
        <div className="titlebar-center">黑猫纸条箱 · 本地纸条后台</div>
        <div className="sync-copy">本地数据库 · 可导出 Markdown</div>
      </div>

      <div className="app-frame">
        <header className="topbar">
          <div className="brand-lockup">
            <img className="brand-icon" src={appIconUrl} alt="" aria-hidden="true" />
            <div className="brand-title">
              <strong>黑猫纸条箱</strong>
              <span>喂得进，存得稳，找得到</span>
            </div>
          </div>

          <div className="searchbar">
            <label className="search-input-label" htmlFor="globalSearch">
              <Icon name="search" />
              <input
                id="globalSearch"
                type="text"
                placeholder="想找哪张纸条？猫猫帮你看看～"
                autoComplete="off"
                value={props.query}
                onChange={(event) => props.onQueryChange(event.target.value)}
                onFocus={props.onOpenSearch}
              />
            </label>
            {props.query ? (
              <button
                type="button"
                className="search-clear"
                aria-label="清空搜索"
                onMouseDown={(event) => {
                  event.preventDefault();
                  event.stopPropagation();
                }}
                onClick={(event) => {
                  event.preventDefault();
                  event.stopPropagation();
                  props.onQueryChange("");
                }}
              />
            ) : null}
            <Kbd>⌘⇧K</Kbd>
          </div>

          <div className="top-actions">
            <Button variant="primary" onClick={props.onOpenCapture} icon={<Icon name="plus" />}>新纸条</Button>
          </div>
        </header>

        <div className="workspace">
          <NotesSidebar
            activeView={props.activeView}
            counts={props.counts}
            tagCount={props.tags.length}
            topicCount={props.topics.length}
            onFilterChange={props.onFilterChange}
            onOpenTagWorkbench={props.onOpenTagWorkbench}
            onOpenTopicWorkbench={props.onOpenTopicWorkbench}
          />
          <NotesList
            title={props.listTitle}
            subtitle={props.listSubtitle}
            notes={props.notes}
            selectedId={props.selectedNote?.id ?? null}
            searchResults={props.searchResults}
            filter={props.filter}
            headerAddon={organizationWorkbench}
            emptyCopy={props.organizationWorkbench ? workbenchEmptyCopy : undefined}
            onSelect={props.onSelectNote}
          />
          <NoteDetail
            note={props.selectedNote}
            onToggleFavorite={props.onToggleFavorite}
            onCopy={props.onCopy}
            onDelete={props.onDelete}
            onRestore={props.onRestore}
            onPurge={props.onPurge}
            tags={props.tags}
            topics={props.topics}
            onUpdateText={props.onUpdateText}
            onAddTag={props.onAddTag}
            onRemoveTag={props.onRemoveTag}
            onCreateAndAddTag={props.onCreateAndAddTag}
            onSetTopic={props.onSetTopic}
            onCreateAndSetTopic={props.onCreateAndSetTopic}
          />
        </div>

        <div className="workspace-footer" aria-label="快捷键说明">
          <span><Kbd>⌘⇧I</Kbd> 喂猫猫</span>
          <span><Kbd>⌘⇧K</Kbd> 问猫猫</span>
        </div>
      </div>
    </section>
  );
}

const TAG_WORKBENCH_EMPTY_COPY = {
  title: "这里还没有纸条。",
  description: "换一个标签，或者在右侧给纸条重新整理。"
};

const TOPIC_WORKBENCH_EMPTY_COPY = {
  title: "这里还没有纸条。",
  description: "换一个主题，或者在右侧给纸条重新整理。"
};

function OrganizationWorkbenchPanel({
  kind,
  query,
  selectedId,
  virtualLabel,
  virtualCount,
  searchPlaceholder,
  items,
  onQueryChange,
  onSelectItem,
  onManage,
}: OrganizationWorkbenchState) {
  const cleanQuery = query.trim().toLowerCase();
  const showVirtualItem = !cleanQuery || virtualLabel.includes(cleanQuery);
  const visibleItems = items.filter((item) => item.name.toLowerCase().includes(cleanQuery));

  return (
    <div className="tag-workbench" aria-label={kind === "tags" ? "标签工作台" : "主题工作台"}>
      <div className="workbench-head">
        <label className="workbench-search" htmlFor={`${kind}WorkbenchSearch`}>
          <Icon name="search" />
          <input
            id={`${kind}WorkbenchSearch`}
            type="text"
            placeholder={searchPlaceholder}
            autoComplete="off"
            value={query}
            onChange={(event) => onQueryChange(event.target.value)}
          />
        </label>
        <Button aria-label={kind === "tags" ? "管理标签" : "管理主题"} onClick={onManage}>管理</Button>
      </div>

      <div className="workbench-items">
        {showVirtualItem ? (
          <button className="workbench-item" data-active={selectedId === null} type="button" onClick={() => onSelectItem(null)}>
            <span>{virtualLabel}</span>
            <span className="count">{virtualCount}</span>
          </button>
        ) : null}
        {visibleItems.map((item) => (
          <button key={item.id} className="workbench-item" data-active={selectedId === item.id} type="button" onClick={() => onSelectItem(item.id)}>
            <span>{item.name}</span>
            <span className="count">{item.noteCount}</span>
          </button>
        ))}
        {!showVirtualItem && visibleItems.length === 0 ? <p className="workbench-empty">没有匹配的{kind === "tags" ? "标签" : "主题"}</p> : null}
      </div>
    </div>
  );
}
