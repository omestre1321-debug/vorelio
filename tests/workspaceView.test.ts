import { describe, expect, it } from "vitest";
import {
  isChannelItemActive,
  isDirectMessageItemActive,
  isFriendsItemActive,
  isHomeRailActive,
  isServerRailActive,
  parseWorkspaceView,
  sameWorkspaceView,
  writeWorkspaceView,
} from "../src/utils/workspaceView";

describe("navegação do workspace", () => {
  it("restaura home, DM e servidor/canal da URL", () => {
    expect(parseWorkspaceView("?view=home&invite=code")).toEqual({ type: "home" });
    expect(parseWorkspaceView("?dm=abc123")).toEqual({ type: "dm", dmId: "abc123" });
    expect(parseWorkspaceView("?server=srv1&channel=chan2")).toEqual({ type: "server", serverId: "srv1", channelId: "chan2" });
  });

  it("mantém no máximo um item ativo em cada coluna para home, DM e servidores", () => {
    const serverIds = Array.from({ length: 50 }, (_, index) => `server-${index}`);
    const channelIds = Array.from({ length: 50 }, (_, index) => `channel-${index}`);
    const home = { type: "home" } as const;
    const dm = { type: "dm", dmId: "dm-7" } as const;
    const server = { type: "server", serverId: "server-17", channelId: "channel-23" } as const;

    expect(isHomeRailActive(home)).toBe(true);
    expect(isFriendsItemActive(home)).toBe(true);
    expect(isHomeRailActive(dm)).toBe(true);
    expect(isFriendsItemActive(dm)).toBe(false);
    expect(serverIds.filter((id) => isServerRailActive(server, id))).toEqual(["server-17"]);
    expect(channelIds.filter((id) => isChannelItemActive(server, "server-17", id))).toEqual(["channel-23"]);
    expect(channelIds.filter((id) => isChannelItemActive(server, "server-18", id))).toHaveLength(0);
    expect(["dm-1", "dm-7", "dm-9"].filter((id) => isDirectMessageItemActive(dm, id))).toEqual(["dm-7"]);
  });

  it("round-tripa uma sequência de navegação que representa back/forward e reload", () => {
    const sequence = [
      { type: "home" } as const,
      { type: "server", serverId: "s1", channelId: "c1" } as const,
      { type: "server", serverId: "s2", channelId: "c2" } as const,
      { type: "dm", dmId: "d1" } as const,
      { type: "home" } as const,
    ];
    const routes = sequence.map((view) => writeWorkspaceView("", view));
    expect(routes.map((route) => parseWorkspaceView(route))).toEqual(sequence);
    expect(sameWorkspaceView(parseWorkspaceView(routes[3]), sequence[3])).toBe(true);
  });

  it("serializa a view preservando parâmetros externos e troca os IDs ativos", () => {
    const query = writeWorkspaceView("?invite=keep&dm=old", { type: "server", serverId: "srv", channelId: "text" });
    expect(new URLSearchParams(query).get("invite")).toBe("keep");
    expect(parseWorkspaceView(query)).toEqual({ type: "server", serverId: "srv", channelId: "text" });
    expect(sameWorkspaceView({ type: "server", serverId: "srv", channelId: "text" }, parseWorkspaceView(query))).toBe(true);
  });
});
