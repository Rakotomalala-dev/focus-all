import { describe, expect, it } from "vitest";
import { base32Decode, base32Encode, generateTotpSecret, totpCode, verifyTotp } from "./totp";

// Vecteurs officiels de la RFC 6238 (annexe B), secret ASCII
// « 12345678901234567890 » pour SHA-1.
const RFC_SECRET = base32Encode(Buffer.from("12345678901234567890", "ascii"));

describe("totp", () => {
  it("retrouve les codes de la RFC 6238", () => {
    const vectors: readonly (readonly [number, string])[] = [
      [59_000, "287082"],
      [1_111_111_109_000, "081804"],
      [1_111_111_111_000, "050471"],
      [1_234_567_890_000, "005924"],
      [2_000_000_000_000, "279037"],
      [20_000_000_000_000, "353130"],
    ];

    for (const [atMs, expected] of vectors) {
      expect(totpCode(RFC_SECRET, atMs)).toBe(expected);
    }
  });

  it("tolère un pas d'écart d'horloge et refuse au-delà", () => {
    const at = 1_111_111_111_000;
    const previous = totpCode(RFC_SECRET, at - 30_000);
    const next = totpCode(RFC_SECRET, at + 30_000);
    const tooFar = totpCode(RFC_SECRET, at + 90_000);

    expect(verifyTotp(RFC_SECRET, previous, at)).toBe(true);
    expect(verifyTotp(RFC_SECRET, next, at)).toBe(true);
    expect(verifyTotp(RFC_SECRET, tooFar, at)).toBe(false);
  });

  it("refuse un code mal formé", () => {
    const at = 59_000;
    expect(verifyTotp(RFC_SECRET, "2870821", at)).toBe(false);
    expect(verifyTotp(RFC_SECRET, "abc123", at)).toBe(false);
    expect(verifyTotp(RFC_SECRET, "", at)).toBe(false);
  });

  it("encode et décode le Base32 sans perte", () => {
    const bytes = Buffer.from("0123456789abcdefghij", "ascii");
    expect(base32Decode(base32Encode(bytes)).equals(bytes)).toBe(true);
    expect(base32Decode("GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ").toString("ascii")).toBe(
      "12345678901234567890",
    );
  });

  it("génère un secret décodable de 160 bits", () => {
    expect(base32Decode(generateTotpSecret())).toHaveLength(20);
  });
});
