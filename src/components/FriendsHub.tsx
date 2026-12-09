import { useEffect, useMemo, useState, type FormEvent } from "react";
import { Check, MessageCircle, Search, UserMinus, UserPlus, UserRoundX, X } from "lucide-react";
import { Avatar } from "./Avatar";
import { AvatarWithStatus } from "./AvatarWithStatus";
import { Button } from "./ui/Button";
import { Input } from "./ui/Input";
import { subscribePresence } from "../hooks/usePresence";
import {
  acceptFriendRequest,
  addFriendByPublicId,
  blockUser,
  declineFriendRequest,
  getProfiles,
  removeFriend,
  subscribeBlocked,
  subscribeFriendRequests,
  subscribeFriends,
  socialErrorMessage,
  unblockUser,
} from "../services/social";
import type { FriendLink, FriendRequest, LivePresence, UserProfile } from "../types/models";

type Tab = "all" | "friends" | "online" | "pending" | "blocked";

function isOnline(state: LivePresence | undefined) {
  return state === "online" || state === "idle" || state === "dnd";
}

function presenceLabel(state: LivePresence | undefined) {
  if (state === "online") return "Online";
  if (state === "idle") return "Ausente";
  if (state === "dnd") return "Não perturbe";
  return "Offline";
}

export function FriendsHub({
  userId,
  onOpenConversation,
  onPendingCount,
}: {
  userId: string;
  onOpenConversation: (friendUid: string) => void;
  onPendingCount?: (count: number) => void;
}) {
  const [tab, setTab] = useState<Tab>("all");
  const [friends, setFriends] = useState<FriendLink[]>([]);
  const [incoming, setIncoming] = useState<FriendRequest[]>([]);
  const [outgoing, setOutgoing] = useState<FriendRequest[]>([]);
  const [blocked, setBlocked] = useState<string[]>([]);
  const [profiles, setProfiles] = useState<Map<string, UserProfile>>(new Map());
  const [presence, setPresence] = useState<Record<string, LivePresence>>({});
  const [queryText, setQueryText] = useState("");
  const [publicId, setPublicId] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    const fail = (issue: Error) => {
      if (active) {
        setError(socialErrorMessage(issue, "Não foi possível carregar suas conexões."));
        setLoading(false);
      }
    };
    const stopFriends = subscribeFriends(userId, (value) => {
      if (active) { setFriends(value); setLoading(false); }
    }, fail);
    const stopRequests = subscribeFriendRequests(userId, (received, sent) => {
      if (!active) return;
      setIncoming(received);
      setOutgoing(sent);
      onPendingCount?.(received.length);
    }, fail);
    const stopBlocked = subscribeBlocked(userId, (value) => {
      if (active) setBlocked(value);
    }, fail);
    return () => {
      active = false;
      stopFriends();
      stopRequests();
      stopBlocked();
    };
  }, [userId, onPendingCount]);

  const profileUids = useMemo(() => [...new Set([
    ...friends.map((friend) => friend.uid),
    ...incoming.map((request) => request.from),
    ...outgoing.map((request) => request.to),
    ...blocked,
  ])], [friends, incoming, outgoing, blocked]);
  useEffect(() => {
    let active = true;
    if (!profileUids.length) { setProfiles(new Map()); return; }
    void getProfiles(profileUids).then((value) => { if (active) setProfiles(value); }).catch(() => undefined);
    return () => { active = false; };
  }, [profileUids.join("|")]);

  const friendKey = friends.map((friend) => friend.uid).sort().join("|");
  useEffect(() => {
    const friendIds = friendKey ? friendKey.split("|") : [];
    if (!friendIds.length) { setPresence({}); return; }
    const stops = friendIds.map((uid) => subscribePresence(uid, (state) => {
      setPresence((current) => current[uid] === state ? current : { ...current, [uid]: state });
    }));
    return () => stops.forEach((stop) => stop());
  }, [friendKey]);

  const visibleFriends = useMemo(() => {
    let result = friends;
    if (tab === "online") result = result.filter((friend) => isOnline(presence[friend.uid]));
    const search = queryText.trim().toLocaleLowerCase("pt-BR");
    if (search) result = result.filter((friend) => {
      const profile = profiles.get(friend.uid);
      return profile?.displayName.toLocaleLowerCase("pt-BR").includes(search)
        || profile?.publicId.toLocaleLowerCase().includes(search);
    });
    return result;
  }, [friends, tab, presence, queryText, profiles]);

  async function runAction(action: () => Promise<void>, success?: string) {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await action();
      if (success) setNotice(success);
    } catch (issue) {
      setError(socialErrorMessage(issue, "A ação não pôde ser concluída."));
    } finally {
      setBusy(false);
    }
  }

  async function addFriend(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await runAction(async () => {
      await addFriendByPublicId(userId, publicId);
      setPublicId("");
    }, "Pedido enviado.");
  }

  return (
    <section className="friends-page">
      <header className="friends-header">
        <div>
          <span className="eyebrow">SUA REDE</span>
          <h1>Amigos</h1>
          <p>Encontre pessoas pelo ID público e mantenha suas conversas por perto.</p>
        </div>
        <form className="friend-add-form" onSubmit={(event) => void addFriend(event)}>
          <div className="friend-add-form__field">
            <label htmlFor="friend-public-id">Adicionar pelo ID</label>
            <div className="friend-add-input">
              <Input
                id="friend-public-id"
                value={publicId}
                onChange={(event) => setPublicId(event.target.value.toUpperCase().replace(/[^A-HJ-KM-NP-Z2-9]/g, "").slice(0, 8))}
                placeholder="ABCD2345"
                maxLength={8}
                autoComplete="off"
              />
              <Button type="submit" disabled={busy || publicId.length !== 8} leading={<UserPlus size={16} />}>
                Adicionar
              </Button>
            </div>
          </div>
        </form>
      </header>

      {error && <div className="social-alert social-alert--error" role="alert">{error}</div>}
      {notice && <div className="social-alert social-alert--success" role="status">{notice}</div>}

      <div className="friends-toolbar">
        <div className="friends-tabs" role="tablist" aria-label="Filtrar amigos">
          <button role="tab" aria-selected={tab === "all"} className={tab === "all" ? "is-active" : ""} onClick={() => setTab("all")}>Todos <span>{friends.length + incoming.length}</span></button>
          <button role="tab" aria-selected={tab === "friends"} className={tab === "friends" ? "is-active" : ""} onClick={() => setTab("friends")}>Amigos</button>
          <button role="tab" aria-selected={tab === "online"} className={tab === "online" ? "is-active" : ""} onClick={() => setTab("online")}>Online</button>
          <button role="tab" aria-selected={tab === "pending"} className={tab === "pending" ? "is-active" : ""} onClick={() => setTab("pending")}>Pendentes {(incoming.length + outgoing.length) > 0 && <span>{incoming.length + outgoing.length}</span>}</button>
          <button role="tab" aria-selected={tab === "blocked"} className={tab === "blocked" ? "is-active" : ""} onClick={() => setTab("blocked")}>Bloqueados</button>
        </div>
        {(tab === "all" || tab === "friends" || tab === "online") && (
          <label className="friends-search">
            <Search size={15} aria-hidden="true" />
            <input value={queryText} onChange={(event) => setQueryText(event.target.value)} placeholder="Buscar amigos" aria-label="Buscar amigos" />
          </label>
        )}
      </div>

      {loading ? <div className="friends-empty">Carregando amigos…</div> : tab === "pending" ? (
        <div className="friends-list">
          {incoming.map((request) => <RequestRow key={request.id} request={request} profile={profiles.get(request.from)} kind="incoming" busy={busy} onAccept={() => void runAction(() => acceptFriendRequest(userId, request.id), "Pedido aceito.")} onDismiss={() => void runAction(() => declineFriendRequest(userId, request.id))} />)}
          {outgoing.map((request) => <RequestRow key={request.id} request={request} profile={profiles.get(request.to)} kind="outgoing" busy={busy} onDismiss={() => void runAction(() => declineFriendRequest(userId, request.id))} />)}
          {!incoming.length && !outgoing.length && <div className="friends-empty"><UserPlus size={24} /><b>Nenhum pedido pendente</b><span>Quando alguém adicionar você, aparecerá aqui.</span></div>}
        </div>
      ) : tab === "blocked" ? (
        <div className="friends-list">
          {blocked.map((uid) => <FriendRow key={uid} profile={profiles.get(uid)} uid={uid} state="offline" kind="blocked" busy={busy} onUnblock={() => void runAction(() => unblockUser(userId, uid), "Pessoa desbloqueada.")} />)}
          {!blocked.length && <div className="friends-empty"><UserRoundX size={24} /><b>Nenhuma pessoa bloqueada</b><span>Seus bloqueios aparecerão nesta lista.</span></div>}
        </div>
      ) : (
        <div className="friends-list">
          {tab === "all" && incoming.map((request) => <RequestRow key={request.id} request={request} profile={profiles.get(request.from)} kind="incoming" busy={busy} onAccept={() => void runAction(() => acceptFriendRequest(userId, request.id), "Pedido aceito.")} onDismiss={() => void runAction(() => declineFriendRequest(userId, request.id))} />)}
          {tab === "all" && outgoing.map((request) => <RequestRow key={request.id} request={request} profile={profiles.get(request.to)} kind="outgoing" busy={busy} onDismiss={() => void runAction(() => declineFriendRequest(userId, request.id))} />)}
          {visibleFriends.map((friend) => <FriendRow key={friend.uid} uid={friend.uid} profile={profiles.get(friend.uid)} state={presence[friend.uid]} kind="friend" busy={busy} onMessage={() => onOpenConversation(friend.uid)} onRemove={() => void runAction(() => removeFriend(userId, friend.uid), "Amizade removida.")} onBlock={() => void runAction(() => blockUser(userId, friend.uid), "Pessoa bloqueada.")} />)}
          {!visibleFriends.length && <div className="friends-empty"><UsersIcon /><b>{tab === "online" ? "Ninguém online agora" : queryText ? "Nenhum resultado" : "Sua lista começa aqui"}</b><span>{queryText ? "Tente outro nome ou ID." : "Adicione alguém pelo ID público acima."}</span></div>}
        </div>
      )}
    </section>
  );
}

function UsersIcon() { return <UserPlus size={24} aria-hidden="true" />; }

function RequestRow({
  request,
  profile,
  kind,
  busy,
  onAccept,
  onDismiss,
}: {
  request: FriendRequest;
  profile?: UserProfile;
  kind: "incoming" | "outgoing";
  busy: boolean;
  onAccept?: () => void;
  onDismiss: () => void;
}) {
  return (
    <article className="friend-row">
      <Avatar path={profile?.avatarDataUrl} name={profile?.displayName ?? "Pessoa"} seed={request.from} size="md" />
      <div className="friend-row__identity"><b>{profile?.displayName ?? "Pessoa"}</b><span>{kind === "incoming" ? "Quer adicionar você" : "Pedido enviado"}{profile?.publicId ? ` · ID ${profile.publicId}` : ""}</span></div>
      {kind === "incoming" && onAccept && <button className="social-icon-button social-icon-button--accept" disabled={busy} onClick={onAccept} aria-label="Aceitar pedido"><Check size={17} /></button>}
      <button className="social-icon-button" disabled={busy} onClick={onDismiss} aria-label={kind === "incoming" ? "Recusar pedido" : "Cancelar pedido"}><X size={17} /></button>
    </article>
  );
}

function FriendRow({
  uid,
  profile,
  state,
  kind,
  busy,
  onMessage,
  onRemove,
  onBlock,
  onUnblock,
}: {
  uid: string;
  profile?: UserProfile;
  state: LivePresence | undefined;
  kind: "friend" | "blocked";
  busy: boolean;
  onMessage?: () => void;
  onRemove?: () => void;
  onBlock?: () => void;
  onUnblock?: () => void;
}) {
  return (
    <article className="friend-row">
      <AvatarWithStatus path={profile?.avatarDataUrl} name={profile?.displayName ?? "Pessoa"} seed={uid} size="md" presence={state ?? "offline"} ringColor="var(--bg)" />
      <div className="friend-row__identity"><b>{profile?.displayName ?? "Pessoa"}</b><span>{kind === "blocked" ? "Bloqueado" : `${presenceLabel(state)}${profile?.publicId ? ` · ID ${profile.publicId}` : ""}`}</span></div>
      <div className="friend-row__actions">
        {kind === "blocked" ? <button className="social-icon-button" disabled={busy} onClick={onUnblock} aria-label="Desbloquear pessoa"><Check size={17} /></button> : <>
          <button className="social-icon-button social-icon-button--message" onClick={onMessage} aria-label={`Enviar mensagem para ${profile?.displayName ?? "pessoa"}`}><MessageCircle size={17} /></button>
          <button className="social-icon-button" disabled={busy} onClick={onRemove} aria-label="Remover amizade"><UserMinus size={17} /></button>
          <button className="social-icon-button" disabled={busy} onClick={onBlock} aria-label="Bloquear pessoa"><UserRoundX size={17} /></button>
        </>}
      </div>
    </article>
  );
}
