import {
  collection,
  deleteDoc,
  doc,
  documentId,
  getDoc,
  limit,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  updateDoc,
  where,
  type DocumentData,
} from "firebase/firestore";
import { requireFirebase } from "../firebase";
import { isValidPublicId } from "../utils/publicId";
import { conversationDocumentId, friendRequestDocumentId } from "../utils/socialIds";
import { friendlyUiError } from "../copy";
import { normalizeChatMessage } from "../utils/messageData";
import type {
  ChatMessage,
  DirectMessageConversation,
  FriendLink,
  FriendRequest,
  InviteCardData,
  Presence,
  UserProfile,
} from "../types/models";

export function socialErrorMessage(issue: unknown, fallback: string) {
  const code = typeof issue === "object" && issue !== null && "code" in issue ? String(issue.code) : "";
  if (code.includes("failed-precondition")) return "Não foi possível carregar agora. Tente novamente em instantes.";
  if (code.includes("permission-denied")) return fallback;
  return friendlyUiError(issue, fallback);
}

function profileFromData(uid: string, data: DocumentData): UserProfile {
  const status = data.status;
  const validStatus: Presence =
    status === "idle" || status === "dnd" || status === "invisible"
      ? status
      : "online";
  return {
    uid,
    displayName: typeof data.displayName === "string" ? data.displayName : "Pessoa",
    publicId: typeof data.publicId === "string" ? data.publicId : "",
    avatarDataUrl: typeof data.avatarDataUrl === "string" ? data.avatarDataUrl : null,
    status: validStatus,
    customStatus: typeof data.customStatus === "string" ? data.customStatus : "",
  };
}

export function subscribeFriends(
  uid: string,
  next: (friends: FriendLink[]) => void,
  error: (issue: Error) => void,
) {
  const { db } = requireFirebase();
  const source = query(
    collection(db, "users", uid, "friends"),
    orderBy("since", "desc"),
    limit(100),
  );
  return onSnapshot(
    source,
    (snapshot) => next(snapshot.docs.map((item) => ({ uid: item.id, since: item.get("since") }))),
    error,
  );
}

export function subscribeFriendRequests(
  uid: string,
  next: (incoming: FriendRequest[], outgoing: FriendRequest[]) => void,
  error: (issue: Error) => void,
) {
  const { db } = requireFirebase();
  const incomingQuery = query(
    collection(db, "friendRequests"),
    where("to", "==", uid),
    where("status", "==", "pending"),
    orderBy("createdAt", "desc"),
    limit(50),
  );
  const outgoingQuery = query(
    collection(db, "friendRequests"),
    where("from", "==", uid),
    where("status", "==", "pending"),
    orderBy("createdAt", "desc"),
    limit(50),
  );
  let incoming: FriendRequest[] = [];
  let outgoing: FriendRequest[] = [];
  let incomingReady = false;
  let outgoingReady = false;
  const publish = () => { if (incomingReady && outgoingReady) next(incoming, outgoing); };
  const stopIncoming = onSnapshot(
    incomingQuery,
    (snapshot) => {
      incoming = snapshot.docs.map((item) => ({ id: item.id, ...item.data() })) as FriendRequest[];
      incomingReady = true;
      publish();
    },
    error,
  );
  const stopOutgoing = onSnapshot(
    outgoingQuery,
    (snapshot) => {
      outgoing = snapshot.docs.map((item) => ({ id: item.id, ...item.data() })) as FriendRequest[];
      outgoingReady = true;
      publish();
    },
    error,
  );
  return () => {
    stopIncoming();
    stopOutgoing();
  };
}

export function subscribeBlocked(
  uid: string,
  next: (uids: string[]) => void,
  error: (issue: Error) => void,
) {
  const { db } = requireFirebase();
  return onSnapshot(
    collection(db, "users", uid, "blocked"),
    (snapshot) => next(snapshot.docs.map((item) => item.id)),
    error,
  );
}

export function subscribeDirectConversations(
  uid: string,
  next: (conversations: DirectMessageConversation[]) => void,
  error: (issue: Error) => void,
) {
  const { db } = requireFirebase();
  const source = query(
    collection(db, "dmConversations"),
    where("members", "array-contains", uid),
    orderBy("lastMessageAt", "desc"),
    limit(50),
  );
  const fallbackSource = query(
    collection(db, "dmConversations"),
    where("members", "array-contains", uid),
  );
  let active = true;
  let stopFallback: (() => void) | null = null;
  const stopOrdered = onSnapshot(
    source,
    (snapshot) => {
      if (!active) return;
      next(snapshot.docs.map((item) => ({ id: item.id, ...item.data() })) as DirectMessageConversation[]);
    },
    (issue) => {
      if (!active) return;
      const code = "code" in issue ? String((issue as Error & { code?: unknown }).code ?? "") : "";
      if (stopFallback || (!code.includes("failed-precondition") && !code.includes("permission-denied"))) {
        error(issue);
        return;
      }
      stopFallback = onSnapshot(fallbackSource, (snapshot) => {
        if (!active) return;
        const conversations = snapshot.docs.map((item) => ({ id: item.id, ...item.data() })) as DirectMessageConversation[];
        conversations.sort((a, b) => (b.lastMessageAt?.toMillis?.() ?? 0) - (a.lastMessageAt?.toMillis?.() ?? 0));
        next(conversations.slice(0, 50));
      }, (fallbackIssue) => {
        if (active) error(fallbackIssue);
      });
    },
  );
  return () => {
    active = false;
    stopOrdered();
    stopFallback?.();
  };
}

export function subscribeDirectConversation(
  conversationIdValue: string,
  next: (conversation: DirectMessageConversation | null) => void,
  error: (issue: Error) => void,
) {
  const { db } = requireFirebase();
  return onSnapshot(doc(db, "dmConversations", conversationIdValue), (snapshot) => {
    next(snapshot.exists() ? ({ id: snapshot.id, ...snapshot.data() } as DirectMessageConversation) : null);
  }, error);
}

export function subscribeDirectMessages(
  conversationIdValue: string,
  next: (messages: ChatMessage[]) => void,
  error: (issue: Error) => void,
) {
  const { db } = requireFirebase();
  const source = query(
    collection(db, "dmConversations", conversationIdValue, "messages"),
    orderBy("createdAt", "desc"),
    limit(50),
  );
  return onSnapshot(
    source,
    (snapshot) =>
      next(snapshot.docs.map((item) => normalizeChatMessage(item.id, item.data({ serverTimestamps: "estimate" }), item.metadata.hasPendingWrites)).reverse()),
    error,
  );
}

export function subscribeProfiles(
  uids: string[],
  next: (profiles: Map<string, UserProfile>) => void,
  error: (issue: Error) => void,
) {
  const { db } = requireFirebase();
  const unique = [...new Set(uids)].filter(Boolean).sort();
  const cache = new Map<string, UserProfile>();
  if (!unique.length) {
    next(cache);
    return () => undefined;
  }
  const stops: Array<() => void> = [];
  for (let start = 0; start < unique.length; start += 10) {
    const batch = unique.slice(start, start + 10);
    const source = query(collection(db, "users"), where(documentId(), "in", batch));
    stops.push(onSnapshot(source, (snapshot) => {
      const found = new Set(snapshot.docs.map((item) => item.id));
      for (const uid of batch) if (!found.has(uid)) cache.delete(uid);
      for (const item of snapshot.docs) cache.set(item.id, profileFromData(item.id, item.data()));
      next(new Map(cache));
    }, error));
  }
  return () => stops.forEach((stop) => stop());
}

export async function addFriendByPublicId(currentUid: string, rawPublicId: string) {
  const { db } = requireFirebase();
  const publicId = rawPublicId.trim().toUpperCase();
  if (!isValidPublicId(publicId)) throw new Error("Digite um ID público válido de 8 caracteres.");
  const mapping = await getDoc(doc(db, "userIds", publicId));
  if (!mapping.exists() || typeof mapping.data().uid !== "string") throw new Error("Não encontramos esse ID público.");
  const targetUid = mapping.data().uid as string;
  if (targetUid === currentUid) throw new Error("Esse ID é seu. Procure outra pessoa.");

  const requestRef = doc(db, "friendRequests", friendRequestDocumentId(currentUid, targetUid));
  const reverseRequestRef = doc(db, "friendRequests", friendRequestDocumentId(targetUid, currentUid));
  const ownFriendRef = doc(db, "users", currentUid, "friends", targetUid);
  const targetFriendRef = doc(db, "users", targetUid, "friends", currentUid);
  const ownBlockRef = doc(db, "users", currentUid, "blocked", targetUid);

  await runTransaction(db, async (transaction) => {
    const ownFriend = await transaction.get(ownFriendRef);
    const targetFriend = await transaction.get(targetFriendRef);
    const ownRequest = await transaction.get(requestRef);
    const reverseRequest = await transaction.get(reverseRequestRef);
    const ownBlock = await transaction.get(ownBlockRef);
    if (ownBlock.exists()) throw new Error("Desbloqueie esta pessoa antes de enviar um pedido.");
    if (ownFriend.exists() && targetFriend.exists()) throw new Error("Vocês já são amigos.");
    if (reverseRequest.exists()) throw new Error("Essa pessoa já enviou um pedido. Aceite-o na aba Pendentes.");
    if (ownRequest.exists()) throw new Error("Seu pedido já está pendente.");
    transaction.set(requestRef, {
      from: currentUid,
      to: targetUid,
      status: "pending",
      createdAt: serverTimestamp(),
    });
  });
}

export async function acceptFriendRequest(currentUid: string, requestId: string) {
  const { db } = requireFirebase();
  const requestRef = doc(db, "friendRequests", requestId);
  await runTransaction(db, async (transaction) => {
    const requestSnapshot = await transaction.get(requestRef);
    if (!requestSnapshot.exists()) throw new Error("Este pedido já não está disponível.");
    const request = requestSnapshot.data();
    if (request.to !== currentUid || request.status !== "pending" || typeof request.from !== "string") {
      throw new Error("Este pedido não pode ser aceito por esta conta.");
    }
    const senderUid = request.from as string;
    const ownBlock = await transaction.get(doc(db, "users", currentUid, "blocked", senderUid));
    if (ownBlock.exists()) throw new Error("Desbloqueie esta pessoa antes de aceitar o pedido.");
    const ownFriendRef = doc(db, "users", currentUid, "friends", senderUid);
    const senderFriendRef = doc(db, "users", senderUid, "friends", currentUid);
    const ownFriend = await transaction.get(ownFriendRef);
    const senderFriend = await transaction.get(senderFriendRef);
    const since = serverTimestamp();
    if (!ownFriend.exists()) transaction.set(ownFriendRef, { uid: senderUid, since, requestId });
    if (!senderFriend.exists()) transaction.set(senderFriendRef, { uid: currentUid, since, requestId });
    transaction.delete(requestRef);
  });
}

export async function declineFriendRequest(currentUid: string, requestId: string) {
  const { db } = requireFirebase();
  const requestRef = doc(db, "friendRequests", requestId);
  await runTransaction(db, async (transaction) => {
    const snapshot = await transaction.get(requestRef);
    if (!snapshot.exists()) return;
    const request = snapshot.data();
    if (request.from !== currentUid && request.to !== currentUid) throw new Error("Você não pode remover este pedido.");
    transaction.delete(requestRef);
  });
}

export async function removeFriend(currentUid: string, otherUid: string) {
  const { db } = requireFirebase();
  const ownRef = doc(db, "users", currentUid, "friends", otherUid);
  const otherRef = doc(db, "users", otherUid, "friends", currentUid);
  await runTransaction(db, async (transaction) => {
    const own = await transaction.get(ownRef);
    const other = await transaction.get(otherRef);
    if (own.exists()) transaction.delete(ownRef);
    if (other.exists()) transaction.delete(otherRef);
  });
}

export async function blockUser(currentUid: string, otherUid: string) {
  if (!otherUid || currentUid === otherUid) throw new Error("Não é possível bloquear esta conta.");
  const { db } = requireFirebase();
  const blockRef = doc(db, "users", currentUid, "blocked", otherUid);
  const ownFriendRef = doc(db, "users", currentUid, "friends", otherUid);
  const otherFriendRef = doc(db, "users", otherUid, "friends", currentUid);
  const outgoingRef = doc(db, "friendRequests", friendRequestDocumentId(currentUid, otherUid));
  const incomingRef = doc(db, "friendRequests", friendRequestDocumentId(otherUid, currentUid));
  const conversationRef = doc(db, "dmConversations", conversationDocumentId(currentUid, otherUid));
  try {
    await runTransaction(db, async (transaction) => {
      const block = await transaction.get(blockRef);
      if (block.exists()) return;
      const conversation = await transaction.get(conversationRef);
      const ownFriend = await transaction.get(ownFriendRef);
      const otherFriend = await transaction.get(otherFriendRef);
      const outgoing = await transaction.get(outgoingRef);
      const incoming = await transaction.get(incomingRef);
      transaction.set(blockRef, { uid: otherUid, createdAt: serverTimestamp() });
      if (ownFriend.exists()) transaction.delete(ownFriendRef);
      if (otherFriend.exists()) transaction.delete(otherFriendRef);
      if (outgoing.exists()) transaction.delete(outgoingRef);
      if (incoming.exists()) transaction.delete(incomingRef);
      if (conversation.exists()) transaction.delete(conversationRef);
    });
  } catch (issue) {
    const code = typeof issue === "object" && issue !== null && "code" in issue ? String(issue.code) : "";
    if (!code.includes("permission-denied")) throw issue;
    await runTransaction(db, async (transaction) => {
      const block = await transaction.get(blockRef);
      if (block.exists()) return;
      const ownFriend = await transaction.get(ownFriendRef);
      const otherFriend = await transaction.get(otherFriendRef);
      const outgoing = await transaction.get(outgoingRef);
      const incoming = await transaction.get(incomingRef);
      transaction.set(blockRef, { uid: otherUid, createdAt: serverTimestamp() });
      if (ownFriend.exists()) transaction.delete(ownFriendRef);
      if (otherFriend.exists()) transaction.delete(otherFriendRef);
      if (outgoing.exists()) transaction.delete(outgoingRef);
      if (incoming.exists()) transaction.delete(incomingRef);
    });
    await deleteDoc(conversationRef).catch(() => undefined);
  }
}

export async function unblockUser(currentUid: string, otherUid: string) {
  const { db } = requireFirebase();
  await deleteDoc(doc(db, "users", currentUid, "blocked", otherUid));
}

export async function openDirectConversation(currentUid: string, otherUid: string) {
  if (currentUid === otherUid) throw new Error("Não é possível abrir uma conversa consigo.");
  const { db } = requireFirebase();
  const members = [currentUid, otherUid].sort();
  const id = conversationDocumentId(currentUid, otherUid);
  const conversationRef = doc(db, "dmConversations", id);
  const ownFriendRef = doc(db, "users", currentUid, "friends", otherUid);
  const otherFriendRef = doc(db, "users", otherUid, "friends", currentUid);
  const ownBlockRef = doc(db, "users", currentUid, "blocked", otherUid);

  await runTransaction(db, async (transaction) => {
    const conversation = await transaction.get(conversationRef);
    if (conversation.exists()) return;
    const ownFriend = await transaction.get(ownFriendRef);
    const otherFriend = await transaction.get(otherFriendRef);
    const ownBlock = await transaction.get(ownBlockRef);
    if (ownBlock.exists()) throw new Error("Desbloqueie esta pessoa antes de iniciar uma conversa.");
    if (!ownFriend.exists() || !otherFriend.exists()) throw new Error("Vocês precisam ser amigos para iniciar uma conversa.");
    transaction.set(conversationRef, {
      members,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
      lastMessage: "",
      lastMessageAt: serverTimestamp(),
      lastSenderId: "",
      unreadCounts: { [members[0]]: 0, [members[1]]: 0 },
    });
  });
  return id;
}

export async function sendDirectMessage(
  currentUid: string,
  conversationIdValue: string,
  content: string,
  attachments: ChatMessage["attachments"] = [],
  replyToId?: string,
  inviteCard?: InviteCardData,
) {
  const { db } = requireFirebase();
  const text = content.trim();
  if (!text && !attachments?.length) throw new Error("Escreva uma mensagem ou anexe um arquivo.");
  if (text.length > 4000) throw new Error("A mensagem deve ter até 4.000 caracteres.");
  if ((attachments?.length ?? 0) > 2) throw new Error("Anexe no máximo dois arquivos.");
  const conversationRef = doc(db, "dmConversations", conversationIdValue);
  const messageRef = doc(collection(db, "dmConversations", conversationIdValue, "messages"));
  await runTransaction(db, async (transaction) => {
    const conversation = await transaction.get(conversationRef);
    if (!conversation.exists()) throw new Error("Esta conversa não está disponível.");
    const data = conversation.data();
    if (!Array.isArray(data.members) || !data.members.includes(currentUid)) throw new Error("Você não faz parte desta conversa.");
    const recipient = data.members.find((member: unknown) => member !== currentUid);
    if (typeof recipient !== "string") throw new Error("Esta conversa não é válida.");
    const unreadCounts = { ...(data.unreadCounts ?? {}) } as Record<string, number>;
    unreadCounts[recipient] = (unreadCounts[recipient] ?? 0) + 1;
    const message: Record<string, unknown> = {
      authorId: currentUid,
      content: text,
      createdAt: serverTimestamp(),
      attachments: attachments ?? [],
    };
    if (replyToId) message.replyToId = replyToId;
    if (inviteCard) message.inviteCard = inviteCard;
    transaction.set(messageRef, message);
    transaction.update(conversationRef, {
      lastMessage: (text || (attachments?.length === 1 ? "Enviou um arquivo" : "Enviou arquivos")).slice(0, 200),
      lastMessageAt: serverTimestamp(),
      lastSenderId: currentUid,
      unreadCounts,
      updatedAt: serverTimestamp(),
    });
  });
}

export async function markDirectConversationRead(currentUid: string, conversationIdValue: string) {
  const { db } = requireFirebase();
  const ref = doc(db, "dmConversations", conversationIdValue);
  await runTransaction(db, async (transaction) => {
    const snapshot = await transaction.get(ref);
    if (!snapshot.exists()) return;
    const data = snapshot.data();
    if (!Array.isArray(data.members) || !data.members.includes(currentUid)) return;
    const unreadCounts = { ...(data.unreadCounts ?? {}) } as Record<string, number>;
    if (!unreadCounts[currentUid]) return;
    unreadCounts[currentUid] = 0;
    transaction.update(ref, { unreadCounts });
  });
}

export async function editDirectMessage(currentUid: string, conversationIdValue: string, messageId: string, content: string) {
  const { db } = requireFirebase();
  const text = content.trim();
  if (!text || text.length > 4000) throw new Error("A mensagem deve ter entre 1 e 4.000 caracteres.");
  const ref = doc(db, "dmConversations", conversationIdValue, "messages", messageId);
  const snapshot = await getDoc(ref);
  if (!snapshot.exists() || snapshot.data().authorId !== currentUid) throw new Error("Você só pode editar suas próprias mensagens.");
  await updateDoc(ref, {
    content: text,
    updatedAt: serverTimestamp(),
  });
}

export async function deleteDirectMessage(currentUid: string, conversationIdValue: string, messageId: string) {
  const { db } = requireFirebase();
  const ref = doc(db, "dmConversations", conversationIdValue, "messages", messageId);
  await runTransaction(db, async (transaction) => {
    const snapshot = await transaction.get(ref);
    if (!snapshot.exists()) return;
    if (snapshot.data().authorId !== currentUid) throw new Error("Você só pode apagar suas próprias mensagens.");
    transaction.delete(ref);
  });
}
