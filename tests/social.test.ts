import { describe, expect, it } from "vitest";
import { generatePublicId, isValidPublicId } from "../src/utils/publicId";
import { conversationDocumentId, friendRequestDocumentId } from "../src/utils/socialIds";

describe("identidade pública", () => {
  it("gera IDs únicos de 8 caracteres sem símbolos ambíguos", () => {
    const ids = Array.from({ length: 100 }, generatePublicId);
    expect(ids.every(isValidPublicId)).toBe(true);
    expect(ids.every((id) => id.length === 8 && !/[01ILO]/.test(id))).toBe(true);
    expect(new Set(ids).size).toBeGreaterThan(95);
  });

  it("rejeita letras e dígitos excluídos", () => {
    expect(isValidPublicId("ABCD2345")).toBe(true);
    for (const invalid of ["ABCD0E45", "ABCD1E45", "ABCDIE45", "ABCDLE45", "ABCDOE45", "abcD2345", "ABCD234"]) {
      expect(isValidPublicId(invalid)).toBe(false);
    }
  });
});

describe("IDs sociais determinísticos", () => {
  it("mantém pedidos direcionais e conversas simétricas", () => {
    expect(friendRequestDocumentId("uid-a", "uid-b")).not.toBe(friendRequestDocumentId("uid-b", "uid-a"));
    expect(conversationDocumentId("uid-a", "uid-b")).toBe(conversationDocumentId("uid-b", "uid-a"));
  });
});
