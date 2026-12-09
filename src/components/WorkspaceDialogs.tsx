import { useState, type FormEvent } from "react";
import {
  ArrowRight,
  Check,
  Copy,
  LoaderCircle,
  LockKeyhole,
  Plus,
  Users,
} from "lucide-react";
import {
  prepareAvatar,
  prepareServerIcon,
  type ImageCrop,
} from "../services/media";
import type {
  Category,
  Channel,
  ChannelType,
  Presence,
  Server,
  UserProfile,
} from "../types/models";
import { AvatarUpload } from "./ui/AvatarUpload";
import { PublicIdCopy } from "./ui/PublicIdCopy";
import { Button } from "./ui/Button";
import { Field } from "./ui/Field";
import { Input } from "./ui/Input";
import { Modal } from "./ui/Modal";
import { Stack } from "./ui/Layout";
import { Select } from "./ui/Select";
import { Textarea } from "./ui/Textarea";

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

  async function uploadIcon(file: File, crop: ImageCrop) {
    setUploading(true);
    try {
      const icon = await prepareServerIcon(file, crop);
      setIconDataUrl(icon);
      return icon;
    } finally {
      setUploading(false);
    }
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
        ...(server ? { iconDataUrl } : {}),
      });
      onClose();
    } catch (issue) {
      setError(
        issue instanceof Error
          ? issue.message
          : "Não foi possível salvar o servidor.",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal
      label={server ? "Configurar servidor" : "Criar servidor"}
      onClose={onClose}
    >
      <ModalHeading
        eyebrow={
          server ? "PERSONALIZE SEU ESPAÇO" : "UM NOVO PONTO DE ENCONTRO"
        }
        title={server ? "Configurar servidor" : "Criar servidor"}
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
            label="Ícone do servidor"
            help="Imagem WebP otimizada, até 120 KB no Firestore."
          >
            <AvatarUpload
              id="server-icon"
              name={name || server.name}
              seed={server.id}
              value={iconDataUrl}
              shape="rounded"
              size="md"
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
              : "Criar meu servidor"}
        </Button>
      </form>
      {server && onDelete && (
        <Button
          className="modal-danger-action"
          variant="danger"
          size="sm"
          onClick={onDelete}
        >
          Excluir servidor e seus dados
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
      setError(
        issue instanceof Error
          ? issue.message
          : "Não foi possível salvar o canal.",
      );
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
              { value: "voice", label: "Voz · P2P até 5 pessoas" },
              { value: "stage", label: "Palco · transmissão P2P" },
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
      setError(
        issue instanceof Error
          ? issue.message
          : "Não foi possível salvar a categoria.",
      );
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
                    issue instanceof Error
                      ? issue.message
                      : "Falha ao excluir.",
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

  async function uploadAvatar(file: File, crop: ImageCrop) {
    setUploading(true);
    try {
      const avatar = await prepareAvatar(file, crop);
      setAvatarDataUrl(avatar);
      return avatar;
    } finally {
      setUploading(false);
    }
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
      setError(
        issue instanceof Error
          ? issue.message
          : "Não foi possível salvar seu perfil.",
      );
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
          help="WebP otimizado, até 90 KB."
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
  url,
  busy,
  onCopy,
  onClose,
}: {
  url: string;
  busy: boolean;
  onCopy: () => void;
  onClose: () => void;
}) {
  return (
    <Modal label="Convide alguém" onClose={onClose}>
      <ModalHeading
        eyebrow="COMPARTILHE O ESPAÇO"
        title="Convide alguém"
        description="O link expira em sete dias e pode ser usado por até cem pessoas."
      />
      {busy ? (
        <div className="dialog-wait">
          <LoaderCircle className="spin" size={16} />
          Criando convite…
        </div>
      ) : (
        <>
          <div className="invite-url-box">
            {url || "O convite aparecerá aqui."}
          </div>
          <Button
            className="modal-submit"
            disabled={!url}
            onClick={onCopy}
            leading={<Copy size={16} />}
          >
            Copiar link
          </Button>
          <p className="invite-security">
            <LockKeyhole size={14} />
            Somente pessoas com o link conseguem solicitar entrada.
          </p>
        </>
      )}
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
            <Users size={18} />
          </span>
          <span>
            <b>{invite.serverName}</b>
            <small>
              {invite.useCount} de {invite.maxUses} vagas usadas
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
        {busy ? "Entrando…" : "Aceitar convite"}
      </Button>
    </Modal>
  );
}
