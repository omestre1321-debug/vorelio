import { useState } from "react";
import { Check, Copy, Crown, MessageCircle, Shield, ShieldCheck, UserPlus, Users } from "lucide-react";
import { AvatarWithStatus } from "./AvatarWithStatus";
import { addFriendByPublicId, socialErrorMessage } from "../services/social";
import { Badge } from "./ui/Badge";
import { Button } from "./ui/Button";
import { Modal } from "./ui/Modal";
import type { LivePresence, Role, ServerMember } from "../types/models";
import { groupMembersByRole } from "../utils/memberGroups";

const roleTitles: Record<Role, string> = {
  owner: "Proprietário",
  admin: "Administrador",
  moderator: "Moderador",
  member: "Membro",
};
const roleHeadings: Record<Role, string> = {
  owner: "PROPRIETÁRIO",
  admin: "ADMINISTRADORES",
  moderator: "MODERADORES",
  member: "MEMBROS",
};
const roleIcons: Record<Role, typeof Crown> = {
  owner: Crown,
  admin: ShieldCheck,
  moderator: Shield,
  member: Users,
};

function presenceLabel(presence: LivePresence | undefined) {
  switch (presence ?? "offline") {
    case "online": return "Online";
    case "idle": return "Ausente";
    case "dnd": return "Não perturbe";
    case "invisible": return "Invisível";
    default: return "Offline";
  }
}

function presenceTone(presence: LivePresence | undefined) {
  switch (presence ?? "offline") {
    case "online": return "success" as const;
    case "idle": return "warning" as const;
    case "dnd": return "danger" as const;
    default: return "neutral" as const;
  }
}

function MemberProfileCard({ member, currentUserId, onClose, onOpenConversation }: { member: ServerMember; currentUserId: string; onClose: () => void; onOpenConversation: (uid: string) => void }) {
  const [copied, setCopied] = useState(false);
  const [copyError, setCopyError] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const profile = member.profile;
  if (!profile) return null;
  const friendPublicId = profile.publicId;
  const publicId = friendPublicId || member.uid;
  async function copyUid() {
    try {
      await navigator.clipboard.writeText(publicId);
      setCopied(true);
      setCopyError("");
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      setCopyError("Não foi possível copiar o ID neste navegador.");
    }
  }
  async function addFriend() {
    if (!friendPublicId) { setCopyError("O ID público desta conta ainda está sendo preparado."); return; }
    setBusy(true);
    setCopyError("");
    setNotice("");
    try {
      await addFriendByPublicId(currentUserId, friendPublicId);
      setNotice("Pedido de amizade enviado.");
    } catch (issue) {
      setCopyError(socialErrorMessage(issue, "Não foi possível enviar o pedido."));
    } finally { setBusy(false); }
  }
  return (
    <Modal label={`Perfil de ${profile.displayName}`} onClose={onClose}>
      <div className="member-profile-card">
        <div className="member-profile-card__hero">
          <AvatarWithStatus path={profile.avatarDataUrl} name={profile.displayName} seed={member.uid} size="lg" presence={member.presence} ringColor="var(--surface-1)" />
          <h2>{profile.displayName}</h2>
          <div className="member-profile-card__badges">
            <Badge tone={presenceTone(member.presence)}>{presenceLabel(member.presence)}</Badge>
            <Badge tone={member.role === "owner" ? "accent" : "neutral"}>{roleTitles[member.role]}</Badge>
          </div>
          {profile.customStatus && <p>{profile.customStatus}</p>}
        </div>
        <div className="member-profile-card__id">
          <span><small>{profile.publicId ? "ID público" : "UID da conta"}</small><code>{publicId}</code></span>
          <Button variant="ghost" size="sm" onClick={() => void copyUid()} leading={copied ? <Check size={15}/> : <Copy size={15}/>}>{copied ? "Copiado" : "Copiar ID"}</Button>
        </div>
        {copyError && <p className="member-profile-card__error" role="alert">{copyError}</p>}
        {notice && <p className="member-profile-card__notice" role="status">{notice}</p>}
        <div className="member-profile-card__actions">
          <Button variant="secondary" disabled={busy || member.uid === currentUserId} onClick={() => { onClose(); onOpenConversation(member.uid); }} leading={<MessageCircle size={15}/>}>Enviar mensagem</Button>
          <Button variant="ghost" disabled={busy || member.uid === currentUserId || !profile.publicId} onClick={() => void addFriend()} leading={<UserPlus size={15}/>}>Adicionar amigo</Button>
        </div>
      </div>
    </Modal>
  );
}

export function MemberSidebar({
  members,
  onlineCount,
  currentUserId,
  onOpenConversation,
}: {
  members: ServerMember[];
  onlineCount: number;
  currentUserId: string;
  onOpenConversation: (uid: string) => void;
}) {
  const [selectedMember, setSelectedMember] = useState<ServerMember | null>(null);
  return (
    <>
      <aside className="member-sidebar" aria-label="Membros do servidor">
        <header className="member-sidebar-title">
          <span>MEMBROS</span>
          <b><i className="online-dot" />{onlineCount} online</b>
        </header>
        <div className="member-groups">
          {groupMembersByRole(members).map(({ role, members: group }) => {
            if (!group.length) return null;
            const Icon = roleIcons[role];
            return (
              <section className="member-group" key={role} aria-label={roleHeadings[role]}>
                <h3 className="member-group-heading">
                  <Icon size={14} aria-hidden="true" />
                  <span>{roleHeadings[role]}</span>
                  <small>{group.length}</small>
                </h3>
                {group.map((member) => {
                  const profile = member.profile;
                  const presence = member.presence ?? "offline";
                  const offline = presence === "offline" || presence === "invisible";
                  if (!profile) {
                    return (
                      <div className="member-row member-row--loading" key={member.uid} aria-label="Carregando perfil do membro">
                        <span className="member-avatar-skeleton" />
                        <span className="member-row__skeleton-copy"><i /><i /></span>
                      </div>
                    );
                  }
                  return (
                    <button
                      className={`member-row ${offline ? "member-row--offline" : ""}`.trim()}
                      key={member.uid}
                      onClick={() => setSelectedMember(member)}
                      aria-label={`${profile.displayName}, ${presenceLabel(presence)}, ${roleTitles[role]}`}
                    >
                      <AvatarWithStatus path={profile.avatarDataUrl} name={profile.displayName} seed={member.uid} size="md" presence={presence} ringColor="var(--surface-1)" />
                      <span className="member-row__copy">
                        <b className={`member-name member-name--${role}`}>{profile.displayName}</b>
                        <small>{profile.customStatus || presenceLabel(presence)}</small>
                      </span>
                    </button>
                  );
                })}
              </section>
            );
          })}
          {!members.length && (
            <div className="member-empty">
              <Users size={18} />
              <p>As pessoas da comunidade aparecem aqui.</p>
            </div>
          )}
        </div>
        <footer className="member-footer">
          <span>VOZ P2P</span>
          <p>Salas para até cinco pessoas. Algumas redes podem exigir TURN.</p>
        </footer>
      </aside>
      {selectedMember && <MemberProfileCard member={selectedMember} currentUserId={currentUserId} onOpenConversation={onOpenConversation} onClose={() => setSelectedMember(null)} />}
    </>
  );
}
