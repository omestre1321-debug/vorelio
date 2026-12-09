import { useEffect, useState } from "react";
import { AlertCircle, LogOut, MessageCircle, Plus, RotateCcw, UserPlus, UsersRound } from "lucide-react";
import { Avatar } from "./Avatar";
import { AvatarWithStatus } from "./AvatarWithStatus";
import { subscribePresence } from "../hooks/usePresence";
import { BrandSymbol } from "./Brand";
import { PublicIdCopy } from "./ui/PublicIdCopy";
import { socialErrorMessage, subscribeDirectConversations, subscribeProfiles } from "../services/social";
import type { DirectMessageConversation, LivePresence, Server, UserProfile } from "../types/models";
import { isDirectMessageItemActive, isFriendsItemActive, type WorkspaceView } from "../utils/workspaceView";

function conversationTimeLabel(value: DirectMessageConversation["lastMessageAt"]) {
  if (!value || typeof value.toDate !== "function") return "";
  const date = value.toDate();
  const sameDay = new Date().toDateString() === date.toDateString();
  return sameDay ? date.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" }) : date.toLocaleDateString("pt-BR");
}

export function SocialSidebar({
  userId,
  profile,
  presence,
  servers,
  onSelectServer,
  onCreateServer,
  view,
  onShowFriends,
  onAddFriend,
  onSelectConversation,
  onProfile,
  onLogout,
}: {
  userId: string;
  profile: UserProfile;
  presence: LivePresence;
  servers: Server[];
  onSelectServer: (server: Server) => void;
  onCreateServer: () => void;
  view: WorkspaceView;
  onShowFriends: () => void;
  onAddFriend: () => void;
  onSelectConversation: (conversation: DirectMessageConversation) => void;
  onProfile: () => void;
  onLogout: () => void;
}) {
  const [conversations, setConversations] = useState<DirectMessageConversation[]>([]);
  const [profiles, setProfiles] = useState<Map<string, UserProfile>>(new Map());
  const [presenceByUid, setPresenceByUid] = useState<Record<string, LivePresence>>({});
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [retryVersion, setRetryVersion] = useState(0);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    try {
      const stop = subscribeDirectConversations(userId, (items) => {
        if (!active) return;
        setConversations(items);
        setError("");
        setLoading(false);
      }, (issue) => {
        if (!active) return;
        const code = "code" in issue ? String((issue as Error & { code?: unknown }).code ?? "unknown") : "unknown";
        console.error("[Vorelio] dmConversations listener failed", { code, message: issue.message });
        setError(socialErrorMessage(issue, "Não foi possível carregar suas conversas."));
        setLoading(false);
      });
      return () => { active = false; stop(); };
    } catch (issue) {
      const error = issue instanceof Error ? issue : new Error("Listener inválido");
      console.error("[Vorelio] dmConversations listener setup failed", { code: "setup-error", message: error.message });
      setError(socialErrorMessage(issue, "Não foi possível carregar suas conversas."));
      setLoading(false);
      return () => { active = false; };
    }
  }, [userId, retryVersion]);
  const participants = conversations.map((item) => item.members.find((member) => member !== userId) ?? "").filter(Boolean);
  const participantKey = [...new Set(participants)].sort().join("|");
  useEffect(() => {
    const ids = participantKey ? participantKey.split("|") : [];
    const stops = ids.map((uid) => subscribePresence(uid, (state) => {
      setPresenceByUid((current) => current[uid] === state ? current : { ...current, [uid]: state });
    }));
    return () => stops.forEach((stop) => stop());
  }, [participantKey]);
  useEffect(() => {
    if (!participants.length) { setProfiles(new Map()); return; }
    return subscribeProfiles(participants, setProfiles, (issue) => {
      console.error("[Vorelio] DM profile listener failed", { code: "code" in issue ? String((issue as Error & { code?: unknown }).code ?? "unknown") : "unknown", message: issue.message });
    });
  }, [participants.join("|")]);

  return (
    <aside className="channel-sidebar social-sidebar">
      <div className="mobile-server-picker" aria-label="Servidores">
        {servers.map((server) => <button key={server.id} title={server.name} aria-label={`Abrir servidor ${server.name}`} onClick={() => onSelectServer(server)}>
          {server.iconDataUrl ? <Avatar path={server.iconDataUrl} name={server.name} seed={server.id} size="compact" shape="rounded" /> : server.name.slice(0, 1).toUpperCase()}
        </button>)}
        <button className="mobile-server-add" onClick={onCreateServer} aria-label="Criar servidor"><Plus size={16} /></button>
      </div>
      <div className="sidebar-brand-row">
        <BrandSymbol size={31} />
        <span><b>Mensagens</b><small>Conexões do Vorelio</small></span>
      </div>
      <div className="social-sidebar__content">
        <button className={`social-sidebar__friends ${isFriendsItemActive(view) ? "is-active" : ""}`} aria-current={isFriendsItemActive(view) ? "page" : undefined} onClick={onShowFriends}>
          <UsersRound size={17} /><span>Amigos</span><span className="social-sidebar__arrow">›</span>
        </button>
        <button className="social-sidebar__add-friend" onClick={onAddFriend}>
          <UserPlus size={15} /><span>Adicionar amigo por ID</span>
        </button>
        <div className="social-sidebar__section-label"><span>MENSAGENS DIRETAS</span><MessageCircle size={14} /></div>
        <div className="social-sidebar__conversations" aria-live="polite">
          {loading && <div className="social-list-loading" aria-label="Carregando conversas"><i /><i /><i /></div>}
          {!loading && error && <div className="social-sidebar__error" role="alert"><AlertCircle size={14} /><span>{error}</span><button type="button" onClick={() => setRetryVersion((value) => value + 1)} aria-label="Tentar carregar conversas novamente"><RotateCcw size={13} /> Tentar novamente</button></div>}
          {!loading && !error && conversations.map((conversation) => {
            const otherUid = conversation.members.find((member) => member !== userId) ?? "";
            const other = profiles.get(otherUid);
            const unread = conversation.unreadCounts?.[userId] ?? 0;
            return (
              <button
                className={`social-dm-row ${isDirectMessageItemActive(view, conversation.id) ? "is-active" : ""}`}
                aria-current={isDirectMessageItemActive(view, conversation.id) ? "page" : undefined}
                key={conversation.id}
                onClick={() => onSelectConversation(conversation)}
              >
                <AvatarWithStatus path={other?.avatarDataUrl} name={other?.displayName ?? "Pessoa"} seed={otherUid} size="sm" presence={presenceByUid[otherUid] ?? "offline"} ringColor="var(--surface-1)" />
                <span className="social-dm-row__copy"><b>{other?.displayName ?? "Carregando…"}</b><small>{conversation.lastMessage || "Inicie a conversa"}</small></span>
                <time className="social-dm-row__time">{conversationTimeLabel(conversation.lastMessageAt)}</time>
                {unread > 0 && <span className="social-unread-badge">{unread > 99 ? "99+" : unread}</span>}
              </button>
            );
          })}
          {!loading && !error && !conversations.length && <p className="social-sidebar__empty">Suas conversas diretas aparecerão aqui.</p>}
        </div>
      </div>
      <div className="sidebar-account">
        <button className="account-profile" onClick={onProfile}>
          <AvatarWithStatus path={profile.avatarDataUrl} name={profile.displayName} seed={profile.uid} size="md" presence={presence} ringColor="var(--surface-1)" />
          <span><b>{profile.displayName}</b><small>ID {profile.publicId}</small></span>
        </button>
        <PublicIdCopy compact publicId={profile.publicId} />
        <button className="quiet-icon" aria-label="Sair da conta" onClick={onLogout}><LogOut size={16} /></button>
      </div>
    </aside>
  );
}
