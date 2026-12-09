import { describe, expect, it } from "vitest";
import { Timestamp } from "firebase/firestore";
import { normalizeChatMessage } from "../src/utils/messageData";

describe("normalização de mensagens Firestore", () => {
  it("suporta serverTimestamp pendente e campos opcionais ausentes", () => {
    const message = normalizeChatMessage("local-1", {
      authorId: "u1",
      content: "Olá 🙂",
      createdAt: null,
      attachments: null,
    }, true);
    expect(message.id).toBe("local-1");
    expect(message.content).toBe("Olá 🙂");
    expect(message.createdAt).toBeInstanceOf(Timestamp);
    expect(message.attachments).toEqual([]);
    expect(message.mentionIds).toEqual([]);
    expect(message.pending).toBe(true);
  });

  it("mantém cartões de convite válidos e ignora formatos inválidos", () => {
    const code = "a".repeat(48);
    const message = normalizeChatMessage("invite-1", {
      authorId: "u1",
      content: "Convite para a comunidade",
      createdAt: Timestamp.now(),
      inviteCard: {
        code,
        serverId: "server-1",
        serverName: "Clube",
        description: "Conversas e ideias",
        serverIconDataUrl: null,
      },
    });
    expect(message.inviteCard?.code).toBe(code);
    expect(normalizeChatMessage("bad-invite", {
      authorId: "u1",
      content: "Convite",
      createdAt: Timestamp.now(),
      inviteCard: { code: "not-a-code" },
    }).inviteCard).toBeUndefined();
  });

  it("ignora campos com tipos inesperados sem quebrar a renderização", () => {
    const message = normalizeChatMessage("legacy-1", {
      authorId: 42,
      content: { text: "wrong type" },
      createdAt: "yesterday",
      attachments: [{ dataUrl: 4 }, null],
      mentionIds: ["u1", 2],
      replyToId: { id: "x" },
    });
    expect(message.authorId).toBe("unknown");
    expect(message.content).toBe("");
    expect(message.createdAt).toBeInstanceOf(Timestamp);
    expect(message.attachments).toEqual([]);
    expect(message.mentionIds).toEqual(["u1"]);
    expect(message.replyToId).toBeNull();
  });
});
