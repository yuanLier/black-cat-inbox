import type { Note } from "../../modules/notes/noteTypes";
import { Button } from "../ui/Button";
import { Icon } from "../ui/Icon";
import { EmptyState } from "./EmptyState";
import { formatFullDateTime, sourceLabel } from "./noteFormat";

type NoteDetailProps = {
  note: Note | null;
  onToggleFavorite: (note: Note) => void;
  onCopy: (note: Note) => void;
  onDelete: (note: Note) => void;
  onRestore: (note: Note) => void;
  onPurge: () => void;
};

export function NoteDetail({ note, onToggleFavorite, onCopy, onDelete, onRestore, onPurge }: NoteDetailProps) {
  return (
    <section className="pane detail">
      <div className="detail-head">
        <div className="detail-title">
          <h2>纸条详情</h2>
          <p>{note ? "完整原文和本地状态" : "点击左侧纸条查看完整原文"}</p>
        </div>
        {note ? (
          <div className="detail-actions">
            {note.isDeleted ? (
              <>
                <Button onClick={() => onRestore(note)} icon={<Icon name="rotate" />}>恢复</Button>
                <Button onClick={() => onCopy(note)} icon={<Icon name="copy" />}>复制</Button>
                <Button variant="danger" onClick={() => onPurge()} icon={<Icon name="trash" />}>清空回收站</Button>
              </>
            ) : (
              <>
                <Button onClick={() => onToggleFavorite(note)} icon={<Icon name="heart" />}>{note.isFavorite ? "取消收藏" : "收藏"}</Button>
                <Button onClick={() => onCopy(note)} icon={<Icon name="copy" />}>复制</Button>
                <Button variant="danger" onClick={() => onDelete(note)} icon={<Icon name="trash" />}>删除</Button>
              </>
            )}
          </div>
        ) : null}
      </div>

      <div className="detail-body">
        {note ? (
          <>
            <article className="paper">
              <p>{note.rawText}</p>
            </article>
            <div className="meta-grid">
              <div className="meta-box"><span>创建时间</span><strong>{formatFullDateTime(note.createdAt)}</strong></div>
              <div className="meta-box"><span>更新时间</span><strong>{formatFullDateTime(note.updatedAt)}</strong></div>
              <div className="meta-box"><span>来源</span><strong>{sourceLabel(note.source)}</strong></div>
              <div className="meta-box"><span>当前状态</span><strong>{note.isDeleted ? "回收站" : note.isFavorite ? "已收藏" : "正常保存"}</strong></div>
            </div>
            <div className="future-panel">
              <h3>猫猫还没有消化这张纸条。</h3>
              <p>以后这里会出现摘要、标签和分类。</p>
            </div>
          </>
        ) : (
          <EmptyState title="还没有选中纸条。" description="从左侧列表点开一张，猫猫会把原文完整翻出来。" />
        )}
      </div>
    </section>
  );
}
