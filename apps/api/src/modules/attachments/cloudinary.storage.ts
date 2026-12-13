import { createHash } from "node:crypto";
import type { AttachmentStorage } from "./attachment.storage";

// RF-21 : adaptateur Cloudinary du port `ATTACHMENT_STORAGE`. Il remplace le
// disque local par un stockage objet répliqué, sans ajouter de dépendance : le
// SDK officiel ne servirait qu'à signer et à poster, deux appels que `fetch` et
// `node:crypto` couvrent. Les fichiers sont envoyés en `raw` (aucune
// transformation) et en type `private` : ils ne sont pas servis par le CDN, la
// lecture passe par une URL signée de courte durée.

const API_ROOT = "https://api.cloudinary.com/v1_1";

// Cloudinary impose une extension au `public_id` d'un fichier `raw`. La clé du
// port (`workspaceId/attachmentId`) n'en porte pas : l'adaptateur ajoute `.txt`
// des deux côtés, l'extension d'origine restant dans la colonne `fileName`.
// `.bin` est refusé par Cloudinary (« resources with extension bin are not
// allowed », liste des extensions bloquées) ; `.txt` est accepté et les octets
// sont stockés tels quels, sans transformation.
const RAW_EXTENSION = ".txt";
const DOWNLOAD_TTL_SECONDS = 60;

export type CloudinaryCredentials = {
  readonly cloudName: string;
  readonly apiKey: string;
  readonly apiSecret: string;
};

// Forme officielle : `cloudinary://<api_key>:<api_secret>@<cloud_name>`.
export function parseCloudinaryUrl(raw: string): CloudinaryCredentials {
  const prefix = "cloudinary://";
  if (!raw.startsWith(prefix)) {
    throw new Error("CLOUDINARY_URL doit commencer par « cloudinary:// »");
  }
  const rest = raw.slice(prefix.length);
  const at = rest.lastIndexOf("@");
  if (at <= 0) {
    throw new Error("CLOUDINARY_URL doit contenir « @<cloud_name> »");
  }
  const auth = rest.slice(0, at);
  const colon = auth.indexOf(":");
  if (colon <= 0 || colon === auth.length - 1) {
    throw new Error("CLOUDINARY_URL doit contenir « <api_key>:<api_secret> »");
  }
  return {
    cloudName: rest.slice(at + 1),
    apiKey: auth.slice(0, colon),
    apiSecret: auth.slice(colon + 1),
  };
}

// Signature SHA-1 de l'Upload API : paramètres triés par clé, joints par `&`,
// suivis du secret. Aucun paramètre vide n'entre dans la chaîne signée.
export function signCloudinaryParams(
  params: Readonly<Record<string, string>>,
  apiSecret: string,
): string {
  const toSign = Object.keys(params)
    .filter((name) => params[name] !== undefined && params[name] !== "")
    .sort()
    .map((name) => `${name}=${params[name]}`)
    .join("&");
  return createHash("sha1").update(`${toSign}${apiSecret}`).digest("hex");
}

export class CloudinaryAttachmentStorage implements AttachmentStorage {
  private readonly credentials: CloudinaryCredentials;
  private readonly fetchImpl: typeof fetch;

  // `fetchImpl` est injectable pour tester l'adaptateur sans réseau.
  constructor(credentials: CloudinaryCredentials, fetchImpl: typeof fetch = fetch) {
    this.credentials = credentials;
    this.fetchImpl = fetchImpl;
  }

  async write(key: string, content: Buffer): Promise<void> {
    const publicId = publicIdOf(key);
    const form = new FormData();
    form.append("file", new Blob([content]), publicId);
    form.append("public_id", publicId);
    form.append("type", "private");
    form.append("timestamp", String(nowSeconds()));
    await this.send("raw/upload", form, `envoi de ${publicId}`);
  }

  async read(key: string): Promise<Buffer> {
    // Un fichier privé n'est pas mis en cache : chaque lecture redemande l'URL
    // signée, valable une minute.
    const response = await this.fetchImpl(this.downloadUrl(publicIdOf(key)));
    if (!response.ok) {
      const reason = await this.failureReason(response);
      throw new Error(`Cloudinary : lecture refusée (${response.status})${reason}`);
    }
    return Buffer.from(await response.arrayBuffer());
  }

  async remove(key: string): Promise<void> {
    const form = new FormData();
    form.append("public_id", publicIdOf(key));
    form.append("type", "private");
    form.append("invalidate", "true");
    form.append("timestamp", String(nowSeconds()));
    await this.send("raw/destroy", form, `suppression de ${key}`);
  }

  // URL signée de téléchargement d'un fichier `private`, valable une minute.
  private downloadUrl(publicId: string): string {
    const timestamp = nowSeconds();
    const params: Record<string, string> = {
      public_id: publicId,
      type: "private",
      timestamp: String(timestamp),
      expires_at: String(timestamp + DOWNLOAD_TTL_SECONDS),
    };
    const signature = signCloudinaryParams(params, this.credentials.apiSecret);
    const query = new URLSearchParams({ ...params, api_key: this.credentials.apiKey, signature });
    return `${API_ROOT}/${this.credentials.cloudName}/raw/download?${query.toString()}`;
  }

  private async send(path: string, form: FormData, action: string): Promise<void> {
    const response = await this.fetchImpl(`${API_ROOT}/${this.credentials.cloudName}/${path}`, {
      method: "POST",
      // Le `Content-Type` multipart est posé par `fetch` avec sa frontière.
      headers: { Authorization: this.basicAuth() },
      body: form,
    });
    if (!response.ok) {
      // Le message ne recopie jamais l'URL complète : elle contient les clés.
      const reason = await this.failureReason(response);
      throw new Error(`Cloudinary : ${action} échoué (${response.status})${reason}`);
    }
  }

  // Le corps d'erreur de l'API porte la cause réelle (« missing permissions »,
  // « resources with extension bin are not allowed »…). On ne garde que le
  // champ `error.message`, borné, et on masque toute occurrence d'un identifiant.
  private async failureReason(response: Response): Promise<string> {
    let body = "";
    try {
      body = await response.text();
    } catch {
      return "";
    }
    const raw = errorMessageOf(body) ?? body;
    const cleaned = truncate(raw.replaceAll(this.credentials.apiSecret, "***").replaceAll(this.credentials.apiKey, "***"));
    return cleaned === "" ? "" : ` : ${cleaned}`;
  }

  private basicAuth(): string {
    const pair = `${this.credentials.apiKey}:${this.credentials.apiSecret}`;
    return `Basic ${Buffer.from(pair, "utf8").toString("base64")}`;
  }
}

// Message d'une erreur Cloudinary : `{"error":{"message":"…"}}`.
function errorMessageOf(body: string): string | undefined {
  let parsed: unknown;
  try {
    parsed = JSON.parse(body);
  } catch {
    return undefined;
  }
  if (typeof parsed !== "object" || parsed === null || !("error" in parsed)) {
    return undefined;
  }
  const error = parsed.error;
  if (typeof error !== "object" || error === null || !("message" in error)) {
    return undefined;
  }
  return typeof error.message === "string" ? error.message : undefined;
}

function truncate(value: string): string {
  const oneLine = value.replace(/\s+/g, " ").trim();
  return oneLine.length > 300 ? `${oneLine.slice(0, 300)}…` : oneLine;
}

function publicIdOf(key: string): string {
  return `${key}${RAW_EXTENSION}`;
}

function nowSeconds(): number {
  return Math.floor(Date.now() / 1000);
}
