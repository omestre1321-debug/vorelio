import { Crown, Shield, ShieldCheck, Users } from "lucide-react";
import { Avatar } from "./Avatar";
import type { Role, ServerMember } from "../types/models";
const titles: Record<Role, string> = {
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
function presenceLabel(member: ServerMember) {
  if (member.profile?.status === "invisible" || member.presence !== "online")
    return "ausente";
  if (member.profile?.status === "dnd") return "não perturbe";
  if (member.profile?.status === "idle") return "ausente";
  return "online";
}
export function MemberSidebar({
  members,
  onlineCount,
  onClick,
}: {
  members: ServerMember[];
  onlineCount: number;
  onClick?: (member: ServerMember) => void;
}) {
  const ordered: Role[] = ["owner", "admin", "moderator", "member"];
  return (
    <aside className="member-sidebar">
      <div className="member-sidebar-title">
        <span>NA COMUNIDADE</span>
        <b>
          <i className="online-dot" />
          {onlineCount} online
        </b>
      </div>
      <div className="member-groups">
        {ordered.map((role) => {
          const group = members.filter((member) => member.role === role);
          if (!group.length) return null;
          const Icon = roleIcons[role];
          return (
            <section className="member-group" key={role}>
              <div className="member-group-heading">
                <Icon size={13} />
                <span>{titles[role]}</span>
                <small>{group.length}</small>
              </div>
              {group.map((member) => (
                <button
                  className="member-row"
                  key={member.uid}
                  onClick={() => onClick?.(member)}
                >
                  <Avatar
                    path={member.profile?.avatarDataUrl}
                    name={member.profile?.displayName ?? "Membro"}
                    size="md"
                    presence={
                      presenceLabel(member) === "online" ? "online" : "offline"
                    }
                    showPresence
                  />
                  <span>
                    <b>{member.profile?.displayName ?? "Carregando…"}</b>
                    <small>
                      {member.profile?.customStatus || presenceLabel(member)}
                    </small>
                  </span>
                </button>
              ))}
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
      <div className="member-footer">
        <span>VOZ P2P</span>
        <p>Salas para até cinco pessoas. Algumas redes podem exigir TURN.</p>
      </div>
    </aside>
  );
}
