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
