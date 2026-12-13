import { describe, expect, it } from "vitest";
import { inviteCodeFromParam } from "./invite-return";

describe("inviteCodeFromParam", () => {
  it("garde le code d'une invitation", () => {
    expect(inviteCodeFromParam("code-invitation-0123456789")).toBe("code-invitation-0123456789");
  });

  it("ignore les espaces autour du code", () => {
    expect(inviteCodeFromParam("  code-0123456789  ")).toBe("code-0123456789");
  });

  it("ne rend rien sans code", () => {
    expect(inviteCodeFromParam(undefined)).toBeNull();
    expect(inviteCodeFromParam("")).toBeNull();
    expect(inviteCodeFromParam("   ")).toBeNull();
  });

  it("garde le premier code quand le paramètre est répété", () => {
    expect(inviteCodeFromParam(["premier", "second"])).toBe("premier");
  });
});
