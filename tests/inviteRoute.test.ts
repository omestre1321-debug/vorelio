import { describe, expect, it } from "vitest";
import { inviteCodeFromPath, invitePath } from "../src/utils/inviteRoute";

describe("rotas de convite", () => {
  it("reconhece links diretos com código válido", () => {
    const code = "b".repeat(48);
    expect(inviteCodeFromPath(`/convite/${code}`)).toBe(code);
    expect(inviteCodeFromPath(invitePath(code))).toBe(code);
  });

  it("ignora caminhos incompletos e códigos inválidos", () => {
    expect(inviteCodeFromPath("/convite/" )).toBeNull();
    expect(inviteCodeFromPath("/convite/not-a-code")).toBeNull();
  });
});
