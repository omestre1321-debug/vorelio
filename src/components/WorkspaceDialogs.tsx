import { useEffect, useState, type FormEvent } from "react";
import {
  ArrowRight,
  Check,
  Copy,
  Link2,
  LoaderCircle,
  LockKeyhole,
  Plus,
  RotateCcw,
  Send,
  Trash2,
} from "lucide-react";
import type {
  Category,
  Channel,
  ChannelType,
  Invite,
  InviteCardData,
  Presence,
  Server,
  UserProfile,
} from "../types/models";
import { AvatarUpload } from "./ui/AvatarUpload";
import { ServerIcon } from "./ServerIcon";
import { PublicIdCopy } from "./ui/PublicIdCopy";
import { Button } from "./ui/Button";
import { Field } from "./ui/Field";
import { Input } from "./ui/Input";
import { Modal } from "./ui/Modal";
import { Stack } from "./ui/Layout";
import { Select } from "./ui/Select";
import { Textarea } from "./ui/Textarea";
import { Avatar } from "./Avatar";
import { subscribeFriends, subscribeProfiles, socialErrorMessage } from "../services/social";
import { invitePath } from "../utils/inviteRoute";
import { friendlyUiError } from "../copy";

function ModalHeading({
  eyebrow,
  title,
  description,
}: {
  eyebrow: string;
  title: string;
  description: string;
}) {
  return (
    <Stack as="header" className="modal-header" gap={2}>
      <span className="modal-eyebrow">{eyebrow}</span>
      <h2 className="modal-title">{title}</h2>
      <p className="modal-description">{description}</p>
    </Stack>
  );
}

function ModalError({ children }: { children: string }) {
  return (
    <p className="modal-error" role="alert">
      {children}
    </p>
  );
}

export function ServerDialog({
  server,
  onClose,
  onSubmit,
  onDelete,
}: {
  server: Server | null;
  onClose: () => void;
  onSubmit: (values: {
    name: string;
    description: string;
    iconDataUrl?: string | null;
  }) => Promise<void>;
  onDelete?: () => void;
}) {
  const [name, setName] = useState(server?.name ?? "");
  const [description, setDescription] = useState(server?.description ?? "");
  const [iconDataUrl, setIconDataUrl] = useState(server?.iconDataUrl ?? null);
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");
  const [nameError, setNameError] = useState("");

  async function uploadIcon(dataUrl: string) {
    setUploading(true);
    try { setIconDataUrl(dataUrl); }
    finally { setUploading(false); }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const cleanName = name.trim();
    if (cleanName.length < 2 || cleanName.length > 64) {
      setNameError("O nome precisa ter entre 2 e 64 caracteres.");
      return;
    }
    setNameError("");
    setBusy(true);
    setError("");
    try {
      await onSubmit({
        name: cleanName,
        description: description.trim(),
        iconDataUrl,
      });
      onClose();
    } catch (issue) {
      setError(friendlyUiError(issue, "Não foi possível salvar a comunidade."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal
      label={server ? "Configurar comunidade" : "Criar comunidade"}
      onClose={onClose}
    >
      <ModalHeading
        eyebrow={
          server ? "PERSONALIZE SEU ESPAÇO" : "UM NOVO PONTO DE ENCONTRO"
        }
        title={server ? "Configurar comunidade" : "Criar comunidade"}
        description={
          server
            ? "Ajuste as informações que apresentam sua comunidade."
            : "Escolha um nome e comece com um espaço só seu."
        }
      />
      <form
        className="modal-form u-stack"
        onSubmit={(event) => void submit(event)}
        noValidate
      >
        {server && (
          <Field
            id="server-icon"
            label="Imagem da comunidade"
            help="Escolha uma imagem para representar sua comunidade."
          >
            <AvatarUpload
              id="server-icon"
              name={name || server.name}
              seed={server.id}
              value={iconDataUrl}
              shape="rounded"
              size="md"
              maxBytes={120 * 1024}
              onUpload={uploadIcon}
            />
          </Field>
        )}
        <Field id="server-name" label="Nome" error={nameError}>
          <Input
            id="server-name"
            autoFocus
            data-autofocus
            value={name}
            onChange={(event) => {
              setName(event.target.value);
              setNameError("");
            }}
            minLength={2}
            maxLength={64}
            placeholder="Ex.: Clube da madrugada"
            required
            invalid={Boolean(nameError)}
          />
        </Field>
        <Field
          id="server-description"
          label="Descrição"
          optional
          help="Até 220 caracteres. Ajude as pessoas a entenderem o propósito do espaço."
        >
          <Textarea
            id="server-description"
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            maxLength={220}
            rows={4}
            placeholder="O que sua comunidade faz em conjunto?"
          />
        </Field>
        {error && <ModalError>{error}</ModalError>}
        <Button
          className="modal-submit"
          type="submit"
          size="lg"
          disabled={busy || uploading}
          leading={
            busy || uploading ? (
              <LoaderCircle className="spin" size={16} />
            ) : server ? (
              <Check size={16} />
            ) : (
              <Plus size={16} />
            )
          }
          trailing={!busy && !uploading && <ArrowRight size={16} />}
        >
          {busy
            ? "Salvando…"
            : server
              ? "Salvar alterações"
              : "Criar comunidade"}
        </Button>
      </form>
      {server && onDelete && (
        <Button
          className="modal-danger-action"
          variant="danger"
          size="sm"
          onClick={onDelete}
        >
          Excluir comunidade e seus dados
        </Button>
      )}
    </Modal>
  );
}

export function ChannelDialog({
  channel,
  categories,
  defaultCategoryId,
  onClose,
  onSubmit,
}: {
  channel: Channel | null;
  categories: Category[];
  defaultCategoryId: string | null;
  onClose: () => void;
  onSubmit: (values: {
    name: string;
    type: ChannelType;
    categoryId: string | null;
  }) => Promise<void>;
}) {
  const [name, setName] = useState(channel?.name ?? "");
  const [type, setType] = useState<ChannelType>(channel?.type ?? "text");
  const [categoryId, setCategoryId] = useState(
    channel?.categoryId ?? defaultCategoryId ?? categories[0]?.id ?? "",
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [nameError, setNameError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const cleanName = name.trim();
    if (cleanName.length < 2 || cleanName.length > 48) {
      setNameError("Use um nome entre 2 e 48 caracteres.");
      return;
    }
    setNameError("");
    setBusy(true);
    setError("");
    try {
      await onSubmit({ name: cleanName, type, categoryId: categoryId || null });
      onClose();
    } catch (issue) {
      setError(friendlyUiError(issue, "Não foi possível salvar o canal."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal
      label={channel ? "Editar canal" : "Adicionar canal"}
      onClose={onClose}
    >
      <ModalHeading
        eyebrow="ORGANIZE AS CONVERSAS"
        title={channel ? "Editar canal" : "Adicionar canal"}
        description="Um assunto, um lugar próprio para continuar."
      />
      <form
        className="modal-form u-stack"
        onSubmit={(event) => void submit(event)}
        noValidate
      >
        <Field
          id="channel-name"
          label="Nome do canal"
          error={nameError}
          help="Use um nome curto e fácil de encontrar."
        >
          <Input
            id="channel-name"
            autoFocus
            data-autofocus
            value={name}
            onChange={(event) => {
              setName(event.target.value);
              setNameError("");
            }}
            minLength={2}
            maxLength={48}
            placeholder="ex.: ideias-e-planos"
            required
            invalid={Boolean(nameError)}
          />
        </Field>
        <Field id="channel-type" label="Tipo">
          <Select
            id="channel-type"
            value={type}
            onChange={(event) => setType(event.target.value as ChannelType)}
            disabled={Boolean(channel)}
            options={[
              { value: "text", label: "Texto" },
              { value: "voice", label: "Voz" },
              { value: "stage", label: "Palco e tela" },
            ]}
          />
        </Field>
        <Field id="channel-category" label="Categoria" optional>
          <Select
            id="channel-category"
            value={categoryId}
            onChange={(event) => setCategoryId(event.target.value)}
            options={[
              { value: "", label: "Sem categoria" },
              ...categories.map((category) => ({
                value: category.id,
                label: category.name,
              })),
            ]}
          />
        </Field>
        {error && <ModalError>{error}</ModalError>}
        <Button
          className="modal-submit"
          type="submit"
          size="lg"
          disabled={busy}
          leading={
            busy ? (
              <LoaderCircle className="spin" size={16} />
            ) : (
              <Plus size={16} />
            )
          }
          trailing={!busy && <ArrowRight size={16} />}
        >
          {busy ? "Salvando…" : channel ? "Salvar canal" : "Criar canal"}
        </Button>
      </form>
    </Modal>
  );
}

export function CategoryDialog({
  category,
  onClose,
  onSubmit,
  onDelete,
}: {
  category: Category | null;
  onClose: () => void;
  onSubmit: (value: { name: string }) => Promise<void>;
  onDelete?: () => Promise<void>;
}) {
  const [name, setName] = useState(category?.name ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [nameError, setNameError] = useState("");
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (name.trim().length < 1 || name.trim().length > 48) {
      setNameError("Use um nome de até 48 caracteres.");
      return;
    }
    setBusy(true);
    setError("");
    setNameError("");
    try {
      await onSubmit({ name: name.trim() });
      onClose();
    } catch (issue) {
      setError(friendlyUiError(issue, "Não foi possível salvar a categoria."));
    } finally {
      setBusy(false);
    }
  }
  return (
    <Modal
      label={category ? "Editar categoria" : "Nova categoria"}
      onClose={onClose}
    >
      <ModalHeading
        eyebrow="ORGANIZAÇÃO"
        title={category ? "Editar categoria" : "Nova categoria"}
        description="Agrupe os canais para manter a conversa simples."
      />
      <form
        className="modal-form u-stack"
        onSubmit={(event) => void submit(event)}
        noValidate
      >
        <Field id="category-name" label="Nome" error={nameError}>
          <Input
            id="category-name"
            autoFocus
            data-autofocus
            value={name}
            onChange={(event) => {
              setName(event.target.value);
              setNameError("");
            }}
            maxLength={48}
            required
            invalid={Boolean(nameError)}
          />
        </Field>
        {error && <ModalError>{error}</ModalError>}
        <Button
          className="modal-submit"
          type="submit"
          size="lg"
          disabled={busy}
          leading={
            busy ? (
              <LoaderCircle className="spin" size={16} />
            ) : (
              <Check size={16} />
            )
          }
        >
          {busy ? "Salvando…" : "Salvar categoria"}
        </Button>
      </form>
      {category && onDelete && (
        <Button
          className="modal-danger-action"
          variant="danger"
          size="sm"
          disabled={busy}
          onClick={() => {
            if (
              window.confirm(
                `Excluir “${category.name}”? Os canais ficarão sem categoria.`,
              )
            ) {
              void onDelete()
                .then(onClose)
                .catch((issue) =>
                  setError(
                    friendlyUiError(issue, "Não foi possível excluir a categoria."),
                  ),
                );
            }
          }}
        >
          Excluir categoria
        </Button>
      )}
    </Modal>
  );
}

export function ProfileDialog({
  profile,
  onClose,
  onSave,
}: {
  profile: UserProfile;
  onClose: () => void;
  onSave: (changes: {
    displayName: string;
    status: Presence;
    customStatus: string;
    avatarDataUrl?: string | null;
  }) => Promise<void>;
}) {
  const [name, setName] = useState(profile.displayName);
  const [status, setStatus] = useState<Presence>(profile.status);
  const [customStatus, setCustomStatus] = useState(profile.customStatus);
  const [avatarDataUrl, setAvatarDataUrl] = useState(profile.avatarDataUrl);
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");
  const [nameError, setNameError] = useState("");

  async function uploadAvatar(dataUrl: string) {
    setUploading(true);
    try { setAvatarDataUrl(dataUrl); }
    finally { setUploading(false); }
  }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const cleanName = name.trim();
    if (cleanName.length < 2 || cleanName.length > 32) {
      setNameError("O nome precisa ter entre 2 e 32 caracteres.");
      return;
    }
    setBusy(true);
    setNameError("");
    setError("");
    try {
      await onSave({
        displayName: cleanName,
        status,
        customStatus: customStatus.trim(),
        avatarDataUrl,
      });
      onClose();
    } catch (issue) {
      setError(friendlyUiError(issue, "Não foi possível salvar seu perfil."));
    } finally {
      setBusy(false);
    }
  }
  const statusDot = (
    <span className={`status-indicator status-indicator--${status}`} />
  );
  return (
    <Modal label="Seu perfil" onClose={onClose}>
      <ModalHeading
        eyebrow="SUA IDENTIDADE"
        title="Seu perfil"
        description="Mostre para sua comunidade como você quer aparecer."
      />
      <form
        className="modal-form u-stack"
        onSubmit={(event) => void submit(event)}
        noValidate
      >
        <Field
          id="profile-avatar"
          label="Foto de perfil"
          help="Escolha uma imagem para seu perfil."
        >
          <AvatarUpload
            id="profile-avatar"
            name={name}
            seed={profile.uid}
            value={avatarDataUrl}
            onUpload={uploadAvatar}
          />
        </Field>
        <Field
          id="profile-public-id"
          label="Seu ID público"
          help="Compartilhe este código para que outras pessoas encontrem você."
        >
          <PublicIdCopy publicId={profile.publicId} />
        </Field>
        <Field id="profile-name" label="Nome de exibição" error={nameError}>
          <Input
            id="profile-name"
            autoFocus
            data-autofocus
            value={name}
            onChange={(event) => {
              setName(event.target.value);
              setNameError("");
            }}
            minLength={2}
            maxLength={32}
            required
            invalid={Boolean(nameError)}
          />
        </Field>
        <Field id="profile-status" label="Status">
          <Select
            id="profile-status"
            value={status}
            leading={statusDot}
            onChange={(event) => setStatus(event.target.value as Presence)}
            options={[
              { value: "online", label: "Online" },
              { value: "idle", label: "Ausente" },
              { value: "dnd", label: "Não perturbe" },
              { value: "invisible", label: "Invisível" },
            ]}
          />
        </Field>
        <Field
          id="profile-custom-status"
          label="Mensagem de status"
          optional
          help="Até 64 caracteres."
        >
          <Input
            id="profile-custom-status"
            value={customStatus}
            onChange={(event) => setCustomStatus(event.target.value)}
            maxLength={64}
            placeholder="O que você está fazendo?"
          />
        </Field>
        {error && <ModalError>{error}</ModalError>}
        <Button
          className="modal-submit"
          type="submit"
          size="lg"
          disabled={busy || uploading}
          leading={
            busy || uploading ? (
              <LoaderCircle className="spin" size={16} />
            ) : (
              <Check size={16} />
            )
          }
        >
          {busy || uploading ? "Salvando…" : "Salvar perfil"}
        </Button>
      </form>
    </Modal>
  );
}

export function InviteDialog({
  userId,
  serverName,
  invites,
  busy,
  error,
  onCreate,
  onCopy,
  onRevoke,
  onSend,
  onClose,
}: {
  userId: string;
  serverName: string;
  invites: Invite[];
  busy: boolean;
  error: string;
  onCreate: (maxUses: number, expiresInHours: number) => Promise<void>;
  onCopy: (url: string) => Promise<void>;
  onRevoke: (invite: Invite) => Promise<void>;
  onSend: (invite: InviteCardData, friendUids: string[]) => Promise<void>;
  onClose: () => void;
}) {
  const [tab, setTab] = useState<"link" | "friends">("link");
  const [maxUses, setMaxUses] = useState("100");
  const [expiresInHours, setExpiresInHours] = useState("168");
  const [selectedInviteCode, setSelectedInviteCode] = useState("");
  const [selectedFriends, setSelectedFriends] = useState<string[]>([]);
  const [friendLinks, setFriendLinks] = useState<{ uid: string }[]>([]);
  const [profiles, setProfiles] = useState<Map<string, UserProfile>>(new Map());
  const [friendsLoading, setFriendsLoading] = useState(true);
  const [friendsError, setFriendsError] = useState("");
  const [friendsRetryVersion, setFriendsRetryVersion] = useState(0);
  const [sendError, setSendError] = useState("");
  const [sending, setSending] = useState(false);
  const allInvites = invites;
  const isActiveInvite = (invite: Invite) => invite.expiresAt.toMillis() > Date.now() && invite.useCount < invite.maxUses;
  const activeShareable = allInvites.filter((invite) => !invite.legacy && isActiveInvite(invite));
  const selectedInvite = activeShareable.find((invite) => invite.code === selectedInviteCode) ?? activeShareable[0];

  useEffect(() => {
    if (!selectedInviteCode && activeShareable[0]) setSelectedInviteCode(activeShareable[0].code);
    else if (selectedInviteCode && !activeShareable.some((invite) => invite.code === selectedInviteCode)) setSelectedInviteCode(activeShareable[0]?.code ?? "");
  }, [selectedInviteCode, activeShareable.map((invite) => invite.code).join("|")]);

  useEffect(() => {
    let active = true;
    let stopProfiles: () => void = () => undefined;
    setFriendsLoading(true);
    setFriendsError("");
    const stopFriends = subscribeFriends(userId, (links) => {
      if (!active) return;
      setFriendLinks(links);
      stopProfiles();
      if (!links.length) {
        setProfiles(new Map());
        setFriendsLoading(false);
        return;
      }
      stopProfiles = subscribeProfiles(links.map((link) => link.uid), (value) => {
        if (active) { setProfiles(value); setFriendsLoading(false); }
      }, (issue) => {
        if (active) { setFriendsError(socialErrorMessage(issue, "Não foi possível carregar seus amigos.")); setFriendsLoading(false); }
      });
    }, (issue) => {
      if (active) { setFriendsError(socialErrorMessage(issue, "Não foi possível carregar seus amigos.")); setFriendsLoading(false); }
    });
    return () => { active = false; stopFriends(); stopProfiles(); };
  }, [userId, friendsRetryVersion]);

  function inviteUrl(invite: Invite) {
    if (!invite.legacy) return `${location.origin}${invitePath(invite.code)}`;
    const url = new URL(import.meta.env.BASE_URL, location.origin);
    url.searchParams.set("invite", `${invite.serverId}.${invite.code}`);
    return url.toString();
  }

  function inviteStatus(invite: Invite) {
    if (invite.expiresAt.toMillis() <= Date.now()) return "Expirado";
    if (invite.useCount >= invite.maxUses) return "Usos esgotados";
    return `${invite.maxUses - invite.useCount} usos restantes`;
  }

  async function sendToFriends() {
    if (!selectedInvite || !selectedFriends.length || sending) return;
    setSending(true);
    setSendError("");
    try {
      await onSend({
        code: selectedInvite.code,
        serverId: selectedInvite.serverId,
        serverName: selectedInvite.serverName,
        description: selectedInvite.serverDescription ?? "",
        serverIconDataUrl: selectedInvite.serverIconDataUrl ?? null,
      }, selectedFriends);
      setSelectedFriends([]);
    } catch (issue) {
      setSendError(friendlyUiError(issue, "Não foi possível enviar os convites."));
    } finally {
      setSending(false);
    }
  }

  return (
    <Modal label="Convidar pessoas" onClose={onClose} wide>
      <ModalHeading eyebrow="COMPARTILHE A COMUNIDADE" title="Convidar pessoas" description={`Escolha como convidar para ${serverName}.`} />
      <div className="invite-dialog__tabs" role="tablist" aria-label="Forma de convite">
        <button role="tab" aria-selected={tab === "link"} onClick={() => setTab("link")}>Link</button>
        <button role="tab" aria-selected={tab === "friends"} onClick={() => setTab("friends")}>Amigos</button>
      </div>
      {tab === "link" ? (
        <>
          <div className="invite-options">
            <Field id="invite-expiry" label="Validade">
              <Select id="invite-expiry" value={expiresInHours} onChange={(event) => setExpiresInHours(event.target.value)} options={[
                { value: "1", label: "1 hora" },
                { value: "24", label: "1 dia" },
                { value: "168", label: "7 dias" },
                { value: "720", label: "30 dias" },
              ]} />
            </Field>
            <Field id="invite-uses" label="Usos máximos">
              <Select id="invite-uses" value={maxUses} onChange={(event) => setMaxUses(event.target.value)} options={[
                { value: "1", label: "Uma pessoa" },
                { value: "10", label: "10 pessoas" },
                { value: "50", label: "50 pessoas" },
                { value: "100", label: "100 pessoas" },
              ]} />
            </Field>
          </div>
          {error && <ModalError>{error}</ModalError>}
          <Button className="modal-submit" disabled={busy} onClick={() => void onCreate(Number(maxUses), Number(expiresInHours))} leading={busy ? <LoaderCircle className="spin" size={16} /> : <Link2 size={16} />}>
            {busy ? "Criando link…" : "Criar link"}
          </Button>
          <div className="invite-links">
            <h3 className="invite-links__title">Links de convite</h3>
            {!allInvites.length ? <div className="invite-dialog__empty">Seus links aparecerão aqui.</div> : allInvites.map((invite) => (
              <article className="invite-link-row" key={`${invite.legacy ? "old" : "new"}-${invite.code}`}>
                <div className="invite-link-row__info">
                  <b>{inviteStatus(invite)}</b>
                  <small>Válido até {invite.expiresAt.toDate().toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })} · {invite.useCount}/{invite.maxUses} usos</small>
                </div>
                <div className="invite-link-row__actions">
                  <button type="button" aria-label="Copiar link" title="Copiar link" disabled={!isActiveInvite(invite)} onClick={() => void onCopy(inviteUrl(invite))}><Copy size={15} /></button>
                  <button type="button" className="is-danger" aria-label="Revogar link" title="Revogar link" onClick={() => {
                    if (window.confirm("Revogar este link? Ninguém mais poderá usá-lo.")) void onRevoke(invite);
                  }}><Trash2 size={15} /></button>
                </div>
              </article>
            ))}
          </div>
        </>
      ) : (
        <>
          <Field id="invite-friend-link" label="Link para enviar">
            <Select id="invite-friend-link" value={selectedInvite?.code ?? ""} onChange={(event) => setSelectedInviteCode(event.target.value)} options={activeShareable.map((invite) => ({ value: invite.code, label: `${invite.maxUses - invite.useCount} usos · até ${invite.expiresAt.toDate().toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })}` }))} disabled={!activeShareable.length} />
          </Field>
          {!activeShareable.length && <div className="invite-dialog__empty">Crie um link na aba Link antes de enviar aos amigos.</div>}
          {friendsLoading ? <div className="dialog-wait"><LoaderCircle className="spin" size={16} /> Carregando amigos…</div> : friendsError ? <div className="invite-dialog__empty" role="alert">{friendsError}<button type="button" onClick={() => setFriendsRetryVersion((value) => value + 1)}><RotateCcw size={13} /> Tentar novamente</button></div> : !friendLinks.length ? <div className="invite-dialog__empty">Adicione amigos para enviar convites por mensagem.</div> : (
            <div className="invite-friend-list" role="group" aria-label="Selecionar amigos">
              {friendLinks.map(({ uid }) => {
                const friend = profiles.get(uid);
                return <label className="invite-friend-row" key={uid}>
                  <input type="checkbox" checked={selectedFriends.includes(uid)} onChange={(event) => setSelectedFriends((current) => event.target.checked ? [...current, uid] : current.filter((item) => item !== uid))} />
                  <Avatar path={friend?.avatarDataUrl} name={friend?.displayName ?? "Pessoa"} seed={uid} size="sm" />
                  <span><b>{friend?.displayName ?? "Pessoa"}</b><small>{friend?.publicId ? `ID ${friend.publicId}` : "Amigo"}</small></span>
                </label>;
              })}
            </div>
          )}
          {(sendError || error) && <ModalError>{sendError || error}</ModalError>}
          <Button className="modal-submit" disabled={!selectedInvite || !selectedFriends.length || sending || busy} onClick={() => void sendToFriends()} leading={sending ? <LoaderCircle className="spin" size={16} /> : <Send size={16} />}>
            {sending ? "Enviando…" : `Enviar convite${selectedFriends.length ? ` (${selectedFriends.length})` : ""}`}
          </Button>
        </>
      )}
      <p className="invite-security"><LockKeyhole size={14} /> Quem tiver o link poderá entrar enquanto ele estiver ativo.</p>
    </Modal>
  );
}

export function InviteJoinDialog({
  invite,
  onClose,
  onJoin,
  busy,
  error,
}: {
  invite: {
    serverId: string;
    serverName: string;
    description: string;
    serverIconDataUrl: string | null;
    useCount: number;
    maxUses: number;
  } | null;
  onClose: () => void;
  onJoin: () => void;
  busy: boolean;
  error: string;
}) {
  return (
    <Modal
      label={invite ? `Entrar em ${invite.serverName}` : "Convite indisponível"}
      onClose={onClose}
    >
      <ModalHeading
        eyebrow="UM CONVITE PARA VOCÊ"
        title={
          invite ? `Entrar em ${invite.serverName}` : "Convite indisponível"
        }
        description={
          invite?.description || "Junte-se à conversa e conheça a comunidade."
        }
      />
      {invite && (
        <div className="invite-summary">
          <span className="invite-summary-mark">
            <ServerIcon iconDataUrl={invite.serverIconDataUrl} name={invite.serverName} seed={invite.serverId} size="md" />
          </span>
          <span>
            <b>{invite.serverName}</b>
            <small>
              {invite.useCount} de {invite.maxUses} usos
            </small>
          </span>
        </div>
      )}
      {error && <ModalError>{error}</ModalError>}
      <Button
        className="modal-submit"
        onClick={onJoin}
        disabled={busy || !invite}
        leading={
          busy ? (
            <LoaderCircle className="spin" size={16} />
          ) : (
            <Check size={16} />
          )
        }
        trailing={!busy && <ArrowRight size={16} />}
      >
        {busy ? invite ? "Entrando…" : "Abrindo convite…" : "Aceitar convite"}
      </Button>
    </Modal>
  );
}
