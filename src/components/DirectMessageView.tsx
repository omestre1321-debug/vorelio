import { useEffect, useMemo, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { ArrowLeft, Check, FileText, Paperclip, Pencil, Reply, Send, ShieldBan, Trash2, X } from "lucide-react";
import { Avatar } from "./Avatar";
import { AvatarWithStatus } from "./AvatarWithStatus";
import { Button } from "./ui/Button";
import { prepareAttachment } from "../services/media";
import {
  blockUser,
  deleteDirectMessage,
  editDirectMessage,
  getProfiles,
  markDirectConversationRead,
  sendDirectMessage,
  socialErrorMessage,
  subscribeDirectConversation,
  subscribeDirectMessages,
} from "../services/social";
import { subscribePresence } from "../hooks/usePresence";
import type { Attachment, ChatMessage, DirectMessageConversation, LivePresence, UserProfile } from "../types/models";

function timeLabel(value: ChatMessage["createdAt"]) {
  try { return value?.toDate().toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" }) ?? ""; }
  catch { return ""; }
}

export function DirectMessageView({
  conversationId,
  userId,
  profile,
  onBack,
}: {
  conversationId: string;
  userId: string;
  profile: UserProfile;
  onBack: () => void;
}) {
  const [conversation, setConversation] = useState<DirectMessageConversation | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [other, setOther] = useState<UserProfile | null>(null);
  const [presence, setPresence] = useState<LivePresence>("offline");
  const [text, setText] = useState("");
  const [attachments, setAttachments] = useState<Attachment[]>([]);
  const [replyTo, setReplyTo] = useState<string | undefined>();
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editText, setEditText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const fileInput = useRef<HTMLInputElement>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const otherUid = conversation?.members.find((member) => member !== userId) ?? "";
  const replyMessage = useMemo(() => messages.find((item) => item.id === replyTo), [messages, replyTo]);

  useEffect(() => subscribeDirectConversation(conversationId, (value) => setConversation(value), (issue) => setError(socialErrorMessage(issue, "Esta conversa não está disponível."))), [conversationId]);
  useEffect(() => {
    setLoading(true);
    return subscribeDirectMessages(conversationId, (value) => {
      setMessages(value);
      setLoading(false);
    }, (issue) => { setError(socialErrorMessage(issue, "Não foi possível carregar as mensagens.")); setLoading(false); });
  }, [conversationId]);
  useEffect(() => {
    if (!otherUid) { setOther(null); return; }
    let active = true;
    void getProfiles([otherUid]).then((profiles) => { if (active) setOther(profiles.get(otherUid) ?? null); }).catch(() => undefined);
    const stopPresence = subscribePresence(otherUid, setPresence);
    return () => { active = false; stopPresence(); };
  }, [otherUid]);
  useEffect(() => {
    if (conversation) void markDirectConversationRead(userId, conversationId).catch(() => undefined);
  }, [conversationId, conversation?.unreadCounts?.[userId], messages[messages.length - 1]?.id, userId]);
  useEffect(() => { endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" }); }, [messages.length]);

  async function selectFiles(files: FileList | null) {
    if (!files?.length) return;
    setError("");
    setBusy(true);
    try {
      const remaining = Math.max(0, 2 - attachments.length);
      if (!remaining) throw new Error("Anexe no máximo dois arquivos por mensagem.");
      const selected = Array.from(files).slice(0, remaining);
      const ready = await Promise.all(selected.map(prepareAttachment));
      setAttachments((current) => [...current, ...ready].slice(0, 2));
    } catch (issue) {
      setError(issue instanceof Error ? issue.message : "Não foi possível preparar o arquivo.");
    } finally {
      setBusy(false);
      if (fileInput.current) fileInput.current.value = "";
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await sendDirectMessage(userId, conversationId, text, attachments, replyTo);
      setText("");
      setAttachments([]);
      setReplyTo(undefined);
    } catch (issue) {
      setError(socialErrorMessage(issue, "Não foi possível enviar a mensagem."));
    } finally {
      setBusy(false);
    }
  }

  function onComposerKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      event.currentTarget.form?.requestSubmit();
    }
  }

  async function saveEdit(messageId: string) {
    setBusy(true);
    setError("");
    try {
      await editDirectMessage(userId, conversationId, messageId, editText);
      setEditingId(null);
      setEditText("");
    } catch (issue) {
      setError(socialErrorMessage(issue, "Não foi possível editar a mensagem."));
    } finally { setBusy(false); }
  }

  async function block() {
    if (!otherUid) return;
    if (!window.confirm(`Bloquear ${other?.displayName ?? "esta pessoa"}? Isso também encerra a amizade e impede novas mensagens.`)) return;
    setBusy(true);
    try { await blockUser(userId, otherUid); onBack(); }
    catch (issue) { setError(socialErrorMessage(issue, "Não foi possível bloquear esta pessoa.")); }
    finally { setBusy(false); }
  }

  function attachmentView(attachment: Attachment) {
    return attachment.contentType.startsWith("image/") ? (
      <a className="dm-attachment dm-attachment--image" href={attachment.dataUrl} target="_blank" rel="noreferrer" key={`${attachment.name}-${attachment.size}`}>
        <img src={attachment.dataUrl} alt={attachment.name} loading="lazy" />
      </a>
    ) : (
      <a className="dm-attachment dm-attachment--file" href={attachment.dataUrl} download={attachment.name} key={`${attachment.name}-${attachment.size}`}>
        <FileText size={17} /><span>{attachment.name}</span>
      </a>
    );
  }

  return (
    <div className="dm-view">
      <header className="dm-header">
        <button className="dm-back" onClick={onBack} aria-label="Voltar para amigos"><ArrowLeft size={18} /></button>
        <AvatarWithStatus path={other?.avatarDataUrl} name={other?.displayName ?? "Pessoa"} seed={otherUid} size="sm" presence={presence} ringColor="var(--surface-1)" />
        <div className="dm-header__identity"><b>{other?.displayName ?? "Conversa direta"}</b><span>{presence === "online" ? "Online" : presence === "idle" ? "Ausente" : presence === "dnd" ? "Não perturbe" : "Mensagens privadas"}</span></div>
        <button className="social-icon-button" disabled={busy || !otherUid} onClick={() => void block()} aria-label="Bloquear pessoa" title="Bloquear"><ShieldBan size={17} /></button>
      </header>

      <div className="dm-messages" aria-live="polite">
        {loading && <div className="friends-empty">Carregando mensagens…</div>}
        {!loading && messages.length === 0 && (
          <div className="dm-welcome">
            <AvatarWithStatus path={other?.avatarDataUrl} name={other?.displayName ?? "Pessoa"} seed={otherUid} size="lg" presence={presence} ringColor="var(--bg)" />
            <h2>{other?.displayName ?? "Sua conversa"}</h2>
            <p>Esta é uma conversa privada entre vocês. Envie a primeira mensagem.</p>
          </div>
        )}
        {messages.map((message) => {
          const own = message.authorId === userId;
          const quoted = message.replyToId ? messages.find((item) => item.id === message.replyToId) : null;
          const isEditing = editingId === message.id;
          const isSeen = own && message.id === messages[messages.length - 1]?.id && conversation?.lastSenderId === userId && (conversation.unreadCounts?.[otherUid] ?? 0) === 0;
          return (
            <article className={`dm-message ${own ? "dm-message--own" : ""}`} key={message.id}>
              {!own && <AvatarWithStatus path={other?.avatarDataUrl} name={other?.displayName ?? "Pessoa"} seed={otherUid} size="sm" presence={presence} ringColor="var(--surface-1)" />}
              <div className="dm-message__body">
                <div className="dm-message__meta"><b>{own ? "Você" : other?.displayName ?? "Pessoa"}</b><time>{timeLabel(message.createdAt)}</time>{message.updatedAt && <span>editada</span>}</div>
                {quoted && <button className="dm-quote" onClick={() => document.getElementById(`dm-${quoted.id}`)?.scrollIntoView({ behavior: "smooth", block: "center" })}><Reply size={13} />{quoted.content || "Anexo"}</button>}
                {isEditing ? (
                  <div className="dm-edit-form"><textarea value={editText} maxLength={4000} onChange={(event) => setEditText(event.target.value)} /><button onClick={() => void saveEdit(message.id)} disabled={busy} aria-label="Salvar edição"><Check size={15} /></button><button onClick={() => setEditingId(null)} aria-label="Cancelar edição"><X size={15} /></button></div>
                ) : message.content && <p className="dm-message__text">{message.content}</p>}
                {!!message.attachments?.length && <div className="dm-attachments">{message.attachments.map(attachmentView)}</div>}
                <div className="dm-message__actions">
                  <button onClick={() => setReplyTo(message.id)} aria-label="Responder"><Reply size={13} /> Responder</button>
                  {own && <>
                    <button onClick={() => { setEditingId(message.id); setEditText(message.content); }} aria-label="Editar mensagem"><Pencil size={13} /></button>
                    <button onClick={() => void deleteDirectMessage(userId, conversationId, message.id).catch((issue) => setError(socialErrorMessage(issue, "Não foi possível apagar a mensagem.")))} aria-label="Apagar mensagem"><Trash2 size={13} /></button>
                  </>}
                  {isSeen && <span className="dm-seen">Visto</span>}
                </div>
              </div>
              {own && <Avatar path={profile.avatarDataUrl} name={profile.displayName} seed={userId} size="sm" />}
              <span id={`dm-${message.id}`} className="dm-message__anchor" />
            </article>
          );
        })}
        <div ref={endRef} />
      </div>

      {error && <div className="social-alert social-alert--error dm-error" role="alert">{error}</div>}
      <form className="dm-composer" onSubmit={(event) => void submit(event)}>
        {replyTo && <div className="dm-replying"><Reply size={14} /><span>Respondendo: {replyMessage?.content || "mensagem"}</span><button type="button" onClick={() => setReplyTo(undefined)} aria-label="Cancelar resposta"><X size={14} /></button></div>}
        {!!attachments.length && <div className="dm-pending-attachments">{attachments.map((item, index) => <span key={`${item.name}-${index}`}>{item.name}<button type="button" onClick={() => setAttachments((current) => current.filter((_, at) => at !== index))} aria-label={`Remover ${item.name}`}><X size={12} /></button></span>)}</div>}
        <div className="dm-composer__row">
          <input ref={fileInput} type="file" accept="image/png,image/jpeg,image/webp,application/pdf,text/plain" multiple hidden onChange={(event) => void selectFiles(event.currentTarget.files)} />
          <button className="dm-attach-button" type="button" onClick={() => fileInput.current?.click()} disabled={busy} aria-label="Anexar arquivo"><Paperclip size={18} /></button>
          <textarea value={text} onChange={(event) => setText(event.target.value)} onKeyDown={onComposerKeyDown} placeholder={`Mensagem para ${other?.displayName ?? "esta pessoa"}`} maxLength={4000} rows={1} aria-label="Mensagem direta" />
          <Button type="submit" disabled={busy || (!text.trim() && !attachments.length)} leading={<Send size={15} />} aria-label="Enviar mensagem">Enviar</Button>
        </div>
        <small>Enter envia · Shift + Enter quebra a linha · anexos compactados no Firestore (até 2).</small>
      </form>
    </div>
  );
}
