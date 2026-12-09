import { describe, expect, it } from "vitest";
import { groupMembersByRole } from "../src/utils/memberGroups";
import type { ServerMember } from "../src/types/models";

function members(count: number): ServerMember[] {
  return Array.from({ length: count }, (_, index) => ({
    uid: `uid-${index}`,
    role: index === 0 ? "owner" : index % 5 === 0 ? "moderator" : "member",
  }));
}

describe("agrupamento da lista de membros", () => {
  it("renderiza servidor com um membro e preserva cargo", () => {
    const groups = groupMembersByRole(members(1));
    expect(groups).toHaveLength(1);
    expect(groups[0].role).toBe("owner");
    expect(groups[0].members).toHaveLength(1);
  });

  it("agrupa cinquenta membros sem perder ou duplicar ninguém", () => {
    const result = groupMembersByRole(members(50));
    const flattened = result.flatMap((group) => group.members);
    expect(flattened).toHaveLength(50);
    expect(new Set(flattened.map((member) => member.uid)).size).toBe(50);
    expect(result.map((group) => group.role)).toEqual(["owner", "moderator", "member"]);
  });

  it("mantém nomes longos intactos para o layout truncar visualmente", () => {
    const longName = "Uma pessoa com nome extremamente longo para testar ellipsis na coluna";
    const item: ServerMember = { uid: "long-name", role: "member", profile: { uid: "long-name", displayName: longName, publicId: "ABCD2345", avatarDataUrl: null, status: "online", customStatus: "" } };
    expect(groupMembersByRole([item])[0].members[0].profile?.displayName).toBe(longName);
  });
});
