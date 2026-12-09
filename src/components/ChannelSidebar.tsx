import { useState } from "react";
import {
  ChevronDown,
  ChevronRight,
  Headphones,
  Hash,
  LogOut,
  MoreHorizontal,
  Plus,
  Radio,
  Settings2,
  Users,
} from "lucide-react";
import { Avatar } from "./Avatar";
import { PublicIdCopy } from "./ui/PublicIdCopy";
import type {
  Channel,
  Category,
  LivePresence,
  Role,
  Server,
  ServerMember,
} from "../types/models";

interface Props {
  server: Server;
  servers: Server[];
  role: Role;
  categories: Category[];
  channels: Channel[];
  members: ServerMember[];
  activeChannelId: string;
  profile: ServerMember["profile"];
  currentPresence: LivePresence;
  onSelectChannel: (channel: Channel) => void;
  onSelectServer: (server: Server) => void;
  onCreateServer: () => void;
  onCreateChannel: (categoryId: string | null) => void;
  onCreateCategory: () => void;
  onEditServer: () => void;
  onInvite: () => void;
  onEditChannel: (channel: Channel) => void;
  onDeleteChannel: (channel: Channel) => void;
  onMoveChannel: (channel: Channel, direction: -1 | 1) => void;
  onEditCategory: (category: Category) => void;
  onDeleteCategory: (category: Category) => void;
  onProfile: () => void;
  onLogout: () => void;
}
const roleName: Record<Role, string> = {
  owner: "Dono",
  admin: "Admin",
  moderator: "Moderador",
  member: "Membro",
};
export function ChannelSidebar(props: Props) {
  const {
    server,
    servers,
    role,
    categories,
    channels,
    activeChannelId,
    profile,
    currentPresence,
  } = props;
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());
  const [menu, setMenu] = useState<string | null>(null);
  const canManage =
    role === "owner" || role === "admin" || role === "moderator";
  const canManageServer = role === "owner" || role === "admin";
  function toggle(id: string) {
    setCollapsed((current) => {
      const next = new Set(current);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  }
  function channelRow(channel: Channel) {
    const Icon =
      channel.type === "text"
        ? Hash
        : channel.type === "voice"
          ? Headphones
          : Radio;
    return (
      <div
        key={channel.id}
        className={`channel-item ${activeChannelId === channel.id ? "channel-item-active" : ""}`}
      >
        <button
          className="channel-select"
          onClick={() => props.onSelectChannel(channel)}
        >
          <Icon size={15} />
          <span>{channel.name}</span>
          {channel.type !== "text" && (
            <span
              className="channel-preview-tag"
              title="Voz e transmissão de tela via WebRTC"
            >
              {channel.type === "voice" ? "voz P2P" : "tela P2P"}
            </span>
          )}
        </button>
        {canManage && (
          <div className="channel-menu-wrap">
            <button
              className="channel-more"
              aria-label={`Opções de ${channel.name}`}
              onClick={() => setMenu(menu === channel.id ? null : channel.id)}
            >
              <MoreHorizontal size={14} />
            </button>
            {menu === channel.id && (
              <div className="mini-menu">
                <button
                  onClick={() => {
                    props.onEditChannel(channel);
                    setMenu(null);
                  }}
                >
                  Renomear
                </button>
                <button
                  onClick={() => {
                    props.onMoveChannel(channel, -1);
                    setMenu(null);
                  }}
                >
                  Mover para cima
                </button>
                <button
                  onClick={() => {
                    props.onMoveChannel(channel, 1);
                    setMenu(null);
                  }}
                >
                  Mover para baixo
                </button>
                <button
                  className="menu-danger"
                  onClick={() => {
                    props.onDeleteChannel(channel);
                    setMenu(null);
                  }}
                >
                  Excluir canal
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    );
  }
  return (
    <aside className="channel-sidebar">
      <div className="server-title-row">
        <button
          className="server-avatar-mark"
          onClick={canManageServer ? props.onEditServer : undefined}
          title={canManageServer ? "Configurações do servidor" : server.name}
        >
          {server.iconDataUrl ? (
            <Avatar
              path={server.iconDataUrl}
              name={server.name}
              seed={server.id}
              size="compact"
              shape="rounded"
            />
          ) : (
            server.name.slice(0, 1).toUpperCase()
          )}
        </button>
        <button
          className="server-title-button"
          onClick={props.onEditServer}
          disabled={!canManageServer}
        >
          <b>{server.name}</b>
          <small>{roleName[role]}</small>
        </button>
        {canManageServer && (
          <button
            className="quiet-icon"
            aria-label="Configurações do servidor"
            onClick={props.onEditServer}
          >
            <Settings2 size={16} />
          </button>
        )}
      </div>
      <div className="mobile-server-picker" aria-label="Seus servidores">
        {servers.map((item) => (
          <button
            key={item.id}
            className={item.id === server.id ? "mobile-server-current" : ""}
            title={item.name}
            aria-label={`Abrir ${item.name}`}
            onClick={() => props.onSelectServer(item)}
          >
            {item.iconDataUrl ? (
              <Avatar path={item.iconDataUrl} name={item.name} seed={item.id} size="sm" />
            ) : (
              item.name.slice(0, 1)
            )}
          </button>
        ))}
        <button
          className="mobile-server-add"
          aria-label="Criar servidor"
          onClick={props.onCreateServer}
        >
          <Plus size={15} />
        </button>
      </div>
      <div className="channel-list-scroll">
        <div className="sidebar-section-head">
          <span>SEUS CANAIS</span>
          <div>
            <button
              className="quiet-icon"
              aria-label="Nova categoria"
              title="Nova categoria"
              onClick={props.onCreateCategory}
            >
              <Plus size={14} />
            </button>
          </div>
        </div>
        {categories.map((category) => {
          const categoryChannels = channels
            .filter((channel) => channel.categoryId === category.id)
            .sort((a, b) => a.position - b.position);
          const isCollapsed = collapsed.has(category.id);
          return (
            <section className="category-block" key={category.id}>
              <div className="category-header">
                <button
                  onClick={() => toggle(category.id)}
                  aria-expanded={!isCollapsed}
                >
                  {isCollapsed ? (
                    <ChevronRight size={13} />
                  ) : (
                    <ChevronDown size={13} />
                  )}
                  <span>{category.name}</span>
                </button>
                <div className="category-actions">
                  {canManage && (
                    <>
                      <button
                        className="quiet-icon"
                        aria-label={`Adicionar canal em ${category.name}`}
                        onClick={() => props.onCreateChannel(category.id)}
                      >
                        <Plus size={14} />
                      </button>
                      <button
                        className="quiet-icon"
                        aria-label={`Editar ${category.name}`}
                        onClick={() => props.onEditCategory(category)}
                      >
                        <MoreHorizontal size={15} />
                      </button>
                    </>
                  )}
                </div>
              </div>
              {!isCollapsed && (
                <div className="category-channels">
                  {categoryChannels.map(channelRow)}
                  {categoryChannels.length === 0 && (
                    <p className="category-empty">Sem canais ainda</p>
                  )}
                </div>
              )}
            </section>
          );
        })}
        {channels.some((channel) => !channel.categoryId) && (
          <section className="category-block">
            <div className="category-header">
              <button
                onClick={() => toggle("uncategorized")}
                aria-expanded={!collapsed.has("uncategorized")}
              >
                {collapsed.has("uncategorized") ? (
                  <ChevronRight size={13} />
                ) : (
                  <ChevronDown size={13} />
                )}
                <span>SEM CATEGORIA</span>
              </button>
              <button
                className="quiet-icon"
                aria-label="Adicionar canal"
                onClick={() => props.onCreateChannel(null)}
              >
                <Plus size={14} />
              </button>
            </div>
            {!collapsed.has("uncategorized") &&
              channels
                .filter((channel) => !channel.categoryId)
                .sort((a, b) => a.position - b.position)
                .map(channelRow)}
          </section>
        )}
        {canManage && (
          <button className="invite-button" onClick={props.onInvite}>
            <Users size={15} /> Convidar pessoas
          </button>
        )}
        <div className="sidebar-help-note">
          <span>VOZ E TELA</span>
          <p>
            Voz e tela P2P para até cinco pessoas. Redes restritivas podem
            exigir TURN.
          </p>
        </div>
      </div>
      <div className="sidebar-account">
        <button className="account-profile" onClick={props.onProfile}>
          <Avatar
            path={profile?.avatarDataUrl}
            name={profile?.displayName ?? "Seu perfil"}
            seed={profile?.uid}
            size="md"
            presence={currentPresence}
          />
          <span>
            <b>{profile?.displayName ?? "Seu perfil"}</b>
            <small>{profile?.publicId ? `ID ${profile.publicId}` : "Ver perfil"}</small>
          </span>
        </button>
        {profile?.publicId && <PublicIdCopy compact publicId={profile.publicId} />}
        <button
          className="quiet-icon"
          aria-label="Sair da conta"
          onClick={props.onLogout}
        >
          <LogOut size={16} />
        </button>
      </div>
    </aside>
  );
}
