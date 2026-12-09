import type { Role, ServerMember } from "../types/models";

export const MEMBER_ROLE_ORDER: Role[] = ["owner", "admin", "moderator", "member"];

export function groupMembersByRole(members: ServerMember[]) {
  return MEMBER_ROLE_ORDER
    .map((role) => ({ role, members: members.filter((member) => member.role === role) }))
    .filter((group) => group.members.length > 0);
}
