import { useEffect, useRef, useState } from "react";
import type { Note } from "../../modules/notes/noteTypes";
import type { TagWithCount, TopicWithCount } from "../../modules/organization/organizationApi";
import { TagPickerPopover, TopicPickerPopover } from "../organization/OrganizationPickers";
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
  tags: TagWithCount[];
  topics: TopicWithCount[];
  onUpdateText: (note: Note, rawText: string) => void;
  onAddTag: (note: Note, tagId: string) => Promise<boolean>;
  onRemoveTag: (note: Note, tagId: string) => Promise<boolean>;
  onCreateAndAddTag: (note: Note, name: string) => Promise<boolean>;
  onSetTopic: (note: Note, topicId: string | null) => Promise<boolean>;
  onCreateAndSetTopic: (note: Note, name: string) => Promise<boolean>;
};

const FALLBACK_EDIT_PAPER_HEIGHT = 360;

export function NoteDetail({
  note,
  onToggleFavorite,
  onCopy,
  onDelete,
  onRestore,
  onPurge,
  tags,
  topics,
  onUpdateText,
  onAddTag,
  onRemoveTag,
  onCreateAndAddTag,
  onSetTopic,
  onCreateAndSetTopic,
}: NoteDetailProps) {
  const [editing, setEditing] = useState(false);
  const [draftText, setDraftText] = useState("");
  const [editPaperHeight, setEditPaperHeight] = useState<number | null>(null);
  const paperRef = useRef<HTMLElement>(null);
  const metaGridRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setEditing(false);
    setEditPaperHeight(null);
    setDraftText(note?.rawText ?? "");
  }, [note?.id, note?.rawText]);

  const organizationDisabled = !note || note.isDeleted;
  const draftIsEmpty = !draftText.trim();

  function saveDraft() {
    if (!note || draftIsEmpty) return;
    onUpdateText(note, draftText);
    setEditing(false);
    setEditPaperHeight(null);
  }

  function startEditing() {
    if (editing) {
      setDraftText(note?.rawText ?? "");
      setEditing(false);
      setEditPaperHeight(null);
      return;
    }

    const paperBounds = paperRef.current?.getBoundingClientRect();
    const metaBounds = metaGridRef.current?.getBoundingClientRect();
    const expandedHeight = paperBounds && metaBounds
      ? metaBounds.bottom - paperBounds.top
      : FALLBACK_EDIT_PAPER_HEIGHT;
    setEditPaperHeight(Math.ceil(expandedHeight));
    setEditing(true);
  }

  return (
    <section className="pane detail">
      <div className="detail-head">
        <div className="detail-title">
          <h2>纸条详情</h2>
          <p>{note ? "完整原文与状态" : "点击左侧纸条查看完整原文"}</p>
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
                <Button onClick={startEditing} icon={<Icon name="spark" />}>编辑</Button>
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
            <article
              className="paper"
              data-editing={editing}
              ref={paperRef}
              style={editing && editPaperHeight ? { height: `${editPaperHeight}px` } : undefined}
            >
              {editing ? (
                <div className="paper-editor">
                  <textarea aria-label="编辑纸条原文" value={draftText} onChange={(event) => setDraftText(event.target.value)} />
                  <div className="action-row paper-editor-actions">
                    <Button variant="primary" onClick={saveDraft} disabled={draftIsEmpty}>保存原文</Button>
                    <Button variant="ghost" onClick={() => {
                      setDraftText(note.rawText);
                      setEditing(false);
                      setEditPaperHeight(null);
                    }}>取消</Button>
                  </div>
                </div>
              ) : (
                <p>{note.rawText}</p>
              )}
            </article>
            {!editing ? (
              <div className="meta-grid" ref={metaGridRef}>
                <div className="meta-box"><span>创建时间</span><strong>{formatFullDateTime(note.createdAt)}</strong></div>
                <div className="meta-box"><span>更新时间</span><strong>{formatFullDateTime(note.updatedAt)}</strong></div>
                <div className="meta-box"><span>来源</span><strong>{sourceLabel(note.source)}</strong></div>
                <div className="meta-box"><span>当前状态</span><strong>{note.isDeleted ? "回收站" : note.isFavorite ? "已收藏" : "正常保存"}</strong></div>
              </div>
            ) : null}
            <section className="organization-panel" aria-label="整理信息">
              <h3 className="organization-panel-title">整理信息</h3>
              {organizationDisabled ? (
                <div className="detail-static-organization">
                  <div className="dock-org-row">
                    <span className="dock-org-label">主题</span>
                    <span className="dock-topic-chip static">{note.topic?.name ?? "未归类"}</span>
                  </div>
                  <div className="dock-org-row">
                    <span className="dock-org-label">标签</span>
                    <div className="dock-chip-list">
                      {(note.tags ?? []).length ? (note.tags ?? []).map((tag) => (
                        <span className="dock-chip" key={tag.id}>{tag.name}</span>
                      )) : <span className="dock-empty-chip">未打标</span>}
                    </div>
                  </div>
                </div>
              ) : (
                <div className="detail-organization-controls">
                  <TopicPickerPopover note={note} topics={topics} onSetTopic={onSetTopic} onCreateAndSetTopic={onCreateAndSetTopic} />
                  <TagPickerPopover note={note} tags={tags} onAddTag={onAddTag} onRemoveTag={onRemoveTag} onCreateAndAddTag={onCreateAndAddTag} />
                </div>
              )}
              <p className="organization-help">{note.isDeleted ? "恢复后可继续调整整理信息。" : "主题用来归置，标签用来找。一张纸条只设置一个主题，可以有多个标签。"}</p>
            </section>
          </>
        ) : (
          <EmptyState title="还没有选中纸条。" description="从左侧列表点开一张，猫猫会把原文完整翻出来。" />
        )}
      </div>
    </section>
  );
}
