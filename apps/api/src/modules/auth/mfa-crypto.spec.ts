import { describe, expect, it } from "vitest";
import { MfaCrypto } from "./mfa-crypto";

describe("MfaCrypto", () => {
  it("chiffre et relit un secret", () => {
    const crypto = new MfaCrypto("application-secret");
    const sealed = crypto.seal("JBSWY3DPEHPK3PXP");

    expect(sealed).not.toContain("JBSWY3DPEHPK3PXP");
    expect(crypto.open(sealed)).toBe("JBSWY3DPEHPK3PXP");
  });

  it("ne produit pas deux fois le même chiffré", () => {
    const crypto = new MfaCrypto("application-secret");

    expect(crypto.seal("secret")).not.toBe(crypto.seal("secret"));
  });

  it("refuse une valeur chiffrée avec une autre clé", () => {
    const sealed = new MfaCrypto("autre-secret").seal("secret");

    expect(() => new MfaCrypto("application-secret").open(sealed)).toThrow();
  });

  it("refuse une valeur altérée", () => {
    const crypto = new MfaCrypto("application-secret");
    const sealed = crypto.seal("secret");
    const [iv, tag, ciphertext] = sealed.split(".");
    const body = ciphertext ?? "";
    // On change réellement un octet du chiffré : ajouter un caractère en fin de
    // base64url ne modifie pas toujours les octets décodés (bits de bourrage).
    const flipped = `${body.charAt(0) === "A" ? "B" : "A"}${body.slice(1)}`;
    const tampered = [iv, tag, flipped].join(".");

    expect(() => crypto.open(tampered)).toThrow();
    expect(() => crypto.open("pas-un-secret")).toThrow();
  });
});
