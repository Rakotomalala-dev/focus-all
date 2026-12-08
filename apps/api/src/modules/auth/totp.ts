import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";

// TOTP (RFC 6238) sur HMAC-SHA1, 6 chiffres, pas de 30 s — le profil que
// comprennent toutes les applications d'authentification. Implémenté ici plutôt
// que via une dépendance : ~80 lignes contre un paquet de plus (O8).

const BASE32_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
const STEP_SECONDS = 30;
const DIGITS = 6;

export function base32Encode(buffer: Buffer): string {
  let bits = 0;
  let value = 0;
  let output = "";

  for (const byte of buffer) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      bits -= 5;
      output += BASE32_ALPHABET.charAt((value >>> bits) & 0x1f);
    }
  }

  if (bits > 0) {
    output += BASE32_ALPHABET.charAt((value << (5 - bits)) & 0x1f);
  }

  return output;
}

export function base32Decode(encoded: string): Buffer {
  const clean = encoded.replace(/=+$/, "").toUpperCase();
  let bits = 0;
  let value = 0;
  const bytes: number[] = [];

  for (const character of clean) {
    const index = BASE32_ALPHABET.indexOf(character);
    if (index === -1) {
      throw new Error("Secret Base32 invalide");
    }
    value = (value << 5) | index;
    bits += 5;
    if (bits >= 8) {
      bits -= 8;
      bytes.push((value >>> bits) & 0xff);
    }
  }

  return Buffer.from(bytes);
}

/** 160 bits de secret, la longueur recommandée par la RFC 4226. */
export function generateTotpSecret(): string {
  return base32Encode(randomBytes(20));
}

function byteAt(buffer: Buffer, index: number): number {
  return buffer[index] ?? 0;
}

/** Code TOTP à l'instant donné (ms depuis l'époque Unix). */
export function totpCode(secret: string, atMs: number): string {
  const counter = Math.floor(atMs / 1000 / STEP_SECONDS);
  const message = Buffer.alloc(8);
  message.writeUInt32BE(Math.floor(counter / 2 ** 32), 0);
  message.writeUInt32BE(counter >>> 0, 4);

  const digest = createHmac("sha1", base32Decode(secret)).update(message).digest();
  // Troncature dynamique (RFC 4226 §5.3) : les 4 bits de poids faible du
  // dernier octet donnent l'offset des 31 bits suivants.
  const offset = byteAt(digest, digest.length - 1) & 0x0f;
  const binary =
    ((byteAt(digest, offset) & 0x7f) << 24) |
    (byteAt(digest, offset + 1) << 16) |
    (byteAt(digest, offset + 2) << 8) |
    byteAt(digest, offset + 3);

  return String(binary % 10 ** DIGITS).padStart(DIGITS, "0");
}

/**
 * Vérifie un code en tolérant `windowSteps` pas d'écart (±1 par défaut), pour
 * absorber la dérive d'horloge entre le téléphone et le serveur.
 */
export function verifyTotp(
  secret: string,
  code: string,
  atMs: number,
  windowSteps = 1,
): boolean {
  if (!/^\d{6}$/.test(code)) {
    return false;
  }
  const candidate = Buffer.from(code);
  for (let offset = -windowSteps; offset <= windowSteps; offset += 1) {
    const expected = Buffer.from(totpCode(secret, atMs + offset * STEP_SECONDS * 1000));
    if (expected.length === candidate.length && timingSafeEqual(expected, candidate)) {
      return true;
    }
  }
  return false;
}
