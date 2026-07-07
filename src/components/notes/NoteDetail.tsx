import { useEffect, useMemo, useState } from "react";
import type { Note } from "../../modules/notes/noteTypes";
import type { TagWithCount, TopicWithCount } from "../../modules/organization/organizationApi";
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
  onAddTag: (note: Note, tagId: string) => void;
  onRemoveTag: (note: Note, tagId: string) => void;
  onCreateAndAddTag: (note: Note, name: string) => void;
  onSetTopic: (note: Note, topicId: string | null) => void;
  onCreateAndSetTopic: (note: Note, name: string) => void;
};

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
  const [newTagName, setNewTagName] = useState("");
  const [newTopicName, setNewTopicName] = useState("");

  useEffect(() => {
    setEditing(false);
    setDraftText(note?.rawText ?? "");
    setNewTagName("");
    setNewTopicName("");
  }, [note?.id, note?.rawText]);

  const currentTagIds = useMemo(() => new Set((note?.tags ?? []).map((tag) => tag.id)), [note?.tags]);
  const availableTags = useMemo(() => tags.filter((tag) => !currentTagIds.has(tag.id)), [currentTagIds, tags]);
  const organizationDisabled = !note || note.isDeleted;
  const draftIsEmpty = !draftText.trim();

  function saveDraft() {
    if (!note || draftIsEmpty) return;
    onUpdateText(note, draftText);
    setEditing(false);
  }

  function createAndAddTag() {
    if (!note || organizationDisabled || !newTagName.trim()) return;
    onCreateAndAddTag(note, newTagName);
    setNewTagName("");
  }

  function createAndSetTopic() {
    if (!note || organizationDisabled || !newTopicName.trim()) return;
    onCreateAndSetTopic(note, newTopicName);
    setNewTopicName("");
  }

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
                <Button onClick={() => setEditing(true)} icon={<Icon name="spark" />}>编辑原文</Button>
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
              {editing ? (
                <div className="paper-editor">
                  <textarea aria-label="编辑纸条原文" value={draftText} onChange={(event) => setDraftText(event.target.value)} />
                  <div className="action-row">
                    <Button variant="primary" onClick={saveDraft} disabled={draftIsEmpty}>保存原文</Button>
                    <Button variant="ghost" onClick={() => {
                      setDraftText(note.rawText);
                      setEditing(false);
                    }}>取消</Button>
                  </div>
                </div>
              ) : (
                <p>{note.rawText}</p>
              )}
            </article>
            <section className="organization-panel" aria-label="整理信息">
              <div className="organization-row">
                <div>
                  <h3>标签</h3>
                  <p>{note.isDeleted ? "恢复后可继续调整标签" : "最多 6 个标签"}</p>
                </div>
                <div className="organization-controls">
                  <select
                    aria-label="添加标签"
                    value=""
                    disabled={organizationDisabled || availableTags.length === 0}
                    onChange={(event) => {
                      if (event.target.value && note) {
                        onAddTag(note, event.target.value);
                      }
                    }}
                  >
                    <option value="">{availableTags.length ? "添加标签" : "没有可添加标签"}</option>
                    {availableTags.map((tag) => (
                      <option key={tag.id} value={tag.id}>{tag.name}</option>
                    ))}
                  </select>
                  <input
                    aria-label="新标签名"
                    value={newTagName}
                    disabled={organizationDisabled}
                    maxLength={24}
                    onChange={(event) => setNewTagName(event.target.value)}
                  />
                  <Button onClick={createAndAddTag} disabled={organizationDisabled || !newTagName.trim()}>新建标签</Button>
                </div>
              </div>
              <div className="chip-row">
                {(note.tags ?? []).length ? (note.tags ?? []).map((tag) => (
                  <span className="org-chip" key={tag.id}>
                    {tag.name}
                    {!organizationDisabled ? (
                      <button type="button" aria-label={`移除标签 ${tag.name}`} onClick={() => onRemoveTag(note, tag.id)}>×</button>
                    ) : null}
                  </span>
                )) : <span className="empty-chip">未打标</span>}
              </div>

              <div className="organization-row">
                <div>
                  <h3>主题</h3>
                  <p>{note.isDeleted ? "恢复后可继续调整主题" : "每张纸条只归入一个主题"}</p>
                </div>
                <div className="organization-controls">
                  <select
                    aria-label="选择主题"
                    value={note.topic?.id ?? ""}
                    disabled={organizationDisabled}
                    onChange={(event) => onSetTopic(note, event.target.value || null)}
                  >
                    <option value="">未归类</option>
                    {topics.map((topic) => (
                      <option key={topic.id} value={topic.id}>{topic.name}</option>
                    ))}
                  </select>
                  <input
                    aria-label="新主题名"
                    value={newTopicName}
                    disabled={organizationDisabled}
                    maxLength={24}
                    onChange={(event) => setNewTopicName(event.target.value)}
                  />
                  <Button onClick={createAndSetTopic} disabled={organizationDisabled || !newTopicName.trim()}>新建主题</Button>
                </div>
              </div>
              <div className="topic-chip">{note.topic?.name ?? "未归类"}</div>
            </section>
            <div className="meta-grid">
              <div className="meta-box"><span>创建时间</span><strong>{formatFullDateTime(note.createdAt)}</strong></div>
              <div className="meta-box"><span>更新时间</span><strong>{formatFullDateTime(note.updatedAt)}</strong></div>
              <div className="meta-box"><span>来源</span><strong>{sourceLabel(note.source)}</strong></div>
              <div className="meta-box"><span>当前状态</span><strong>{note.isDeleted ? "回收站" : note.isFavorite ? "已收藏" : "正常保存"}</strong></div>
            </div>
          </>
        ) : (
          <EmptyState title="还没有选中纸条。" description="从左侧列表点开一张，猫猫会把原文完整翻出来。" />
        )}
      </div>
    </section>
  );
}
