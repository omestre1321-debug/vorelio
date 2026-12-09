import { useEffect, useState } from "react";
import { LogOut, MessageCircle, Plus, UsersRound } from "lucide-react";
import { Avatar } from "./Avatar";
import { AvatarWithStatus } from "./AvatarWithStatus";
import { subscribePresence } from "../hooks/usePresence";
import { BrandSymbol } from "./Brand";
import { PublicIdCopy } from "./ui/PublicIdCopy";
import { getProfiles, socialErrorMessage, subscribeDirectConversations } from "../services/social";
import type { DirectMessageConversation, LivePresence, Server, UserProfile } from "../types/models";
import { isDirectMessageItemActive, isFriendsItemActive, type WorkspaceView } from "../utils/workspaceView";

export function SocialSidebar({
  userId,
  profile,
  presence,
  servers,
  onSelectServer,
  onCreateServer,
  view,
  onShowFriends,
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
  onSelectConversation: (conversation: DirectMessageConversation) => void;
  onProfile: () => void;
  onLogout: () => void;
}) {
  const [conversations, setConversations] = useState<DirectMessageConversation[]>([]);
  const [profiles, setProfiles] = useState<Map<string, UserProfile>>(new Map());
  const [presenceByUid, setPresenceByUid] = useState<Record<string, LivePresence>>({});
  const [error, setError] = useState("");

  useEffect(() => subscribeDirectConversations(userId, setConversations, (issue) => setError(socialErrorMessage(issue, "Não foi possível carregar suas conversas."))), [userId]);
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
    let active = true;
    if (!participants.length) { setProfiles(new Map()); return; }
    void getProfiles(participants).then((value) => { if (active) setProfiles(value); }).catch(() => undefined);
    return () => { active = false; };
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
        <div className="social-sidebar__section-label"><span>MENSAGENS DIRETAS</span><MessageCircle size={14} /></div>
        {error && <p className="social-sidebar__error">{error}</p>}
        <div className="social-sidebar__conversations">
          {conversations.map((conversation) => {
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
                {unread > 0 && <span className="social-unread-badge">{unread > 99 ? "99+" : unread}</span>}
              </button>
            );
          })}
          {!conversations.length && <p className="social-sidebar__empty">Suas conversas diretas aparecerão aqui.</p>}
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
