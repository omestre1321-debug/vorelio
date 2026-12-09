import { useEffect, useState } from "react";
import { LogOut, MessageCircle, UsersRound } from "lucide-react";
import { Avatar } from "./Avatar";
import { BrandSymbol } from "./Brand";
import { PublicIdCopy } from "./ui/PublicIdCopy";
import { getProfiles, socialErrorMessage, subscribeDirectConversations } from "../services/social";
import type { DirectMessageConversation, LivePresence, UserProfile } from "../types/models";

export function SocialSidebar({
  userId,
  profile,
  presence,
  activeConversationId,
  onShowFriends,
  onSelectConversation,
  onProfile,
  onLogout,
}: {
  userId: string;
  profile: UserProfile;
  presence: LivePresence;
  activeConversationId: string;
  onShowFriends: () => void;
  onSelectConversation: (conversation: DirectMessageConversation) => void;
  onProfile: () => void;
  onLogout: () => void;
}) {
  const [conversations, setConversations] = useState<DirectMessageConversation[]>([]);
  const [profiles, setProfiles] = useState<Map<string, UserProfile>>(new Map());
  const [error, setError] = useState("");

  useEffect(() => subscribeDirectConversations(userId, setConversations, (issue) => setError(socialErrorMessage(issue, "Não foi possível carregar suas conversas."))), [userId]);
  const participants = conversations.map((item) => item.members.find((member) => member !== userId) ?? "").filter(Boolean);
  useEffect(() => {
    let active = true;
    if (!participants.length) { setProfiles(new Map()); return; }
    void getProfiles(participants).then((value) => { if (active) setProfiles(value); }).catch(() => undefined);
    return () => { active = false; };
  }, [participants.join("|")]);

  return (
    <aside className="channel-sidebar social-sidebar">
      <div className="sidebar-brand-row">
        <BrandSymbol size={31} />
        <span><b>Mensagens</b><small>Conexões do Vorelio</small></span>
      </div>
      <div className="social-sidebar__content">
        <button className="social-sidebar__friends" onClick={onShowFriends}>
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
                className={`social-dm-row ${activeConversationId === conversation.id ? "is-active" : ""}`}
                key={conversation.id}
                onClick={() => onSelectConversation(conversation)}
              >
                <Avatar path={other?.avatarDataUrl} name={other?.displayName ?? "Pessoa"} seed={otherUid} size="sm" />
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
          <Avatar path={profile.avatarDataUrl} name={profile.displayName} seed={profile.uid} size="md" presence={presence} />
          <span><b>{profile.displayName}</b><small>ID {profile.publicId}</small></span>
        </button>
        <PublicIdCopy compact publicId={profile.publicId} />
        <button className="quiet-icon" aria-label="Sair da conta" onClick={onLogout}><LogOut size={16} /></button>
      </div>
    </aside>
  );
}
