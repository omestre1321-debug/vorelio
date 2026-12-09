export function inviteCodeFromPath(pathname: string) {
  const base = import.meta.env.BASE_URL.replace(/\/$/, "");
  const withoutBase = base && pathname.startsWith(`${base}/`)
    ? pathname.slice(base.length)
    : pathname;
  const match = withoutBase.match(/^\/convite\/([a-f0-9]{48})\/?$/i);
  return match?.[1].toLowerCase() ?? null;
}

export function invitePath(code: string) {
  return `${import.meta.env.BASE_URL}convite/${encodeURIComponent(code)}`;
}

export function workspacePathForServer(serverId: string) {
  const url = new URL(window.location.href);
  url.pathname = import.meta.env.BASE_URL;
  url.search = "";
  url.searchParams.set("server", serverId);
  return `${url.pathname}${url.search}`;
}
