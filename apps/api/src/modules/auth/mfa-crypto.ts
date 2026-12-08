import { Injectable } from "@nestjs/common";
import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from "node:crypto";

// Le secret TOTP ne doit jamais être lisible dans un dump de base. La clé est
// dérivée du secret JWT existant (HKDF, contexte « mfa ») : aucune variable
// d'environnement nouvelle n'est nécessaire (O3), et un changement de
// `JWT_ACCESS_SECRET` révoque de toute façon toutes les sessions.
const HKDF_SALT = "focus-mfa";
const HKDF_INFO = "totp-secret";
const IV_BYTES = 12;
const TAG_BYTES = 16;

@Injectable()
export class MfaCrypto {
  private readonly key: Buffer;

  // Le secret applicatif est passé par le module (`useFactory` avec APP_ENV) :
  // la classe reste testable sans monter la configuration Nest.
  constructor(applicationSecret: string) {
    this.key = Buffer.from(
      hkdfSync("sha256", applicationSecret, HKDF_SALT, HKDF_INFO, 32),
    );
  }

  /** `iv.tag.ciphertext`, chaque partie en base64url. */
  seal(plain: string): string {
    const iv = randomBytes(IV_BYTES);
    const cipher = createCipheriv("aes-256-gcm", this.key, iv);
    const ciphertext = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
    const tag = cipher.getAuthTag();
    return [iv, tag, ciphertext].map((part) => part.toString("base64url")).join(".");
  }

  /** Lève si la valeur a été altérée ou chiffrée avec une autre clé. */
  open(sealed: string): string {
    const [ivPart, tagPart, ciphertextPart] = sealed.split(".");
    if (ivPart === undefined || tagPart === undefined || ciphertextPart === undefined) {
      throw new Error("Secret MFA illisible");
    }
    const iv = Buffer.from(ivPart, "base64url");
    const tag = Buffer.from(tagPart, "base64url");
    if (iv.length !== IV_BYTES || tag.length !== TAG_BYTES) {
      throw new Error("Secret MFA illisible");
    }
    const decipher = createDecipheriv("aes-256-gcm", this.key, iv);
    decipher.setAuthTag(tag);
    return Buffer.concat([
      decipher.update(Buffer.from(ciphertextPart, "base64url")),
      decipher.final(),
    ]).toString("utf8");
  }
}
