import { Timestamp, type DocumentData } from "firebase/firestore";
import type { Attachment, ChatMessage, InviteCardData } from "../types/models";

function isTimestamp(value: unknown): value is Timestamp {
  return Boolean(value && typeof (value as Timestamp).toMillis === "function");
}

function safeInviteCard(value: unknown): InviteCardData | undefined {
  if (!value || typeof value !== "object") return undefined;
  const card = value as Partial<InviteCardData>;
  if (
    typeof card.code !== "string" || !/^[a-f0-9]{48}$/i.test(card.code) ||
    typeof card.serverId !== "string" || typeof card.serverName !== "string" ||
    typeof card.description !== "string" ||
    (card.serverIconDataUrl !== null && typeof card.serverIconDataUrl !== "string")
  ) return undefined;
  return {
    code: card.code,
    serverId: card.serverId,
    serverName: card.serverName,
    description: card.description,
    serverIconDataUrl: card.serverIconDataUrl,
  };
}

function safeAttachments(value: unknown): Attachment[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is Attachment =>
    Boolean(
      item &&
        typeof item === "object" &&
        typeof (item as Attachment).dataUrl === "string" &&
        typeof (item as Attachment).name === "string" &&
        typeof (item as Attachment).contentType === "string" &&
        typeof (item as Attachment).size === "number",
    ),
  );
}

export function normalizeChatMessage(
  id: string,
  data: DocumentData,
  pending = false,
): ChatMessage {
  const createdAt = isTimestamp(data.createdAt) ? data.createdAt : Timestamp.now();
  const updatedAt = isTimestamp(data.updatedAt) ? data.updatedAt : null;
  const inviteCard = safeInviteCard(data.inviteCard);
  return {
    id,
    authorId: typeof data.authorId === "string" ? data.authorId : "unknown",
    content: typeof data.content === "string" ? data.content : "",
    createdAt,
    updatedAt,
    replyToId: typeof data.replyToId === "string" ? data.replyToId : null,
    mentionIds: Array.isArray(data.mentionIds)
      ? data.mentionIds.filter((value: unknown): value is string => typeof value === "string")
      : [],
    attachments: safeAttachments(data.attachments),
    ...(inviteCard ? { inviteCard } : {}),
    pending,
  };
}
