import { useEffect, useMemo, useState } from "react";
import {
  ChevronDown,
  ChevronRight,
  Headphones,
  Hash,
  MicOff,
  MonitorUp,
  LogOut,
  MoreHorizontal,
  Plus,
  Radio,
  Settings2,
  Users,
} from "lucide-react";
import { Avatar } from "./Avatar";
import { AvatarWithStatus } from "./AvatarWithStatus";
import { PublicIdCopy } from "./ui/PublicIdCopy";
import { subscribeVoiceRoomParticipants, type VoiceParticipant } from "../services/voice";
import { isChannelItemActive, isServerRailActive, type WorkspaceView } from "../utils/workspaceView";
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
  view: WorkspaceView;
  profile: ServerMember["profile"];
  currentPresence: LivePresence;
  onSelectChannel: (channel: Channel) => void;
  onWatchScreen: (channel: Channel) => void;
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
    members,
    view,
    profile,
    currentPresence,
  } = props;
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());
  const [menu, setMenu] = useState<string | null>(null);
  const [voiceParticipants, setVoiceParticipants] = useState<Record<string, VoiceParticipant[]>>({});
  const [voiceRosterLoaded, setVoiceRosterLoaded] = useState<Set<string>>(() => new Set());
  const [voiceRoomErrors, setVoiceRoomErrors] = useState<Record<string, string>>({});
  const [voiceRetryVersion, setVoiceRetryVersion] = useState(0);
  const canManage =
    role === "owner" || role === "admin" || role === "moderator";
  const canManageServer = role === "owner" || role === "admin";
  const voiceChannelKey = useMemo(() => channels.filter((channel) => channel.type !== "text").map((channel) => channel.id).sort().join("|"), [channels]);
  useEffect(() => {
    setVoiceParticipants({});
    setVoiceRosterLoaded(new Set());
    setVoiceRoomErrors({});
    const voiceChannels = channels.filter((channel) => channel.type !== "text");
    const stops = voiceChannels.map((channel) => subscribeVoiceRoomParticipants(server.id, channel.id, (participants) => {
      setVoiceParticipants((current) => ({ ...current, [channel.id]: participants }));
      setVoiceRosterLoaded((current) => new Set(current).add(channel.id));
      setVoiceRoomErrors((current) => { const next = { ...current }; delete next[channel.id]; return next; });
    }, (issue) => {
      console.error("[Vorelio] Firestore voice roster listener failed", { code: "code" in issue ? String((issue as Error & { code?: unknown }).code ?? "unknown") : "unknown", message: issue.message, serverId: server.id, channelId: channel.id });
      setVoiceRosterLoaded((current) => new Set(current).add(channel.id));
      setVoiceRoomErrors((current) => ({ ...current, [channel.id]: "Não foi possível carregar as pessoas nesta sala." }));
    }));
    return () => stops.forEach((stop) => stop());
  }, [server.id, voiceChannelKey, voiceRetryVersion]);
  function toggle(id: string) {
    setCollapsed((current) => {
      const next = new Set(current);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  }
  function channelRow(channel: Channel) {
    const active = isChannelItemActive(view, server.id, channel.id);
    const Icon = channel.type === "text" ? Hash : channel.type === "voice" ? Headphones : Radio;
    const roomPeople = channel.type === "text" ? [] : voiceParticipants[channel.id] ?? [];
    const roomError = voiceRoomErrors[channel.id];
    return (
      <div key={channel.id} className={`channel-item ${active ? "channel-item-active" : ""} ${channel.type !== "text" ? "channel-item--voice" : ""}`}>
        <div className="channel-item__main">
          <button className="channel-select" aria-current={active ? "page" : undefined} onClick={() => props.onSelectChannel(channel)}>
            <Icon size={15} />
            <span>{channel.name}</span>
            {channel.type !== "text" && <span className="channel-preview-tag" title="Voz e transmissão de tela via WebRTC">{channel.type === "voice" ? "voz P2P" : "tela P2P"}</span>}
          </button>
          {canManage && <div className="channel-menu-wrap">
            <button className="channel-more" aria-label={`Opções de ${channel.name}`} onClick={() => setMenu(menu === channel.id ? null : channel.id)}><MoreHorizontal size={14} /></button>
            {menu === channel.id && <div className="mini-menu">
              <button onClick={() => { props.onEditChannel(channel); setMenu(null); }}>Renomear</button>
              <button onClick={() => { props.onMoveChannel(channel, -1); setMenu(null); }}>Mover para cima</button>
              <button onClick={() => { props.onMoveChannel(channel, 1); setMenu(null); }}>Mover para baixo</button>
              <button className="menu-danger" onClick={() => { props.onDeleteChannel(channel); setMenu(null); }}>Excluir canal</button>
            </div>}
          </div>}
        </div>
        {channel.type !== "text" && !roomError && !voiceRosterLoaded.has(channel.id) && <div className="voice-channel-people-loading" aria-label="Carregando pessoas"><i /></div>}
        {channel.type !== "text" && roomError && <div className="voice-channel-roster-error" role="alert"><span>{roomError}</span><button type="button" onClick={() => setVoiceRetryVersion((value) => value + 1)}>Tentar novamente</button></div>}
        {channel.type !== "text" && !roomError && voiceRosterLoaded.has(channel.id) && roomPeople.length > 0 && <div className="voice-channel-people" aria-label={`${roomPeople.length} pessoas conectadas`}>
          {roomPeople.map((participant) => {
            const member = members.find((item) => item.uid === participant.uid);
            return <div className={`voice-channel-person ${participant.speaking && !participant.muted ? "voice-channel-person--speaking" : ""}`} key={`${participant.uid}:${participant.sessionId}`}>
              <AvatarWithStatus path={member?.profile?.avatarDataUrl} name={member?.profile?.displayName ?? participant.displayName} seed={participant.uid} size="sm" presence={member?.presence ?? "offline"} ringColor="var(--surface-1)" />
              <span className="voice-channel-person__name">{member?.profile?.displayName ?? participant.displayName}</span>
              {participant.muted && <MicOff size={12} aria-label="Microfone desligado" />}
              {participant.deafened && <Headphones size={12} aria-label="Áudio desativado" />}
              {participant.sharingScreen && <button type="button" className="voice-channel-watch" title="Abrir sala para assistir" onClick={() => props.onWatchScreen(channel)}><MonitorUp size={12} />Assistir</button>}
            </div>;
          })}
        </div>}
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
            className={isServerRailActive(view, item.id) ? "mobile-server-current" : ""}
            aria-current={isServerRailActive(view, item.id) ? "page" : undefined}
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
          <AvatarWithStatus
            path={profile?.avatarDataUrl}
            name={profile?.displayName ?? "Seu perfil"}
            seed={profile?.uid}
            size="md"
            presence={currentPresence}
            ringColor="var(--surface-1)"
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
