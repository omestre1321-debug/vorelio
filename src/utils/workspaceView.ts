export type WorkspaceView =
  | { type: "home" }
  | { type: "dm"; dmId: string }
  | { type: "server"; serverId: string; channelId: string };

export function parseWorkspaceView(search: string): WorkspaceView {
  const params = new URLSearchParams(search);
  const dmId = params.get("dm");
  if (dmId) return { type: "dm", dmId };
  const serverId = params.get("server");
  if (serverId) {
    return { type: "server", serverId, channelId: params.get("channel") ?? "" };
  }
  return { type: "home" };
}

export function writeWorkspaceView(search: string, view: WorkspaceView) {
  const params = new URLSearchParams(search);
  params.delete("view");
  params.delete("server");
  params.delete("channel");
  params.delete("dm");
  if (view.type === "home") {
    params.set("view", "home");
  } else if (view.type === "dm") {
    params.set("dm", view.dmId);
  } else {
    params.set("server", view.serverId);
    if (view.channelId) params.set("channel", view.channelId);
  }
  return params.toString();
}

export function isHomeRailActive(view: WorkspaceView) {
  return view.type === "home" || view.type === "dm";
}

export function isServerRailActive(view: WorkspaceView, serverId: string) {
  return view.type === "server" && view.serverId === serverId;
}

export function isFriendsItemActive(view: WorkspaceView) {
  return view.type === "home";
}

export function isDirectMessageItemActive(view: WorkspaceView, dmId: string) {
  return view.type === "dm" && view.dmId === dmId;
}

export function isChannelItemActive(view: WorkspaceView, serverId: string, channelId: string) {
  return view.type === "server" && view.serverId === serverId && view.channelId === channelId;
}

export function sameWorkspaceView(a: WorkspaceView, b: WorkspaceView) {
  return a.type === b.type && (
    a.type === "home" ||
    (a.type === "dm" && b.type === "dm" && a.dmId === b.dmId) ||
    (a.type === "server" && b.type === "server" && a.serverId === b.serverId && a.channelId === b.channelId)
  );
}
