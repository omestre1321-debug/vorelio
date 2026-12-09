import { useEffect, useState } from "react";
import { Moon, Plus, Settings2, Sun, UsersRound } from "lucide-react";
import { BrandSymbol } from "./Brand";
import { Avatar } from "./Avatar";
import type { Server } from "../types/models";
import { subscribeFriendRequests } from "../services/social";
import { isHomeRailActive, isServerRailActive, type WorkspaceView } from "../utils/workspaceView";
export function ServerRail({
  servers,
  view,
  userId,
  onOpenSocial,
  onSelect,
  onCreate,
  onSettings,
  theme,
  onToggleTheme,
}: {
  servers: Server[];
  view: WorkspaceView;
  userId: string;
  onOpenSocial: () => void;
  onSelect: (server: Server) => void;
  onCreate: () => void;
  onSettings: () => void;
  theme: "dark" | "light";
  onToggleTheme: () => void;
}) {
  const [pendingCount, setPendingCount] = useState(0);
  useEffect(() => subscribeFriendRequests(userId, (incoming) => setPendingCount(incoming.length), (issue) => {
    console.error("[Vorelio] friend request badge listener failed", {
      code: "code" in issue ? String((issue as Error & { code?: unknown }).code ?? "unknown") : "unknown",
      message: issue.message,
    });
  }), [userId]);
  return (
    <nav className="server-rail" aria-label="Servidores">
      <button
        className="brand-button"
        aria-label="Vorelio"
        onClick={onSettings}
      >
        <BrandSymbol size={40} />
      </button>
      <div className="rail-rule" />
      <button
        className={`rail-social-button ${isHomeRailActive(view) ? "is-active" : ""}`}
        aria-current={isHomeRailActive(view) ? "page" : undefined}
        onClick={onOpenSocial}
        aria-label={pendingCount ? `Amigos, ${pendingCount} pedidos pendentes` : "Amigos e mensagens"}
        title="Amigos e mensagens"
      >
        <UsersRound size={19} />
        {pendingCount > 0 && <span>{pendingCount > 9 ? "9+" : pendingCount}</span>}
        <i />
      </button>
      {servers.map((server, index) => (
        <button
          key={server.id}
          className={`server-tile ${isServerRailActive(view, server.id) ? "server-tile-active" : ""}`}
          aria-current={isServerRailActive(view, server.id) ? "page" : undefined}
          title={server.name}
          aria-label={`Abrir servidor ${server.name}`}
          onClick={() => onSelect(server)}
        >
          {server.iconDataUrl ? (
            <Avatar
              path={server.iconDataUrl}
              name={server.name}
              seed={server.id}
              size="md"
              shape="rounded"
            />
          ) : (
            <span className={`server-tile-letter hue-${index % 5}`}>
              {server.name.slice(0, 1).toUpperCase()}
            </span>
          )}
          <i />{" "}
        </button>
      ))}
      <button
        className="server-add-button"
        onClick={onCreate}
        aria-label="Criar servidor"
      >
        <Plus size={19} />
      </button>
      <span className="rail-spacer" />
      <button
        className="rail-settings rail-theme-toggle"
        onClick={onToggleTheme}
        aria-label={
          theme === "dark" ? "Ativar tema claro" : "Ativar tema escuro"
        }
        title={theme === "dark" ? "Tema claro" : "Tema escuro"}
      >
        {theme === "dark" ? <Sun size={17} /> : <Moon size={17} />}
      </button>
      <button
        className="rail-settings"
        onClick={onSettings}
        aria-label="Configurações da conta"
      >
        <Settings2 size={17} />
      </button>
    </nav>
  );
}
