import type { NoteFilter } from "../../modules/notes/noteTypes";
import { Icon } from "../ui/Icon";

export type SidebarView = NoteFilter | "tags" | "topics";

type NotesSidebarProps = {
  activeView: SidebarView;
  counts: Record<NoteFilter, number>;
  tagCount: number;
  topicCount: number;
  onFilterChange: (filter: NoteFilter) => void;
  onOpenTagWorkbench: () => void;
  onOpenTopicWorkbench: () => void;
};

const filters: Array<{ key: NoteFilter; label: string; icon: "box" | "clock" | "heart" | "trash" | "archive" }> = [
  { key: "all", label: "全部纸条", icon: "box" },
  { key: "today", label: "今天", icon: "clock" },
  { key: "week", label: "本周", icon: "archive" },
  { key: "favorite", label: "收藏", icon: "heart" },
  { key: "trash", label: "回收站", icon: "trash" }
];

const futureItems = ["待消化", "灵感回顾"];

export function NotesSidebar({ activeView, counts, tagCount, topicCount, onFilterChange, onOpenTagWorkbench, onOpenTopicWorkbench }: NotesSidebarProps) {
  return (
    <aside className="pane filter-pane">
      <div className="nav-section">
        <div className="nav-label">纸条箱</div>
        {filters.map((filter) => (
          <button key={filter.key} className="filter-btn" data-active={activeView === filter.key} type="button" onClick={() => onFilterChange(filter.key)}>
            <span>
              <Icon name={filter.icon} />
              {filter.label}
            </span>
            <span className="count">{counts[filter.key] ?? 0}</span>
          </button>
        ))}
      </div>

      <div className="nav-section">
        <div className="nav-label">整理</div>
        <button className="filter-btn" data-active={activeView === "tags"} type="button" onClick={onOpenTagWorkbench}>
          <span>
            <Icon name="tag" />
            标签
          </span>
          <span className="count">{tagCount}</span>
        </button>
        <button className="filter-btn" data-active={activeView === "topics"} type="button" onClick={onOpenTopicWorkbench}>
          <span>
            <Icon name="archive" />
            主题
          </span>
          <span className="count">{topicCount}</span>
        </button>
        {futureItems.map((item) => (
          <button key={item} className="filter-btn future" type="button" disabled>
            <span>{item}</span>
            <span className="count">稍后</span>
          </button>
        ))}
        <p className="future-note">灰色入口仅表示结构预留，当前不可用。</p>
      </div>
    </aside>
  );
}
