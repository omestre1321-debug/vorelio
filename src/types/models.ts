import type { Timestamp } from "firebase/firestore";

export type Presence = "online" | "idle" | "dnd" | "invisible";
export type LivePresence = Presence | "offline";
export type Role = "owner" | "admin" | "moderator" | "member";
export type ChannelType = "text" | "voice" | "stage";

export interface UserProfile {
  uid: string;
  displayName: string;
  publicId: string;
  avatarDataUrl: string | null;
  status: Presence;
  customStatus: string;
}

export interface Server {
  id: string;
  name: string;
  description: string;
  iconDataUrl: string | null;
  ownerId: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
  memberCount?: number;
  role?: Role;
}

export interface Category {
  id: string;
  name: string;
  position: number;
  createdAt?: Timestamp;
}

export interface Channel {
  id: string;
  name: string;
  type: ChannelType;
  categoryId: string | null;
  position: number;
  permissions?: Record<string, { canView?: boolean; canSend?: boolean }>;
}

export interface ServerMember {
  uid: string;
  role: Role;
  joinedAt?: Timestamp;
  inviteCode?: string;
  profile?: UserProfile;
  presence?: LivePresence;
}

export interface Attachment {
  dataUrl: string;
  name: string;
  contentType: string;
  size: number;
}

export interface FriendRequest {
  id: string;
  from: string;
  to: string;
  status: "pending";
  createdAt?: Timestamp;
  profile?: UserProfile;
}

export interface FriendLink {
  uid: string;
  since?: Timestamp;
}

export interface DirectMessageConversation {
  id: string;
  members: string[];
  lastMessage: string;
  lastMessageAt?: Timestamp;
  lastSenderId: string;
  unreadCounts: Record<string, number>;
}

export interface ChatMessage {
  id: string;
  authorId: string;
  content: string;
  createdAt: Timestamp;
  updatedAt?: Timestamp | null;
  replyToId?: string | null;
  mentionIds?: string[];
  attachments?: Attachment[];
  inviteCard?: InviteCardData;
  author?: UserProfile;
  reactions?: ReactionSummary[];
  pending?: boolean;
}

export interface ReactionSummary {
  emoji: string;
  count: number;
  mine: boolean;
}

export interface Invite {
  code: string;
  serverId: string;
  serverName: string;
  serverDescription: string;
  serverIconDataUrl: string | null;
  createdBy: string;
  expiresAt: Timestamp;
  maxUses: number;
  useCount: number;
  createdAt: Timestamp;
  legacy?: boolean;
}

export interface InviteCardData {
  code: string;
  serverId: string;
  serverName: string;
  description: string;
  serverIconDataUrl: string | null;
}

export interface PresenceRecord {
  state: LivePresence;
  lastChanged: number;
}
