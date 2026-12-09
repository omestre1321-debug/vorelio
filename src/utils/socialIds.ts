export function friendRequestDocumentId(fromUid: string, toUid: string) {
  return `${fromUid}~${toUid}`;
}

export function conversationDocumentId(uidA: string, uidB: string) {
  return [uidA, uidB].sort().join("~");
}
