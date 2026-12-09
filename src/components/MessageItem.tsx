import { useEffect, useMemo, useState } from "react";
import {
  CornerUpLeft,
  MoreHorizontal,
  Pencil,
  Reply,
  Smile,
  Trash2,
} from "lucide-react";
import { Avatar } from "./Avatar";
import { subscribeReactions, toggleReaction } from "../services/chat";
import type {
  Attachment,
  ChatMessage,
  ReactionSummary,
  ServerMember,
  UserProfile,
} from "../types/models";
const quickReactions = ["👍", "❤️", "😂", "🎉", "👀", "🙌"];
function formatTime(value: ChatMessage["createdAt"]) {
  return value?.toDate
    ? new Intl.DateTimeFormat("pt-BR", {
        hour: "2-digit",
        minute: "2-digit",
      }).format(value.toDate())
    : "";
}
function escapeRegExp(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
function renderMentionText(
  content: string,
  mentionIds: string[] | undefined,
  members: ServerMember[],
) {
  const names = (mentionIds ?? [])
    .map(
      (id) => members.find((member) => member.uid === id)?.profile?.displayName,
    )
    .filter((value): value is string => Boolean(value))
    .map((name) => `@${name}`)
    .sort((a, b) => b.length - a.length);
  if (!names.length) return content;
  const pattern = new RegExp(`(${names.map(escapeRegExp).join("|")})`, "g");
  return content.split(pattern).map((part, index) =>
    names.includes(part) ? (
      <mark className="chat-mention" key={`${part}-${index}`}>
        {part}
      </mark>
    ) : (
      part
    ),
  );
}
function AttachmentCard({ attachment }: { attachment: Attachment }) {
  if (attachment.contentType.startsWith("image/"))
    return (
      <a
        className="message-image-link"
        href={attachment.dataUrl}
        target="_blank"
        rel="noreferrer"
      >
        <img
          className="message-image"
          src={attachment.dataUrl}
          alt={attachment.name}
          loading="lazy"
        />
      </a>
    );
  return (
    <a
      className="message-file"
      href={attachment.dataUrl}
      download={attachment.name}
    >
      <span className="file-mark">
        {attachment.contentType === "application/pdf" ? "PDF" : "TXT"}
      </span>
      <span>
        <b>{attachment.name}</b>
        <small>{(attachment.size / 1024).toFixed(0)} KB · Firestore</small>
      </span>
    </a>
  );
}
export function MessageItem({
  serverId,
  channelId,
  message,
  author,
  reply,
  own,
  userId,
  members,
  onReply,
  onEdit,
  onDelete,
  compact = false,
  sent = false,
}: {
  serverId: string;
  channelId: string;
  message: ChatMessage;
  author: UserProfile | null;
  reply: ChatMessage | null;
  own: boolean;
  userId: string;
  members: ServerMember[];
  onReply: () => void;
  onEdit: () => void;
  onDelete: () => void;
  compact?: boolean;
  sent?: boolean;
}) {
  const [rows, setRows] = useState<{ uid: string; emoji: string }[]>([]);
  const [menuOpen, setMenuOpen] = useState(false);
  useEffect(
    () => subscribeReactions(serverId, channelId, message.id, setRows),
    [serverId, channelId, message.id],
  );
  const grouped = useMemo<ReactionSummary[]>(() => {
    const counts = new Map<string, ReactionSummary>();
    for (const row of rows) {
      const current = counts.get(row.emoji) ?? {
        emoji: row.emoji,
        count: 0,
        mine: false,
      };
      current.count++;
      if (row.uid === userId) current.mine = true;
      counts.set(row.emoji, current);
    }
    return [...counts.values()];
  }, [rows, userId]);
  const plain = (message.content || "").trim();
  const authorRole = members.find(
    (member) => member.uid === message.authorId,
  )?.role;
  const roleClass =
    authorRole === "owner"
      ? "message-author--owner"
      : authorRole === "admin"
        ? "message-author--admin"
        : authorRole === "moderator"
          ? "message-author--moderator"
          : "";
  const roleLabel =
    authorRole === "owner"
      ? "DONO"
      : authorRole === "admin"
        ? "ADMIN"
        : authorRole === "moderator"
          ? "MOD"
          : null;
  return (
    <article
      className={`message-card ${own ? "message-own" : ""} ${compact ? "message-compact" : ""}`.trim()}
    >
      {compact ? (
        <span className="message-avatar-spacer" aria-hidden="true" />
      ) : (
        <Avatar
          path={author?.avatarDataUrl}
          name={author?.displayName ?? "Pessoa"}
          seed={message.authorId}
          size="md"
        />
      )}
      <div className="message-main">
        <header className="message-meta">
          {!compact && (
            <b className={roleClass}>
              {author?.displayName ?? "Pessoa da comunidade"}
            </b>
          )}
          {!compact && roleLabel ? (
            <span
              className={`member-role-tag ${authorRole === "owner" ? "member-owner-tag" : authorRole === "admin" ? "member-admin-tag" : "member-moderator-tag"}`}
            >
              {roleLabel}
            </span>
          ) : null}
          {!compact && <time>{formatTime(message.createdAt)}</time>}
          {compact && (
            <time className="message-compact-time">
              {formatTime(message.createdAt)}
            </time>
          )}
          {message.updatedAt ? <small>editada</small> : null}
          {own && message.pending ? <small className="message-delivery-status">Enviando…</small> : null}
          {own && sent && !message.pending ? <small className="message-delivery-status">Enviada</small> : null}
          <span className="message-actions">
            <button aria-label="Responder" title="Responder" onClick={onReply}>
              <CornerUpLeft size={14} />
            </button>
            <button
              aria-label="Reagir"
              title="Reagir"
              onClick={() =>
                void toggleReaction(
                  serverId,
                  channelId,
                  message.id,
                  userId,
                  "👍",
                )
              }
            >
              <Smile size={14} />
            </button>
            <button
              aria-label="Mais opções"
              title="Mais opções"
              onClick={() => setMenuOpen((value) => !value)}
            >
              <MoreHorizontal size={15} />
            </button>
          </span>
          {menuOpen && (
            <div className="message-context-menu">
              <button
                onClick={() => {
                  onReply();
                  setMenuOpen(false);
                }}
              >
                <Reply size={13} /> Responder
              </button>
              {own && (
                <button
                  onClick={() => {
                    onEdit();
                    setMenuOpen(false);
                  }}
                >
                  <Pencil size={13} /> Editar
                </button>
              )}
              {(own ||
                members.some(
                  (member) =>
                    member.uid === userId &&
                    ["owner", "admin", "moderator"].includes(member.role),
                )) && (
                <button
                  className="danger-text"
                  onClick={() => {
                    onDelete();
                    setMenuOpen(false);
                  }}
                >
                  <Trash2 size={13} /> Excluir
                </button>
              )}
            </div>
          )}
        </header>
        {reply && (
          <button className="message-reply-preview" onClick={onReply}>
            <Reply size={12} />
            <b>
              {members.find((member) => member.uid === reply.authorId)?.profile
                ?.displayName ?? "Mensagem"}
            </b>
            <span>{reply.content.slice(0, 90)}</span>
          </button>
        )}
        {plain && (
          <p className="message-content">
            {renderMentionText(plain, message.mentionIds, members)}
          </p>
        )}
        {Boolean(message.attachments?.length) && (
          <div className="message-attachments">
            {message.attachments?.map((attachment) => (
              <AttachmentCard
                attachment={attachment}
                key={attachment.dataUrl}
              />
            ))}
          </div>
        )}
        {Boolean(grouped.length) && (
          <div className="reaction-list">
            {grouped.map((item) => (
              <button
                key={item.emoji}
                className={
                  item.mine ? "reaction-chip reaction-mine" : "reaction-chip"
                }
                aria-label={`${item.emoji}, ${item.count} reações`}
                onClick={() =>
                  void toggleReaction(
                    serverId,
                    channelId,
                    message.id,
                    userId,
                    item.emoji,
                  )
                }
              >
                {item.emoji}
                <span>{item.count}</span>
              </button>
            ))}
          </div>
        )}
        <div className="message-quick-reactions">
          {quickReactions.map((emoji) => (
            <button
              key={emoji}
              aria-label={`Reagir com ${emoji}`}
              onClick={() =>
                void toggleReaction(
                  serverId,
                  channelId,
                  message.id,
                  userId,
                  emoji,
                )
              }
            >
              {emoji}
            </button>
          ))}
        </div>
      </div>
    </article>
  );
}
