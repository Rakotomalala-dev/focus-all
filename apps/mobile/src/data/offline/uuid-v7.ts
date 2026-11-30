// UUID v7 (RFC 9562) sans dépendance : les identifiants créés hors ligne
// doivent être ordonnables dans le temps pour que le journal serveur et la
// réconciliation restent déterministes (ADR-017). Sur React Native, `crypto`
// n'est pas garanti : on retombe sur `Math.random` uniquement pour les octets
// aléatoires, jamais pour l'horodatage.
function randomBytes(length: number): Uint8Array {
  const bytes = new Uint8Array(length);
  const cryptoObject = globalThis.crypto;
  if (cryptoObject !== undefined && typeof cryptoObject.getRandomValues === "function") {
    cryptoObject.getRandomValues(bytes);
    return bytes;
  }
  for (let index = 0; index < length; index += 1) {
    bytes[index] = Math.floor(Math.random() * 256);
  }
  return bytes;
}

function hex(byte: number): string {
  return byte.toString(16).padStart(2, "0");
}

export function uuidV7(now: number = Date.now()): string {
  const bytes = randomBytes(16);

  // 48 bits d'horodatage Unix en millisecondes, gros-boutiste.
  bytes[0] = Math.floor(now / 2 ** 40) & 0xff;
  bytes[1] = Math.floor(now / 2 ** 32) & 0xff;
  bytes[2] = Math.floor(now / 2 ** 24) & 0xff;
  bytes[3] = Math.floor(now / 2 ** 16) & 0xff;
  bytes[4] = Math.floor(now / 2 ** 8) & 0xff;
  bytes[5] = now & 0xff;

  // Version 7 (0b0111) puis variante RFC 9562 (0b10).
  bytes[6] = 0x70 | ((bytes[6] ?? 0) & 0x0f);
  bytes[8] = 0x80 | ((bytes[8] ?? 0) & 0x3f);

  const parts: string[] = [];
  for (let index = 0; index < 16; index += 1) {
    parts.push(hex(bytes[index] ?? 0));
  }

  return [
    parts.slice(0, 4).join(""),
    parts.slice(4, 6).join(""),
    parts.slice(6, 8).join(""),
    parts.slice(8, 10).join(""),
    parts.slice(10, 16).join(""),
  ].join("-");
}
