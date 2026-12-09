import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
} from "react";
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  AtSign,
  FilePlus2,
  LoaderCircle,
  MessageCircle,
  Paperclip,
  Radio,
  Send,
  Smile,
  Users,
  X,
} from "lucide-react";
import type { DocumentSnapshot } from "firebase/firestore";
import { Avatar } from "./Avatar";
import { MessageItem } from "./MessageItem";
import { Field } from "./ui/Field";
import { Textarea } from "./ui/Textarea";
import {
  clearTyping,
  deleteMessage,
  editMessage,
  loadOlderMessages,
  prepareAttachment,
  sendMessage,
  setTyping,
  subscribeLatestMessages,
  subscribeTyping,
} from "../services/chat";
import type {
  Attachment,
  Channel,
  ChatMessage,
  ServerMember,
  UserProfile,
} from "../types/models";

function messageMillis(message: ChatMessage) {
  return message.createdAt && typeof message.createdAt.toMillis === "function"
    ? message.createdAt.toMillis()
    : 0;
}

function mergeMessages(...groups: ChatMessage[][]) {
  const map = new Map<string, ChatMessage>();
  for (const group of groups)
    for (const message of group) map.set(message.id, message);
  return [...map.values()].sort(
    (a, b) => messageMillis(a) - messageMillis(b) || a.id.localeCompare(b.id),
  );
}
export function ChatView({
  serverId,
  channel,
  profile,
  members,
  userId,
  onOpenMembers,
}: {
  serverId: string;
  channel: Channel;
  profile: UserProfile;
  members: ServerMember[];
  userId: string;
  onOpenMembers: () => void;
}) {
  const [liveMessages, setLiveMessages] = useState<ChatMessage[]>([]);
  const [olderMessages, setOlderMessages] = useState<ChatMessage[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [hasMore, setHasMore] = useState(false);
  const [draft, setDraft] = useState("");
  const [mentionIds, setMentionIds] = useState<string[]>([]);
  const [mentionQuery, setMentionQuery] = useState<string | null>(null);
  const [replyId, setReplyId] = useState<string | null>(null);
  const [attachments, setAttachments] = useState<Attachment[]>([]);
  const [preparingAttachments, setPreparingAttachments] = useState(false);
  const [typingNames, setTypingNames] = useState<string[]>([]);
  const [error, setError] = useState("");
  const [loadError, setLoadError] = useState("");
  const [loadRetryVersion, setLoadRetryVersion] = useState(0);
  const [sendFailed, setSendFailed] = useState(false);
  const [sentMessageIds, setSentMessageIds] = useState<Set<string>>(() => new Set());
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState("");
  const [showLatest, setShowLatest] = useState(false);
  const [emojiOpen, setEmojiOpen] = useState(false);
  const cursor = useRef<DocumentSnapshot | null>(null);
  const olderRef = useRef<ChatMessage[]>([]);
  const feedRef = useRef<HTMLDivElement | null>(null);
  const shouldStick = useRef(true);
  const scrollAnchor = useRef<{ height: number; top: number } | null>(null);
  const editorRef = useRef<HTMLTextAreaElement | null>(null);
  const typingTimer = useRef<number | undefined>(undefined);
  const lastTyping = useRef(0);
  const allMessages = useMemo(
    () => mergeMessages(olderMessages, liveMessages),
    [olderMessages, liveMessages],
  );
  const membersById = useMemo(
    () => new Map(members.map((member) => [member.uid, member])),
    [members],
  );
  const repliedMessage =
    allMessages.find((message) => message.id === replyId) ?? null;
  useEffect(() => {
    olderRef.current = olderMessages;
  }, [olderMessages]);
  useEffect(() => {
    setLiveMessages([]);
    setOlderMessages([]);
    olderRef.current = [];
    cursor.current = null;
    setHasMore(false);
    setLoading(true);
    setLoadError("");
    let first = true;
    const timer = window.setTimeout(() => {
      if (first) {
        setLoading(false);
        setError(
          "O Firestore demorou para carregar as mensagens. Verifique a conexão e as regras do canal.",
        );
      }
    }, 12000);
    const unsubscribe = subscribeLatestMessages(
      serverId,
      channel.id,
      (messages, nextCursor, more) => {
        setLiveMessages(messages);
        if (first || olderRef.current.length === 0) {
          cursor.current = nextCursor;
          setHasMore(more);
        }
        if (first) {
          first = false;
          window.clearTimeout(timer);
        }
        setLoading(false);
      },
      (message) => {
        first = false;
        window.clearTimeout(timer);
        setLoadError(message);
        setLoading(false);
      },
    );
    return () => {
      window.clearTimeout(timer);
      unsubscribe();
    };
  }, [serverId, channel.id, loadRetryVersion]);
  useEffect(
    () =>
      subscribeTyping(
        serverId,
        channel.id,
        (names) =>
          setTypingNames(names.filter((name) => name !== profile.displayName)),
        () => undefined,
      ),
    [serverId, channel.id, profile.displayName],
  );
  useLayoutEffect(() => {
    const feed = feedRef.current;
    if (!feed) return;
    if (scrollAnchor.current) {
      feed.scrollTop =
        scrollAnchor.current.top +
        (feed.scrollHeight - scrollAnchor.current.height);
      scrollAnchor.current = null;
    } else if (shouldStick.current) feed.scrollTop = feed.scrollHeight;
    setShowLatest(feed.scrollHeight - feed.clientHeight - feed.scrollTop > 110);
  }, [allMessages, typingNames]);
  useEffect(() => {
    const field = editorRef.current;
    if (!field) return;
    field.style.height = "auto";
    field.style.height = `${Math.min(field.scrollHeight, 142)}px`;
  }, [draft]);
  useEffect(
    () => () => {
      if (typingTimer.current) window.clearTimeout(typingTimer.current);
      void clearTyping(serverId, channel.id, userId);
    },
    [serverId, channel.id, userId],
  );

  async function loadOlder() {
    if (!cursor.current || !hasMore || loadingOlder) return;
    const feed = feedRef.current;
    if (feed)
      scrollAnchor.current = { height: feed.scrollHeight, top: feed.scrollTop };
    setLoadingOlder(true);
    try {
      const page = await loadOlderMessages(
        serverId,
        channel.id,
        cursor.current,
      );
      if (page.messages.length) {
        setOlderMessages((current) => mergeMessages(page.messages, current));
        cursor.current = page.cursor;
      }
      setHasMore(page.hasMore);
    } catch {
      scrollAnchor.current = null;
      setError("Não foi possível carregar mensagens anteriores.");
    } finally {
      setLoadingOlder(false);
    }
  }
  function onScroll() {
    const feed = feedRef.current;
    if (!feed) return;
    const bottom = feed.scrollHeight - feed.clientHeight - feed.scrollTop < 90;
    shouldStick.current = bottom;
    setShowLatest(!bottom);
  }
  function mentionCandidates() {
    if (mentionQuery === null) return [];
    const query = mentionQuery.toLocaleLowerCase("pt-BR");
    return members
      .filter(
        (member) =>
          member.uid !== userId &&
          member.profile?.displayName
            .toLocaleLowerCase("pt-BR")
            .includes(query),
      )
      .slice(0, 6);
  }
  const suggestions = mentionCandidates();
  function handleDraft(value: string, caret: number) {
    setSendFailed(false);
    setDraft(value.slice(0, 4000));
    const before = value.slice(0, caret);
    const match = /(?:^|\s)@([\p{L}\p{N}_-]*)$/u.exec(before);
    setMentionQuery(match ? match[1] : null);
    if (typingTimer.current) window.clearTimeout(typingTimer.current);
    if (value.trim() && Date.now() - lastTyping.current > 2500) {
      lastTyping.current = Date.now();
      void setTyping(serverId, channel.id, userId, profile.displayName).catch(
        () => undefined,
      );
    }
    typingTimer.current = window.setTimeout(
      () => void clearTyping(serverId, channel.id, userId),
      8500,
    );
  }
  function insertEmoji(emoji: string) {
    const field = editorRef.current;
    const start = field?.selectionStart ?? draft.length;
    const end = field?.selectionEnd ?? start;
    const next = draft.slice(0, start) + emoji + draft.slice(end);
    setDraft(next);
    setEmojiOpen(false);
    requestAnimationFrame(() => {
      if (field) {
        field.focus();
        field.setSelectionRange(start + emoji.length, start + emoji.length);
      }
    });
  }
  function insertMention(member: ServerMember) {
    const field = editorRef.current;
    const caret = field?.selectionStart ?? draft.length;
    const before = draft.slice(0, caret);
    const match = /(?:^|\s)@[\p{L}\p{N}_-]*$/u.exec(before);
    const start = match ? before.lastIndexOf("@") : caret;
    const tag = `@${member.profile?.displayName ?? "Membro"} `;
    const next = draft.slice(0, start) + tag + draft.slice(caret);
    setDraft(next);
    setMentionIds((current) =>
      current.includes(member.uid) ? current : [...current, member.uid],
    );
    setMentionQuery(null);
    requestAnimationFrame(() => {
      if (field) {
        field.focus();
        field.setSelectionRange(start + tag.length, start + tag.length);
      }
    });
  }
  async function attachFiles(files: FileList | null) {
    if (!files?.length) return;
    if (attachments.length + files.length > 2) {
      setError(
        "Sem Firebase Storage, cada mensagem aceita até 2 anexos pequenos no Firestore.",
      );
      return;
    }
    setError("");
    setPreparingAttachments(true);
    try {
      for (const file of Array.from(files)) {
        const prepared = await prepareAttachment(file);
        setAttachments((current) => [...current, prepared]);
      }
    } catch (issue) {
      setError(
        issue instanceof Error
          ? issue.message
          : "Não foi possível preparar o arquivo.",
      );
    } finally {
      setPreparingAttachments(false);
    }
  }
  async function removeAttachment(attachment: Attachment) {
    setAttachments((current) =>
      current.filter((item) => item.dataUrl !== attachment.dataUrl),
    );
  }
  async function sendDraft() {
    if (!draft.trim() && !attachments.length) return;
    setError("");
    setSendFailed(false);
    try {
      const sent = await sendMessage(serverId, channel.id, userId, draft, {
        replyToId: replyId,
        mentionIds,
        attachments,
      });
      setSentMessageIds((current) => {
        const next = new Set(current);
        next.add(sent.id);
        if (next.size > 100) next.delete(next.values().next().value!);
        return next;
      });
      setDraft("");
      setAttachments([]);
      setMentionIds([]);
      setReplyId(null);
      setMentionQuery(null);
      shouldStick.current = true;
      void clearTyping(serverId, channel.id, userId);
      requestAnimationFrame(() => editorRef.current?.focus());
    } catch (issue) {
      const code = typeof issue === "object" && issue !== null && "code" in issue ? String(issue.code) : "unknown";
      console.error("[Vorelio] channel message send failed", { code, message: issue instanceof Error ? issue.message : String(issue), serverId, channelId: channel.id });
      setSendFailed(true);
      setError(issue instanceof Error ? `Falha ao enviar. ${issue.message}` : "Falha ao enviar. Tentar novamente.");
    }
  }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await sendDraft();
  }
  function keyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Escape") {
      setMentionQuery(null);
      setEmojiOpen(false);
      return;
    }
    if (
      event.key === "Enter" &&
      !event.shiftKey &&
      !event.nativeEvent.isComposing &&
      mentionQuery === null
    ) {
      event.preventDefault();
      event.currentTarget.form?.requestSubmit();
    }
    if (event.key === "ArrowDown" && suggestions.length) {
      event.preventDefault();
      document.querySelector<HTMLButtonElement>(".mention-option")?.focus();
    }
  }
  async function updateMessage(messageId: string) {
    try {
      await editMessage(serverId, channel.id, messageId, editDraft);
      setLiveMessages((current) =>
        current.map((message) =>
          message.id === messageId
            ? { ...message, content: editDraft.trim() }
            : message,
        ),
      );
      setOlderMessages((current) =>
        current.map((message) =>
          message.id === messageId
            ? { ...message, content: editDraft.trim() }
            : message,
        ),
      );
      setEditingId(null);
      setError("");
    } catch (issue) {
      setError(
        issue instanceof Error
          ? issue.message
          : "Não foi possível editar a mensagem.",
      );
    }
  }
  return (
    <section className="chat-view" aria-label={`Canal ${channel.name}`}>
      <header className="chat-view-head">
        <div className="chat-view-heading">
          <span className="chat-view-hash">#</span>
          <div>
            <b>{channel.name}</b>
            <small>Conversa da comunidade</small>
          </div>
        </div>
        <div className="chat-live-label">
          <i /> em tempo real
        </div>
        <button
          className="members-open-button"
          aria-label="Mostrar membros"
          onClick={onOpenMembers}
        >
          <Users size={16} />
        </button>
      </header>
      <div
        className="message-feed"
        ref={feedRef}
        onScroll={onScroll}
        aria-label="Mensagens do canal"
      >
        {hasMore && (
          <button
            className="load-older"
            onClick={() => void loadOlder()}
            disabled={loadingOlder}
          >
            {loadingOlder ? (
              <LoaderCircle size={14} className="spin" />
            ) : (
              <ArrowUp size={14} />
            )}{" "}
            Carregar mensagens anteriores
          </button>
        )}
        {loading && (
          <div className="feed-loading">
            <LoaderCircle className="spin" size={18} /> Buscando a conversa…
          </div>
        )}
        {!loading && !loadError && !error && allMessages.length === 0 && (
          <div className="channel-welcome">
            <div className="channel-welcome-mark">
              <MessageCircle size={23} />
            </div>
            <span className="eyebrow">UM BOM LUGAR PARA COMEÇAR</span>
            <h2>Olá, {profile.displayName.split(" ")[0]}.</h2>
            <p>
              Este é o começo de <b>#{channel.name}</b>. Compartilhe uma ideia
              ou dê as boas-vindas à comunidade.
            </p>
          </div>
        )}
        <div
          className="message-list"
          aria-live="polite"
          aria-relevant="additions text"
        >
          {allMessages.map((message, index) => {
            const previous = allMessages[index - 1];
            const compact = Boolean(
              previous &&
                previous.authorId === message.authorId &&
                !previous.replyToId &&
                !message.replyToId &&
                messageMillis(message) - messageMillis(previous) < 300000,
            );
            const member = membersById.get(message.authorId);
            const author = member?.profile ?? null;
            const parent =
              allMessages.find((item) => item.id === message.replyToId) ?? null;
            return (
              <div key={message.id} className="message-with-editor">
                {editingId === message.id ? (
                  <form
                    className="inline-edit-form"
                    onSubmit={(event) => {
                      event.preventDefault();
                      void updateMessage(message.id);
                    }}
                  >
                    <Field
                      id={`edit-message-${message.id}`}
                      label="Editar mensagem"
                    >
                      <Textarea
                        id={`edit-message-${message.id}`}
                        autoFocus
                        value={editDraft}
                        onChange={(event) => setEditDraft(event.target.value)}
                        maxLength={4000}
                        rows={3}
                      />
                    </Field>
                    <div>
                      <button type="button" onClick={() => setEditingId(null)}>
                        Cancelar
                      </button>
                      <button type="submit">Salvar</button>
                    </div>
                  </form>
                ) : (
                  <MessageItem
                    serverId={serverId}
                    channelId={channel.id}
                    message={message}
                    sent={sentMessageIds.has(message.id)}
                    author={author}
                    reply={parent}
                    own={message.authorId === userId}
                    userId={userId}
                    members={members}
                    compact={compact}
                    onReply={() => {
                      setReplyId(message.id);
                      editorRef.current?.focus();
                    }}
                    onEdit={() => {
                      setEditingId(message.id);
                      setEditDraft(message.content);
                    }}
                    onDelete={() => {
                      if (window.confirm("Excluir esta mensagem?"))
                        void deleteMessage(serverId, channel.id, message.id)
                          .then(() => {
                            setLiveMessages((current) =>
                              current.filter((item) => item.id !== message.id),
                            );
                            setOlderMessages((current) =>
                              current.filter((item) => item.id !== message.id),
                            );
                          })
                          .catch((issue) =>
                            setError(
                              issue instanceof Error
                                ? issue.message
                                : "Não foi possível excluir.",
                            ),
                          );
                    }}
                  />
                )}
              </div>
            );
          })}
        </div>
        {!loading && Boolean(loadError) && (
          <div className="chat-error" role="alert">
            <AlertCircle size={15} />
            <span>{loadError}</span>
            <button className="chat-error__retry" onClick={() => setLoadRetryVersion((value) => value + 1)}>Tentar novamente</button>
          </div>
        )}
        {!loading && Boolean(error) && (
          <div className="chat-error" role="alert">
            <AlertCircle size={15} />
            {error}
            {sendFailed && <button className="chat-error__retry" onClick={() => void sendDraft()}>Tentar novamente</button>}
            <button onClick={() => { setError(""); setSendFailed(false); }} aria-label="Fechar aviso">
              <X size={14} />
            </button>
          </div>
        )}
      </div>
      {showLatest && (
        <button
          className="jump-to-latest"
          onClick={() => {
            shouldStick.current = true;
            feedRef.current?.scrollTo({
              top: feedRef.current.scrollHeight,
              behavior: "smooth",
            });
          }}
        >
          <ArrowDown size={14} /> Ir para as mensagens recentes
        </button>
      )}
      {typingNames.length > 0 && (
        <div className="typing-indicator" aria-live="polite">
          <span className="typing-dots">
            <i />
            <i />
            <i />
          </span>
          <b>{typingNames.slice(0, 2).join(" e ")}</b>
          {typingNames.length > 2 ? " e outras pessoas" : ""}{" "}
          {typingNames.length === 1 ? "está" : "estão"} digitando
        </div>
      )}
      {(replyId || attachments.length > 0) && (
        <div className="compose-context">
          {replyId && (
            <span>
              <MessageCircle size={13} /> Respondendo a{" "}
              {repliedMessage
                ? (membersById.get(repliedMessage.authorId)?.profile
                    ?.displayName ?? "alguém")
                : "uma mensagem"}
            </span>
          )}
          {attachments.map((file) => (
            <span key={file.dataUrl} className="pending-attachment">
              <FilePlus2 size={13} />
              {file.name}
              <button
                aria-label={`Remover ${file.name}`}
                onClick={() => void removeAttachment(file)}
              >
                <X size={12} />
              </button>
            </span>
          ))}
          {replyId && (
            <button
              aria-label="Cancelar resposta"
              onClick={() => setReplyId(null)}
            >
              <X size={14} />
            </button>
          )}
        </div>
      )}
      {preparingAttachments && (
        <div className="media-preparing-bar">
          <span />
        </div>
      )}
      <form
        className="message-composer"
        onSubmit={(event) => void submit(event)}
      >
        <div className="composer-wrap">
          <button
            className="attach-button"
            type="button"
            aria-label="Adicionar imagem ou arquivo"
            title="Imagem, PDF ou texto · anexos pequenos"
            disabled={attachments.length >= 2}
            onClick={() =>
              document.getElementById(`upload-${channel.id}`)?.click()
            }
          >
            <Paperclip size={17} />
          </button>
          <button
            className="emoji-button"
            type="button"
            aria-label="Inserir emoji"
            aria-expanded={emojiOpen}
            onClick={() => setEmojiOpen((value) => !value)}
          >
            <Smile size={17} />
          </button>
          <input
            id={`upload-${channel.id}`}
            className="visually-hidden"
            type="file"
            accept="image/png,image/jpeg,image/webp,application/pdf,text/plain"
            multiple
            onChange={(event) => {
              void attachFiles(event.target.files);
              event.target.value = "";
            }}
          />
          <Textarea
            id={`message-draft-${channel.id}`}
            ref={editorRef}
            aria-label={`Mensagem para #${channel.name}`}
            value={draft}
            onChange={(event) =>
              handleDraft(event.target.value, event.target.selectionStart)
            }
            onKeyDown={keyDown}
            placeholder={`Mensagem para #${channel.name}`}
            rows={1}
            maxLength={4000}
            className="composer-message-input"
          />
          <button
            className="send-button"
            type="submit"
            disabled={!draft.trim() && !attachments.length}
            aria-label="Enviar mensagem"
          >
            <Send size={17} />
          </button>
          {emojiOpen && (
            <div
              className="emoji-picker"
              role="menu"
              aria-label="Emojis rápidos"
            >
              {["🙂", "✨", "🎉", "❤️", "👍", "😂", "🤔", "🙌"].map((emoji) => (
                <button
                  key={emoji}
                  type="button"
                  role="menuitem"
                  onClick={() => insertEmoji(emoji)}
                  aria-label={`Inserir ${emoji}`}
                >
                  {emoji}
                </button>
              ))}
            </div>
          )}
          {mentionQuery !== null && suggestions.length > 0 && (
            <div
              className="mention-picker"
              role="listbox"
              aria-label="Mencionar pessoa"
            >
              {suggestions.map((member) => (
                <button
                  className="mention-option"
                  key={member.uid}
                  type="button"
                  role="option"
                  onClick={() => insertMention(member)}
                >
                  <Avatar
                    path={member.profile?.avatarDataUrl}
                    name={member.profile?.displayName ?? "Membro"}
                    seed={member.uid}
                    size="sm"
                  />
                  <span>{member.profile?.displayName}</span>
                  <AtSign size={13} />
                </button>
              ))}
            </div>
          )}
        </div>
        <div className="composer-hint">
          <span>
            {error ? (
              <>
                {" "}
                <AlertCircle size={12} /> Confira o aviso acima
              </>
            ) : (
              <>
                {" "}
                <Radio size={12} /> Anexos pequenos no Firestore
              </>
            )}
          </span>
          <small>
            <kbd>Enter</kbd> envia <i /> <kbd>Shift</kbd> + <kbd>Enter</kbd>{" "}
            pula linha
          </small>
          <small>{draft.length > 3600 ? `${draft.length}/4000` : ""}</small>
        </div>
      </form>
    </section>
  );
}
