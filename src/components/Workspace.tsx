import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowRight,
  Building2,
  Check,
  ChevronDown,
  LogOut,
  MessageCircle,
  MessageSquarePlus,
  Moon,
  CircleHelp,
  Plus,
  Shield,
  Sun,
  UserRound,
  Users,
} from "lucide-react";
import { BrandSymbol } from "./Brand";
import { AvatarWithStatus } from "./AvatarWithStatus";
import { Button } from "./ui/Button";
import { PublicIdCopy } from "./ui/PublicIdCopy";
import { Field } from "./ui/Field";
import { Input } from "./ui/Input";
import { ChannelSidebar } from "./ChannelSidebar";
import { FriendsHub } from "./FriendsHub";
import { SocialSidebar } from "./SocialSidebar";
import { DirectMessageView } from "./DirectMessageView";
import { ErrorBoundary } from "./ErrorBoundary";
import { HelpDialog } from "./HelpDialog";
import { ChatView } from "./ChatView";
import { MemberSidebar } from "./MemberSidebar";
import { VoiceRoom } from "./VoiceRoom";
import { ServerRail } from "./ServerRail";
import {
  CategoryDialog,
  ChannelDialog,
  InviteDialog,
  InviteJoinDialog,
  ProfileDialog,
  ServerDialog,
} from "./WorkspaceDialogs";
import { useServers, useServerData } from "../hooks/useServers";
import {
  acceptInvite,
  createCategory,
  createChannel,
  createInvite,
  createServer,
  deleteCategory,
  deleteChannel,
  deleteServer,
  getInvite,
  getInviteByCode,
  revokeInvite as revokeServerInvite,
  subscribeServerInvites,
  reorderChannels,
  renameServer,
  updateCategory,
  updateChannel,
} from "../services/servers";
import { openDirectConversation, sendDirectMessage, socialErrorMessage } from "../services/social";
import { friendlyUiError } from "../copy";
import { inviteCodeFromPath } from "../utils/inviteRoute";
import { parseWorkspaceView, sameWorkspaceView, writeWorkspaceView, type WorkspaceView } from "../utils/workspaceView";
import type {
  Category,
  Channel,
  ChannelType,
  Invite,
  InviteCardData,
  LivePresence,
  Presence,
  Server,
  UserProfile,
} from "../types/models";

type DialogType =
  | "create-server"
  | "edit-server"
  | "create-channel"
  | "edit-channel"
  | "create-category"
  | "edit-category"
  | "profile"
  | "invite"
  | "join-invite"
  | null;

function useWorkspaceNavigation() {
  const [view, setView] = useState<WorkspaceView>(() => parseWorkspaceView(typeof window === "undefined" ? "" : window.location.search));
  const viewRef = useRef(view);
  useEffect(() => {
    const onPopState = () => {
      const next = parseWorkspaceView(window.location.search);
      viewRef.current = next;
      setView(next);
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);
  const navigate = useCallback((next: WorkspaceView, replace = false) => {
    if (sameWorkspaceView(viewRef.current, next)) return;
    viewRef.current = next;
    setView(next);
    const search = writeWorkspaceView(window.location.search, next);
    const url = `${window.location.pathname}${search ? `?${search}` : ""}${window.location.hash}`;
    window.history[replace ? "replaceState" : "pushState"]({ view: next }, "", url);
  }, []);
  return { view, navigate };
}

export function Workspace({
  userId,
  profile,
  onUpdateProfile,
  onLogout,
  profileError,
  livePresence,
  theme,
  onToggleTheme,
}: {
  userId: string;
  profile: UserProfile;
  onUpdateProfile: (changes: {
    displayName?: string;
    avatarDataUrl?: string | null;
    status?: Presence;
    customStatus?: string;
  }) => Promise<void>;
  onLogout: () => void;
  profileError: string;
  livePresence: LivePresence;
  theme: "dark" | "light";
  onToggleTheme: () => void;
}) {
  const {
    servers,
    loading: serversLoading,
    error: serversError,
    setServers,
  } = useServers(userId);
  const { view, navigate } = useWorkspaceNavigation();
  const pendingServerRouteId = useRef<string | null>(null);
  const activeServerId = view.type === "server" ? view.serverId : "";
  const activeChannelId = view.type === "server" ? view.channelId : "";
  const activeConversationId = view.type === "dm" ? view.dmId : null;
  const activeSection = view.type === "server" ? "servers" : "social";
  const [dialog, setDialog] = useState<DialogType>(null);
  const [targetChannel, setTargetChannel] = useState<Channel | null>(null);
  const [targetCategory, setTargetCategory] = useState<Category | null>(null);
  const [categoryForChannel, setCategoryForChannel] = useState<string | null>(
    null,
  );
  const [mobileChannelsOpen, setMobileChannelsOpen] = useState(false);
  const [mobileMembersOpen, setMobileMembersOpen] = useState(false);
  const [watchScreenTarget, setWatchScreenTarget] = useState<string | null>(null);
  const [addFriendSignal, setAddFriendSignal] = useState(0);
  const [inviteBusy, setInviteBusy] = useState(false);
  const [inviteRecords, setInviteRecords] = useState<Invite[]>([]);
  const [helpOpen, setHelpOpen] = useState(false);
  const [inviteInfo, setInviteInfo] =
    useState<Awaited<ReturnType<typeof getInvite>>>(null);
  const [inviteError, setInviteError] = useState("");
  const [inviteInput, setInviteInput] = useState("");
  const [toast, setToast] = useState("");
  const markAddFriendHandled = useCallback(() => setAddFriendSignal(0), []);
  const activeServer =
    servers.find((server) => server.id === activeServerId) ?? null;
  const {
    categories,
    channels,
    members,
    loading: workspaceLoading,
    error: workspaceError,
    dataServerId,
  } = useServerData(activeServer?.id);
  const visibleChannels = useMemo(() => {
    const role = activeServer?.role ?? "member";
    return channels.filter((channel) => channel.permissions?.[role]?.canView !== false);
  }, [channels, activeServer?.role]);
  const activeChannel =
    visibleChannels.find((channel) => channel.id === activeChannelId) ?? null;
  const onlineCount = members.filter((member) =>
    member.presence === "online" || member.presence === "idle" || member.presence === "dnd",
  ).length;
  const orderedChannels = useMemo(
    () => [...channels].sort((a, b) => a.position - b.position),
    [channels],
  );
  useEffect(() => {
    if (serversLoading || view.type !== "server") return;
    if (servers.some((server) => server.id === view.serverId)) {
      if (pendingServerRouteId.current === view.serverId) pendingServerRouteId.current = null;
      return;
    }
    if (pendingServerRouteId.current === view.serverId) return;
    navigate({ type: "home" }, true);
  }, [servers, serversLoading, view, navigate]);
  useEffect(() => {
    if (view.type !== "server" || dataServerId !== view.serverId || !visibleChannels.length) return;
    if (!visibleChannels.some((channel) => channel.id === view.channelId)) {
      const firstChannel = visibleChannels.find((channel) => channel.type === "text") ?? visibleChannels[0];
      navigate({ type: "server", serverId: view.serverId, channelId: firstChannel.id }, true);
    }
  }, [view, dataServerId, visibleChannels, navigate]);
  useEffect(() => {
    const value = new URLSearchParams(location.search).get("invite");
    if (!value) return;
    const split = value.indexOf(".");
    if (split < 1) {
      setInviteError("Este link de convite está incompleto.");
      setInviteInfo(null);
      setDialog("join-invite");
      return;
    }
    const serverId = value.slice(0, split),
      code = value.slice(split + 1);
    void getInvite(serverId, code)
      .then((info) => {
        setInviteInfo(info);
        setInviteError(
          info ? "" : "Este convite expirou ou não está disponível.",
        );
        setDialog("join-invite");
      })
      .catch((issue) => {
        setInviteInfo(null);
        setInviteError(friendlyUiError(issue, "Não foi possível abrir o convite."));
        setDialog("join-invite");
      });
  }, []);
  useEffect(() => {
    if (dialog !== "invite" || !activeServer) {
      setInviteRecords([]);
      return;
    }
    setInviteError("");
    return subscribeServerInvites(activeServer.id, setInviteRecords, (issue) => {
      setInviteError(socialErrorMessage(issue, "Não foi possível carregar os links."));
    });
  }, [dialog, activeServer?.id]);
  useEffect(() => {
    const closePanels = () => {
      setMobileChannelsOpen(false);
      setMobileMembersOpen(false);
    };
    window.addEventListener("popstate", closePanels);
    return () => window.removeEventListener("popstate", closePanels);
  }, []);
  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(""), 2800);
    return () => window.clearTimeout(timer);
  }, [toast]);
  function selectServer(server: Server) {
    setWatchScreenTarget(null);
    const channelId = view.type === "server" && view.serverId === server.id ? view.channelId : "";
    navigate({ type: "server", serverId: server.id, channelId });
    setMobileChannelsOpen(false);
    setMobileMembersOpen(false);
  }
  function openSocial() {
    setWatchScreenTarget(null);
    navigate({ type: "home" });
    setMobileChannelsOpen(false);
    setMobileMembersOpen(false);
  }
  function requestAddFriend() {
    navigate({ type: "home" });
    setAddFriendSignal((value) => value + 1);
    setMobileMembersOpen(false);
  }
  async function openConversation(otherUid: string) {
    try {
      const id = await openDirectConversation(userId, otherUid);
      setWatchScreenTarget(null);
      navigate({ type: "dm", dmId: id });
      setMobileChannelsOpen(false);
      setMobileMembersOpen(false);
      setToast("");
    } catch (issue) {
      setToast(socialErrorMessage(issue, "Não foi possível abrir a conversa."));
    }
  }
  async function submitServer(values: {
    name: string;
    description: string;
    iconDataUrl?: string | null;
  }) {
    if (dialog === "create-server" || !activeServer) {
      const id = await createServer(userId, values.name, values.description, values.iconDataUrl ?? null);
      pendingServerRouteId.current = id;
      navigate({ type: "server", serverId: id, channelId: "" });
      setToast("Seu espaço já pode receber a comunidade.");
      return;
    }
    await renameServer(activeServer.id, values);
    setToast("Comunidade atualizada.");
  }
  async function addChannel(values: {
    name: string;
    type: ChannelType;
    categoryId: string | null;
  }) {
    if (!activeServer) return;
    const position = channels.filter(
      (channel) => channel.categoryId === values.categoryId,
    ).length;
    const id = await createChannel(activeServer.id, { ...values, position });
    navigate({ type: "server", serverId: activeServer.id, channelId: id });
    setToast("Canal criado.");
  }
  async function saveChannel(values: {
    name: string;
    type: ChannelType;
    categoryId: string | null;
  }) {
    if (!activeServer || !targetChannel) return;
    await updateChannel(activeServer.id, targetChannel.id, values);
    setToast("Canal atualizado.");
    setTargetChannel(null);
  }
  async function addCategory(values: { name: string }) {
    if (!activeServer) return;
    await createCategory(activeServer.id, values.name, categories.length);
    setToast("Categoria criada.");
  }
  async function saveCategory(values: { name: string }) {
    if (!activeServer || !targetCategory) return;
    await updateCategory(activeServer.id, targetCategory.id, {
      name: values.name.trim(),
    });
    setToast("Categoria atualizada.");
    setTargetCategory(null);
  }
  async function removeCategory(category: Category) {
    if (!activeServer) return;
    await deleteCategory(activeServer.id, category.id);
    setToast("Categoria removida; os canais foram mantidos.");
    setTargetCategory(null);
  }
  async function removeChannel(channel: Channel) {
    if (
      !activeServer ||
      !window.confirm(
        `Excluir #${channel.name} e suas mensagens?`,
      )
    )
      return;
    await deleteChannel(activeServer.id, channel.id);
    if (view.type === "server" && view.channelId === channel.id) {
      navigate({ type: "server", serverId: view.serverId, channelId: "" }, true);
    }
    setToast("Canal e conteúdo excluídos.");
  }
  async function moveChannel(channel: Channel, direction: -1 | 1) {
    if (!activeServer) return;
    const group = orderedChannels.filter(
      (item) => item.categoryId === channel.categoryId,
    );
    const index = group.findIndex((item) => item.id === channel.id);
    const next = index + direction;
    if (next < 0 || next >= group.length) return;
    const reordered = [...group];
    [reordered[index], reordered[next]] = [reordered[next], reordered[index]];
    await reorderChannels(activeServer.id, reordered);
  }
  async function removeServer() {
    if (!activeServer || activeServer.role !== "owner") return;
    if (
      !window.confirm(
        `Excluir permanentemente “${activeServer.name}”, seus canais e todas as mensagens? Essa ação não pode ser desfeita.`,
      )
    )
      return;
    try {
      await deleteServer(activeServer.id);
      setServers((items) =>
        items.filter((item) => item.id !== activeServer.id),
      );
      const nextServer = servers.find((server) => server.id !== activeServer.id);
      navigate(nextServer ? { type: "server", serverId: nextServer.id, channelId: "" } : { type: "home" }, true);
      setDialog(null);
      setToast("Comunidade removida.");
    } catch (issue) {
      setToast(friendlyUiError(issue, "Não foi possível excluir a comunidade."));
    }
  }
  function openInvites() {
    if (!activeServer) return;
    setInviteError("");
    setDialog("invite");
  }
  async function makeInvite(maxUses: number, expiresInHours: number) {
    if (!activeServer) return;
    setInviteBusy(true);
    setInviteError("");
    try {
      await createInvite(activeServer.id, userId, maxUses, expiresInHours);
      setToast("Link criado.");
    } catch (issue) {
      setInviteError(friendlyUiError(issue, "Não foi possível criar o link."));
    } finally {
      setInviteBusy(false);
    }
  }
  async function copyInvite(url: string) {
    try {
      await navigator.clipboard.writeText(url);
      setToast("Link copiado.");
    } catch {
      setInviteError("Não foi possível copiar. Selecione e copie o link manualmente.");
    }
  }
  async function revokeInvite(invite: Invite) {
    if (!activeServer) return;
    try {
      await revokeServerInvite(invite.code, activeServer.id, Boolean(invite.legacy));
      setToast("Link revogado.");
    } catch (issue) {
      setInviteError(socialErrorMessage(issue, "Não foi possível revogar o link."));
    }
  }
  async function sendInvitesToFriends(invite: InviteCardData, friendUids: string[]) {
    let sent = 0;
    for (const friendUid of friendUids) {
      const conversationId = await openDirectConversation(userId, friendUid);
      await sendDirectMessage(userId, conversationId, `Convite para ${invite.serverName}`, [], undefined, invite);
      sent += 1;
    }
    setToast(sent === 1 ? "Convite enviado por mensagem." : `Convite enviado para ${sent} amigos.`);
  }
  async function openInviteInput() {
    const raw = inviteInput.trim();
    if (!raw) {
      setInviteError("Cole o link ou o código do convite.");
      return;
    }
    let value = raw;
    let directCode = /^[a-f0-9]{48}$/i.test(raw) ? raw : null;
    try {
      const url = new URL(raw, location.origin);
      directCode ??= inviteCodeFromPath(url.pathname);
      value = url.searchParams.get("invite") ?? raw;
    } catch {
      const match = raw.match(/[?&]invite=([^&]+)/);
      if (match) value = decodeURIComponent(match[1]);
    }
    if (directCode) {
      setInviteBusy(true);
      setInviteError("");
      setInviteInfo(null);
      setDialog("join-invite");
      try {
        const info = await getInviteByCode(directCode);
        setInviteInfo(info);
        if (!info) setInviteError("Este convite expirou ou não está disponível.");
      } catch (issue) {
        setInviteError(friendlyUiError(issue, "Não foi possível abrir o convite."));
      } finally {
        setInviteBusy(false);
      }
      return;
    }
    const split = value.indexOf(".");
    if (split < 1) {
      setInviteError(
        "Confira o link ou o código do convite e tente novamente.",
      );
      return;
    }
    setInviteBusy(true);
    setInviteError("");
    setInviteInfo(null);
    setDialog("join-invite");
    try {
      const info = await getInvite(
        value.slice(0, split),
        value.slice(split + 1),
      );
      setInviteInfo(info);
      if (!info) setInviteError("Este convite expirou ou não está disponível.");
    } catch (issue) {
      setInviteError(friendlyUiError(issue, "Não foi possível abrir o convite."));
    } finally {
      setInviteBusy(false);
    }
  }
  async function joinInvite() {
    if (!inviteInfo) return;
    setInviteBusy(true);
    setInviteError("");
    try {
      await acceptInvite(userId, inviteInfo.serverId, inviteInfo.code);
      pendingServerRouteId.current = inviteInfo.serverId;
      const url = new URL(location.href);
      url.searchParams.delete("invite");
      history.replaceState(null, "", url.pathname + url.search + url.hash);
      navigate({ type: "server", serverId: inviteInfo.serverId, channelId: "" }, true);
      setDialog(null);
      setInviteInfo(null);
      setToast("Você entrou na comunidade.");
    } catch (issue) {
      setInviteError(friendlyUiError(issue, "Não foi possível entrar na comunidade."));
    } finally {
      setInviteBusy(false);
    }
  }
  function openCreateChannel(categoryId: string | null) {
    setCategoryForChannel(categoryId);
    setTargetChannel(null);
    setDialog("create-channel");
  }
  function openEditChannel(channel: Channel) {
    setTargetChannel(channel);
    setDialog("edit-channel");
  }
  function openEditCategory(category: Category) {
    setTargetCategory(category);
    setDialog("edit-category");
  }
  function onProfileSave(changes: {
    displayName: string;
    status: Presence;
    customStatus: string;
    avatarDataUrl?: string | null;
  }) {
    return onUpdateProfile(changes);
  }

  return (
    <main
      className={`workspace-shell ${activeSection === "social" ? "workspace-shell--social" : ""} ${mobileChannelsOpen ? "mobile-channels-visible" : ""} ${mobileMembersOpen ? "mobile-members-visible" : ""}`}
    >
      <ServerRail
        servers={servers}
        view={view}
        userId={userId}
        onOpenSocial={openSocial}
        onSelect={selectServer}
        onCreate={() => setDialog("create-server")}
        onSettings={() => setDialog("profile")}
        onHelp={() => setHelpOpen(true)}
        theme={theme}
        onToggleTheme={onToggleTheme}
      />
      {activeSection === "social" ? (
        <SocialSidebar
          userId={userId}
          profile={profile}
          presence={livePresence}
          servers={servers}
          onSelectServer={selectServer}
          onCreateServer={() => setDialog("create-server")}
          view={view}
          onShowFriends={() => navigate({ type: "home" })}
          onAddFriend={requestAddFriend}
          onSelectConversation={(conversation) => {
            navigate({ type: "dm", dmId: conversation.id });
            setMobileChannelsOpen(false);
          }}
          onProfile={() => setDialog("profile")}
          onLogout={onLogout}
        />
      ) : activeServer ? (
        <ChannelSidebar
          server={activeServer}
          servers={servers}
          role={activeServer.role ?? "member"}
          categories={categories}
          channels={visibleChannels}
          members={members}
          view={view}
          profile={profile}
          currentPresence={livePresence}
          onSelectChannel={(channel) => {
            setWatchScreenTarget(null);
            navigate({ type: "server", serverId: activeServer.id, channelId: channel.id });
            setMobileChannelsOpen(false);
          }}
          onWatchScreen={(channel) => {
            setWatchScreenTarget(`${activeServer.id}:${channel.id}`);
            navigate({ type: "server", serverId: activeServer.id, channelId: channel.id });
            setMobileChannelsOpen(false);
          }}
          onSelectServer={selectServer}
          onCreateServer={() => setDialog("create-server")}
          onCreateChannel={openCreateChannel}
          onCreateCategory={() => setDialog("create-category")}
          onEditServer={() => setDialog("edit-server")}
          onInvite={openInvites}
          onEditChannel={openEditChannel}
          onDeleteChannel={(channel) => void removeChannel(channel)}
          onMoveChannel={(channel, direction) =>
            void moveChannel(channel, direction)
          }
          onEditCategory={openEditCategory}
          onDeleteCategory={(category) => {
            setTargetCategory(category);
            setDialog("edit-category");
          }}
          onProfile={() => setDialog("profile")}
          onLogout={onLogout}
        />
      ) : (
        <aside className="channel-sidebar empty-sidebar">
          <div className="sidebar-brand-row">
            <BrandSymbol size={35} />
            <span>
              <b>Vorelio</b>
              <small>Seu espaço de encontro</small>
            </span>
          </div>
          <div className="empty-sidebar-copy">
            <div className="empty-sidebar-icon">
              <Users size={20} />
            </div>
            <h2>Seu espaço começa aqui.</h2>
            <p>Crie uma comunidade ou entre por um convite.</p>
            <button onClick={() => setDialog("create-server")}>
              <Plus size={15} /> Criar comunidade
            </button>
          </div>
          <div className="sidebar-account">
            <button
              className="account-profile"
              onClick={() => setDialog("profile")}
            >
              <AvatarWithStatus
                path={profile.avatarDataUrl}
                name={profile.displayName}
                seed={profile.uid}
                size="md"
                presence={livePresence}
                ringColor="var(--surface-1)"
              />
              <span>
                <b>{profile.displayName}</b>
                <small>{profile.publicId ? `ID ${profile.publicId}` : "Seu perfil"}</small>
              </span>
            </button>
            {profile.publicId && <PublicIdCopy compact publicId={profile.publicId} />}
            <button className="quiet-icon" aria-label="Sair" onClick={onLogout}>
              <LogOut size={16} />
            </button>
          </div>
        </aside>
      )}
      <section className="workspace-main">
        <div className="mobile-topbar">
          <button
            className="mobile-menu-button"
            aria-label={activeSection === "social" ? "Abrir mensagens" : "Abrir canais"}
            onClick={() => setMobileChannelsOpen(true)}
          >
            <ChevronDown size={18} />
          </button>
          <BrandSymbol size={28} />
          <b>{activeSection === "social" ? (activeConversationId ? "Mensagem direta" : "Amigos") : activeServer?.name ?? "Vorelio"}</b>
          <span />
          <button
            className="mobile-menu-button"
            aria-label={
              theme === "dark" ? "Ativar tema claro" : "Ativar tema escuro"
            }
            onClick={onToggleTheme}
          >
            {theme === "dark" ? <Sun size={16} /> : <Moon size={16} />}
          </button>
          <button className="mobile-menu-button" aria-label="Ajuda" onClick={() => setHelpOpen(true)}>
            <CircleHelp size={16} />
          </button>
          {activeSection === "servers" && <button
            className="mobile-menu-button"
            aria-label="Mostrar membros"
            onClick={() => setMobileMembersOpen(true)}
          >
            <Users size={17} />
          </button>}
        </div>
        {activeSection === "social" ? (
          activeConversationId ? (
            <ErrorBoundary
              key={activeConversationId}
              resetKey={activeConversationId}
              title="Algo deu errado ao exibir esta conversa"
              description="A DM continua disponível. Tente recarregar a conversa."
              actionLabel="Recarregar conversa"
            >
              <DirectMessageView
                conversationId={activeConversationId}
                userId={userId}
                profile={profile}
                onBack={() => navigate({ type: "home" })}
              />
            </ErrorBoundary>
          ) : (
            <FriendsHub userId={userId} onOpenConversation={(friendUid) => void openConversation(friendUid)} openAddSignal={addFriendSignal} onAddSignalHandled={markAddFriendHandled} />
          )
        ) : serversLoading || (workspaceLoading && activeServer) ? (
          <div
            className="workspace-skeleton"
            aria-busy="true"
            aria-label="Carregando comunidade"
          >
            <div className="skeleton-channel-bar" />
            <div className="skeleton-message skeleton-message--one" />
            <div className="skeleton-message skeleton-message--two" />
            <div className="skeleton-message skeleton-message--three" />
          </div>
        ) : activeServer && activeChannel?.type === "text" ? (
          <ErrorBoundary
            key={`${activeServer.id}:${activeChannel.id}`}
            resetKey={`${activeServer.id}:${activeChannel.id}`}
            title="Algo deu errado ao exibir esta conversa"
            description="O canal continua disponível. Recarregue a conversa para tentar novamente."
            actionLabel="Recarregar conversa"
          >
            <ChatView
              serverId={activeServer.id}
              channel={activeChannel}
              profile={profile}
              members={members}
              userId={userId}
              onOpenMembers={() => setMobileMembersOpen(true)}
            />
          </ErrorBoundary>
        ) : activeServer && activeChannel ? (
          <VoiceRoom
            key={`${activeServer.id}:${activeChannel.id}`}
            serverId={activeServer.id}
            channel={activeChannel}
            userId={userId}
            profile={profile}
            currentPresence={livePresence}
            members={members}
            onOpenMembers={() => setMobileMembersOpen(true)}
            autoWatchScreen={watchScreenTarget === `${activeServer.id}:${activeChannel.id}`}
            onAutoWatchConsumed={() => setWatchScreenTarget(null)}
          />
        ) : activeServer ? (
          <div className="workspace-loading">
            <span>Escolha um canal na lista.</span>
          </div>
        ) : (
          <div className="no-server-view">
            <div className="no-server-logo">
              <BrandSymbol size={53} decorative={false} />
            </div>
            <span className="eyebrow">SUA COMUNIDADE, MAIS PERTO</span>
            <h1>
              As boas conversas
              <br />
              <em>começam aqui.</em>
            </h1>
            <p>
              Crie um espaço para seu grupo ou use um convite para entrar em uma
              comunidade.
            </p>
            <div className="no-server-actions">
              <button
                className="button-primary"
                onClick={() => setDialog("create-server")}
              >
                <Plus size={16} /> Criar comunidade <ArrowRight size={15} />
              </button>
              <form
                className="invite-join-form"
                onSubmit={(event) => {
                  event.preventDefault();
                  void openInviteInput();
                }}
              >
                <Field
                  id="invite-code"
                  className="invite-join-field"
                  label="Link ou código do convite"
                >
                  <Input
                    id="invite-code"
                    value={inviteInput}
                    onChange={(event) => setInviteInput(event.target.value)}
                    placeholder="Cole um link de convite"
                    autoComplete="off"
                  />
                </Field>
                <Button
                  variant="secondary"
                  className="invite-join-submit"
                  type="submit"
                  leading={<MessageSquarePlus size={16} />}
                >
                  Entrar
                </Button>
              </form>
            </div>
            <div className="privacy-footnote">
              <Shield size={14} /> Conversas privadas para quem faz parte.
            </div>
          </div>
        )}
        {(workspaceError || serversError || profileError) && (
          <div className="workspace-inline-alert" role="status">
            {workspaceError || serversError || profileError}
          </div>
        )}
      </section>
      {activeSection === "servers" && activeServer && (
        <MemberSidebar
          members={members}
          onlineCount={onlineCount}
          currentUserId={userId}
          onOpenConversation={(uid) => void openConversation(uid)}
        />
      )}
      {!mobileChannelsOpen && !mobileMembersOpen && (
        <nav className="mobile-bottom-nav" aria-label="Navegação do espaço">
          <button onClick={() => setMobileChannelsOpen(true)}>
            <Building2 size={18} />
            <span>Espaços</span>
          </button>
          <button
            className={view.type === "dm" || view.type === "server" ? "mobile-bottom-nav__active" : ""}
            aria-current={view.type === "dm" || view.type === "server" ? "page" : undefined}
            onClick={() => {
              setMobileChannelsOpen(false);
              setMobileMembersOpen(false);
            }}
          >
            <MessageCircle size={18} />
            <span>Chat</span>
          </button>
          <button
            className={view.type === "home" ? "mobile-bottom-nav__active" : ""}
            aria-current={view.type === "home" ? "page" : undefined}
            onClick={() => { navigate({ type: "home" }); setMobileChannelsOpen(true); }}
          >
            <Users size={18} />
            <span>Amigos</span>
          </button>
          <button onClick={() => setDialog("profile")}>
            <UserRound size={18} />
            <span>Perfil</span>
          </button>
        </nav>
      )}
      {(mobileChannelsOpen || mobileMembersOpen) && (
        <button
          className="workspace-scrim"
          aria-label="Fechar painel"
          onClick={() => {
            setMobileChannelsOpen(false);
            setMobileMembersOpen(false);
          }}
        />
      )}
      {dialog === "create-server" && (
        <ServerDialog
          server={null}
          onClose={() => setDialog(null)}
          onSubmit={submitServer}
        />
      )}
      {dialog === "edit-server" && activeServer && (
        <ServerDialog
          server={activeServer}
          onClose={() => setDialog(null)}
          onSubmit={submitServer}
          onDelete={() => void removeServer()}
        />
      )}
      {(dialog === "create-channel" || dialog === "edit-channel") && (
        <ChannelDialog
          channel={dialog === "edit-channel" ? targetChannel : null}
          categories={categories}
          defaultCategoryId={categoryForChannel}
          onClose={() => {
            setDialog(null);
            setTargetChannel(null);
          }}
          onSubmit={dialog === "edit-channel" ? saveChannel : addChannel}
        />
      )}
      {(dialog === "create-category" || dialog === "edit-category") && (
        <CategoryDialog
          category={dialog === "edit-category" ? targetCategory : null}
          onClose={() => {
            setDialog(null);
            setTargetCategory(null);
          }}
          onSubmit={dialog === "edit-category" ? saveCategory : addCategory}
          onDelete={
            dialog === "edit-category" && targetCategory
              ? async () => {
                  await removeCategory(targetCategory);
                }
              : undefined
          }
        />
      )}
      {dialog === "profile" && (
        <ProfileDialog
          profile={profile}
          onClose={() => setDialog(null)}
          onSave={onProfileSave}
        />
      )}
      {dialog === "invite" && activeServer && (
        <InviteDialog
          userId={userId}
          serverName={activeServer.name}
          invites={inviteRecords}
          busy={inviteBusy}
          error={inviteError}
          onCreate={makeInvite}
          onCopy={copyInvite}
          onRevoke={revokeInvite}
          onSend={sendInvitesToFriends}
          onClose={() => {
            setDialog(null);
            setInviteError("");
          }}
        />
      )}
      {dialog === "join-invite" && (
        <InviteJoinDialog
          invite={inviteInfo}
          onClose={() => {
            setDialog(null);
            const url = new URL(location.href);
            url.searchParams.delete("invite");
            history.replaceState(
              null,
              "",
              url.pathname + url.search + url.hash,
            );
          }}
          onJoin={() => void joinInvite()}
          busy={inviteBusy}
          error={inviteError}
        />
      )}
      {toast && (
        <div className="workspace-toast" role="status">
          <Check size={15} />
          {toast}
        </div>
      )}
      {helpOpen && <HelpDialog onClose={() => setHelpOpen(false)} />}
      {inviteError && dialog !== "join-invite" && dialog !== "invite" && (
        <div className="workspace-toast workspace-toast-error" role="alert">
          {inviteError}
          <button onClick={() => setInviteError("")}>×</button>
        </div>
      )}
    </main>
  );
}
