import { useEffect, useMemo, useState, type FormEvent } from "react";
import { AlertCircle, Check, MessageCircle, RotateCcw, Search, UserMinus, UserPlus, UserRoundX, X } from "lucide-react";
import { Avatar } from "./Avatar";
import { AvatarWithStatus } from "./AvatarWithStatus";
import { Button } from "./ui/Button";
import { Field } from "./ui/Field";
import { Input } from "./ui/Input";
import { Modal } from "./ui/Modal";
import { subscribePresence } from "../hooks/usePresence";
import {
  acceptFriendRequest,
  addFriendByPublicId,
  blockUser,
  declineFriendRequest,
  removeFriend,
  subscribeBlocked,
  subscribeFriendRequests,
  subscribeFriends,
  subscribeProfiles,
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
  openAddSignal = 0,
  onAddSignalHandled,
}: {
  userId: string;
  onOpenConversation: (friendUid: string) => void;
  onPendingCount?: (count: number) => void;
  openAddSignal?: number;
  onAddSignalHandled?: () => void;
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
  const [addOpen, setAddOpen] = useState(false);
  const [addError, setAddError] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [loadErrors, setLoadErrors] = useState<Record<string, string>>({});
  const [retryVersion, setRetryVersion] = useState(0);
  const [notice, setNotice] = useState("");
  const [loading, setLoading] = useState(true);
  const loadError = Object.values(loadErrors)[0] ?? "";

  useEffect(() => {
    if (openAddSignal > 0) {
      setAddOpen(true);
      onAddSignalHandled?.();
    }
  }, [openAddSignal, onAddSignalHandled]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setLoadErrors({});
    let friendsReady = false;
    let requestsReady = false;
    let blockedReady = false;
    const finishLoading = () => { if (active && friendsReady && requestsReady && blockedReady) setLoading(false); };
    const fail = (key: string) => (issue: Error) => {
      if (!active) return;
      console.error(`[Vorelio] ${key} listener failed`, {
        code: "code" in issue ? String((issue as Error & { code?: unknown }).code ?? "unknown") : "unknown",
        message: issue.message,
      });
      setLoadErrors((current) => ({ ...current, [key]: socialErrorMessage(issue, "Não foi possível carregar esta lista.") }));
      setLoading(false);
    };
    const clear = (key: string) => setLoadErrors((current) => {
      if (!(key in current)) return current;
      const next = { ...current };
      delete next[key];
      return next;
    });
    const stopFriends = subscribeFriends(userId, (value) => {
      if (active) { setFriends(value); friendsReady = true; finishLoading(); clear("friends"); }
    }, fail("friends"));
    const stopRequests = subscribeFriendRequests(userId, (received, sent) => {
      if (!active) return;
      setIncoming(received);
      setOutgoing(sent);
      requestsReady = true;
      finishLoading();
      clear("requests");
      onPendingCount?.(received.length);
    }, fail("requests"));
    const stopBlocked = subscribeBlocked(userId, (value) => {
      if (active) { setBlocked(value); blockedReady = true; finishLoading(); clear("blocked"); }
    }, fail("blocked"));
    return () => {
      active = false;
      stopFriends();
      stopRequests();
      stopBlocked();
    };
  }, [userId, onPendingCount, retryVersion]);

  const profileUids = useMemo(() => [...new Set([
    ...friends.map((friend) => friend.uid),
    ...incoming.map((request) => request.from),
    ...outgoing.map((request) => request.to),
    ...blocked,
  ])], [friends, incoming, outgoing, blocked]);
  useEffect(() => {
    if (!profileUids.length) {
      setProfiles(new Map());
      setLoadErrors((current) => { const next = { ...current }; delete next.profiles; return next; });
      return;
    }
    try {
      return subscribeProfiles(profileUids, (value) => {
        setProfiles(value);
      }, (issue) => {
        console.error("[Vorelio] user profile listener failed", { code: "code" in issue ? String((issue as Error & { code?: unknown }).code ?? "unknown") : "unknown", message: issue.message });
        setLoadErrors((current) => ({ ...current, profiles: socialErrorMessage(issue, "Não foi possível carregar os perfis." ) }));
      });
    } catch (issue) {
      setLoadErrors((current) => ({ ...current, profiles: socialErrorMessage(issue, "Não foi possível carregar os perfis.") }));
      return;
    }
  }, [profileUids.join("|"), retryVersion]);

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
    setBusy(true);
    setAddError("");
    try {
      await addFriendByPublicId(userId, publicId);
      setPublicId("");
      setAddOpen(false);
      setNotice("Pedido de amizade enviado.");
    } catch (issue) {
      setAddError(socialErrorMessage(issue, "Não foi possível enviar o pedido. A conta pode estar indisponível."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="friends-page">
      <header className="friends-header">
        <div>
          <span className="eyebrow">SUA REDE</span>
          <h1>Amigos</h1>
          <p>Encontre pessoas pelo ID público e mantenha suas conversas por perto.</p>
        </div>
        <Button type="button" onClick={() => { setAddError(""); setAddOpen(true); }} leading={<UserPlus size={16} />}>
          Adicionar amigo
        </Button>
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

      {loading ? <div className="friends-skeleton" aria-label="Carregando conexões"><i /><i /><i /></div> : loadError ? (
        <div className="friends-load-error" role="alert">
          <AlertCircle size={18} /><span>{loadError}</span>
          <Button variant="secondary" size="sm" onClick={() => setRetryVersion((value) => value + 1)} leading={<RotateCcw size={14} />}>Tentar novamente</Button>
        </div>
      ) : tab === "pending" ? (
        <div className="friends-list">
          {incoming.map((request) => <RequestRow key={request.id} request={request} profile={profiles.get(request.from)} kind="incoming" busy={busy} onAccept={() => void runAction(() => acceptFriendRequest(userId, request.id), "Pedido aceito.")} onDismiss={() => void runAction(() => declineFriendRequest(userId, request.id))} />)}
          {outgoing.map((request) => <RequestRow key={request.id} request={request} profile={profiles.get(request.to)} kind="outgoing" busy={busy} onDismiss={() => void runAction(() => declineFriendRequest(userId, request.id))} />)}
          {!error && !incoming.length && !outgoing.length && <div className="friends-empty"><UserPlus size={24} /><b>Nenhum pedido pendente</b><span>Quando alguém adicionar você, aparecerá aqui.</span></div>}
        </div>
      ) : tab === "blocked" ? (
        <div className="friends-list">
          {blocked.map((uid) => <FriendRow key={uid} profile={profiles.get(uid)} uid={uid} state="offline" kind="blocked" busy={busy} onUnblock={() => void runAction(() => unblockUser(userId, uid), "Pessoa desbloqueada.")} />)}
          {!error && !blocked.length && <div className="friends-empty"><UserRoundX size={24} /><b>Nenhuma pessoa bloqueada</b><span>Seus bloqueios aparecerão nesta lista.</span></div>}
        </div>
      ) : (
        <div className="friends-list">
          {tab === "all" && incoming.map((request) => <RequestRow key={request.id} request={request} profile={profiles.get(request.from)} kind="incoming" busy={busy} onAccept={() => void runAction(() => acceptFriendRequest(userId, request.id), "Pedido aceito.")} onDismiss={() => void runAction(() => declineFriendRequest(userId, request.id))} />)}
          {tab === "all" && outgoing.map((request) => <RequestRow key={request.id} request={request} profile={profiles.get(request.to)} kind="outgoing" busy={busy} onDismiss={() => void runAction(() => declineFriendRequest(userId, request.id))} />)}
          {visibleFriends.map((friend) => <FriendRow key={friend.uid} uid={friend.uid} profile={profiles.get(friend.uid)} state={presence[friend.uid]} kind="friend" busy={busy} onMessage={() => onOpenConversation(friend.uid)} onRemove={() => { const name = profiles.get(friend.uid)?.displayName ?? "esta pessoa"; if (window.confirm(`Remover ${name} da sua lista de amigos?`)) void runAction(() => removeFriend(userId, friend.uid), "Amizade removida."); }} onBlock={() => void runAction(() => blockUser(userId, friend.uid), "Pessoa bloqueada.")} />)}
          {!error && !visibleFriends.length && <div className="friends-empty"><UsersIcon /><b>{tab === "online" ? "Ninguém online agora" : queryText ? "Nenhum resultado" : "Sua lista começa aqui"}</b><span>{queryText ? "Tente outro nome ou ID." : "Adicione alguém pelo ID público acima."}</span></div>}
        </div>
      )}
      {addOpen && (
        <Modal label="Adicionar amigo" onClose={() => { setAddOpen(false); setAddError(""); }}>
          <div className="friend-add-dialog">
            <span className="eyebrow">CONEXÕES</span>
            <h2>Adicionar amigo</h2>
            <p>Digite o ID público de 8 caracteres. Espaços são ignorados.</p>
            <form className="u-stack" onSubmit={(event) => void addFriend(event)}>
              <Field id="friend-public-id" label="ID público" error={addError} help="Letras maiúsculas e números; sem 0, O, 1, I ou L.">
                <Input
                  id="friend-public-id"
                  data-autofocus
                  value={publicId}
                  onChange={(event) => setPublicId(event.target.value.toUpperCase().replace(/\s/g, "").replace(/[^A-HJ-KM-NP-Z2-9]/g, "").slice(0, 8))}
                  placeholder="ABCD2345"
                  maxLength={8}
                  autoComplete="off"
                />
              </Field>
              <div className="friend-add-dialog__actions">
                <Button type="button" variant="ghost" onClick={() => setAddOpen(false)}>Cancelar</Button>
                <Button type="submit" disabled={busy || publicId.length !== 8} leading={<UserPlus size={15} />}>
                  {busy ? "Enviando…" : "Enviar pedido"}
                </Button>
              </div>
            </form>
          </div>
        </Modal>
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
