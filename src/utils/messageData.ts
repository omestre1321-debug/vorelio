import { Timestamp, type DocumentData } from "firebase/firestore";
import type { Attachment, ChatMessage } from "../types/models";

function isTimestamp(value: unknown): value is Timestamp {
  return Boolean(value && typeof (value as Timestamp).toMillis === "function");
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
    pending,
  };
}
