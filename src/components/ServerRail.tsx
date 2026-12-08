import { Moon, Plus, Settings2, Sun } from "lucide-react";
import { BRAND_SYMBOL } from "../utils/assets";
import { Avatar } from "./Avatar";
import type { Server } from "../types/models";
export function ServerRail({
  servers,
  activeId,
  onSelect,
  onCreate,
  onSettings,
  theme,
  onToggleTheme,
}: {
  servers: Server[];
  activeId: string;
  onSelect: (server: Server) => void;
  onCreate: () => void;
  onSettings: () => void;
  theme: "dark" | "light";
  onToggleTheme: () => void;
}) {
  return (
    <nav className="server-rail" aria-label="Servidores">
      <button
        className="brand-button"
        aria-label="Vorelio"
        onClick={onSettings}
      >
        <img src={BRAND_SYMBOL} alt="" />
      </button>
      <div className="rail-rule" />
      {servers.map((server, index) => (
        <button
          key={server.id}
          className={`server-tile ${server.id === activeId ? "server-tile-active" : ""}`}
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
