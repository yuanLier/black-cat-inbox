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

type TagWorkbenchState = {
  query: string;
  selectedTagId: string | null;
  untaggedCount: number;
  tags: TagWithCount[];
  onQueryChange: (query: string) => void;
  onSelectTag: (tagId: string | null) => void;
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
  tagWorkbench: TagWorkbenchState | null;
  onFilterChange: (filter: NoteFilter) => void;
  onOpenTagWorkbench: () => void;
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
  const tagWorkbench = props.tagWorkbench ? <TagWorkbenchPanel {...props.tagWorkbench} /> : null;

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
            onFilterChange={props.onFilterChange}
            onOpenTagWorkbench={props.onOpenTagWorkbench}
          />
          <NotesList
            title={props.listTitle}
            subtitle={props.listSubtitle}
            notes={props.notes}
            selectedId={props.selectedNote?.id ?? null}
            searchResults={props.searchResults}
            filter={props.filter}
            headerAddon={tagWorkbench}
            emptyCopy={props.tagWorkbench ? TAG_WORKBENCH_EMPTY_COPY : undefined}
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

function TagWorkbenchPanel({ query, selectedTagId, untaggedCount, tags, onQueryChange, onSelectTag }: TagWorkbenchState) {
  const cleanQuery = query.trim().toLowerCase();
  const showUntagged = !cleanQuery || "未打标".includes(cleanQuery);
  const visibleTags = tags.filter((tag) => tag.name.toLowerCase().includes(cleanQuery));

  return (
    <div className="tag-workbench" aria-label="标签工作台">
      <label className="workbench-search" htmlFor="tagWorkbenchSearch">
        <Icon name="search" />
        <input
          id="tagWorkbenchSearch"
          type="text"
          placeholder="搜索标签"
          autoComplete="off"
          value={query}
          onChange={(event) => onQueryChange(event.target.value)}
        />
      </label>

      <div className="workbench-items">
        {showUntagged ? (
          <button className="workbench-item" data-active={selectedTagId === null} type="button" onClick={() => onSelectTag(null)}>
            <span>未打标</span>
            <span className="count">{untaggedCount}</span>
          </button>
        ) : null}
        {visibleTags.map((tag) => (
          <button key={tag.id} className="workbench-item" data-active={selectedTagId === tag.id} type="button" onClick={() => onSelectTag(tag.id)}>
            <span>{tag.name}</span>
            <span className="count">{tag.noteCount}</span>
          </button>
        ))}
        {!showUntagged && visibleTags.length === 0 ? <p className="workbench-empty">没有匹配的标签</p> : null}
      </div>
    </div>
  );
}
