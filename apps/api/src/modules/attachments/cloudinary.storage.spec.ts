import { describe, expect, it } from "vitest";
import {
  CloudinaryAttachmentStorage,
  parseCloudinaryUrl,
  signCloudinaryParams,
  type CloudinaryCredentials,
} from "./cloudinary.storage";

// RF-21 : l'adaptateur Cloudinary est vérifié sans réseau, avec un `fetch`
// factice qui enregistre l'appel reçu.
const CREDENTIALS: CloudinaryCredentials = {
  cloudName: "focus-demo",
  apiKey: "123456789",
  apiSecret: "secret-cloud",
};

type Call = { readonly url: string; readonly init: RequestInit | undefined };

function recordingFetch(
  respond: (call: Call) => Response,
): { fetchImpl: typeof fetch; calls: Call[] } {
  const calls: Call[] = [];
  const fetchImpl: typeof fetch = async (input, init) => {
    const url =
      typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
    const call = { url, init };
    calls.push(call);
    return respond(call);
  };
  return { fetchImpl, calls };
}

function field(form: FormData, name: string): string {
  const value = form.get(name);
  return typeof value === "string" ? value : "";
}

function formOf(call: Call): FormData {
  return call.init?.body instanceof FormData ? call.init.body : new FormData();
}

describe("parseCloudinaryUrl", () => {
  it("lit la clé, le secret et le nom du compte", () => {
    expect(parseCloudinaryUrl("cloudinary://123456789:secret-cloud@focus-demo")).toEqual(
      CREDENTIALS,
    );
  });

  it("refuse une URL sans identifiants ou sans compte", () => {
    expect(() => parseCloudinaryUrl("https://focus-demo")).toThrow(/cloudinary:\/\//);
    expect(() => parseCloudinaryUrl("cloudinary://123456789@focus-demo")).toThrow(
      /<api_key>:<api_secret>/,
    );
  });
});

describe("signCloudinaryParams", () => {
  it("trie les paramètres et ignore les valeurs vides", () => {
    const signature = signCloudinaryParams({ b: "2", a: "1", vide: "" }, "secret-cloud");

    expect(signature).toBe(signCloudinaryParams({ a: "1", b: "2" }, "secret-cloud"));
    expect(signature).toMatch(/^[0-9a-f]{40}$/);
  });

  it("change avec le secret", () => {
    const params = { public_id: "ws/1.txt", timestamp: "1700000000" };

    expect(signCloudinaryParams(params, "secret-cloud")).not.toBe(
      signCloudinaryParams(params, "autre-secret"),
    );
  });
});

describe("CloudinaryAttachmentStorage", () => {
  const content = Buffer.from("bonjour le focus", "utf8");

  it("envoie le fichier en pièce jointe privée", async () => {
    const { fetchImpl, calls } = recordingFetch(() => new Response("{}", { status: 200 }));
    const storage = new CloudinaryAttachmentStorage(CREDENTIALS, fetchImpl);

    await storage.write("workspace/attachment", content);

    expect(calls).toHaveLength(1);
    const call = calls[0];
    expect(call?.url).toBe("https://api.cloudinary.com/v1_1/focus-demo/raw/upload");
    expect(call?.init?.method).toBe("POST");
    expect(new Headers(call?.init?.headers).get("Authorization")).toBe(
      `Basic ${Buffer.from("123456789:secret-cloud", "utf8").toString("base64")}`,
    );
    const form = formOf(call ?? { url: "", init: undefined });
    expect(field(form, "public_id")).toBe("workspace/attachment.txt");
    expect(field(form, "type")).toBe("private");
    expect(field(form, "timestamp")).toMatch(/^\d+$/);
  });

  it("relit le fichier par une URL signée de courte durée", async () => {
    const { fetchImpl, calls } = recordingFetch(() => new Response(new Uint8Array(content)));
    const storage = new CloudinaryAttachmentStorage(CREDENTIALS, fetchImpl);

    const bytes = await storage.read("workspace/attachment");

    expect(bytes.equals(content)).toBe(true);
    const url = new URL(calls[0]?.url ?? "");
    expect(url.pathname).toBe("/v1_1/focus-demo/raw/download");
    expect(url.searchParams.get("public_id")).toBe("workspace/attachment.txt");
    expect(url.searchParams.get("type")).toBe("private");
    expect(url.searchParams.get("api_key")).toBe("123456789");
    expect(url.searchParams.get("signature")).toMatch(/^[0-9a-f]{40}$/);
    expect(Number(url.searchParams.get("expires_at"))).toBeGreaterThan(
      Number(url.searchParams.get("timestamp")),
    );
  });

  it("échoue quand Cloudinary refuse la lecture", async () => {
    const { fetchImpl } = recordingFetch(() => new Response("nope", { status: 401 }));
    const storage = new CloudinaryAttachmentStorage(CREDENTIALS, fetchImpl);

    await expect(storage.read("workspace/attachment")).rejects.toThrow(/401/);
  });

  it("supprime le fichier par son identifiant public", async () => {
    const { fetchImpl, calls } = recordingFetch(() => new Response("{}", { status: 200 }));
    const storage = new CloudinaryAttachmentStorage(CREDENTIALS, fetchImpl);

    await storage.remove("workspace/attachment");

    expect(calls[0]?.url).toBe("https://api.cloudinary.com/v1_1/focus-demo/raw/destroy");
    const form = formOf(calls[0] ?? { url: "", init: undefined });
    expect(field(form, "public_id")).toBe("workspace/attachment.txt");
    expect(field(form, "type")).toBe("private");
  });

  it("échoue quand Cloudinary refuse l'envoi sans révéler les identifiants", async () => {
    const { fetchImpl } = recordingFetch(() => new Response("nope", { status: 400 }));
    const storage = new CloudinaryAttachmentStorage(CREDENTIALS, fetchImpl);

    await expect(storage.write("workspace/attachment", content)).rejects.toThrow(/400/);
    await expect(storage.write("workspace/attachment", content)).rejects.not.toThrow(
      /secret-cloud/,
    );
  });

  it("recopie la cause renvoyée par Cloudinary, sans les identifiants", async () => {
    const body = JSON.stringify(
      { error: { message: "Request forbidden for 123456789 (actions=[create])" } },
      null,
      2,
    );
    const { fetchImpl } = recordingFetch(() => new Response(body, { status: 403 }));
    const storage = new CloudinaryAttachmentStorage(CREDENTIALS, fetchImpl);

    const failure = storage.write("workspace/attachment", content);
    await expect(failure).rejects.toThrow(/Request forbidden for \*\*\* \(actions=\[create\]\)/);
    await expect(storage.write("workspace/attachment", content)).rejects.not.toThrow(
      /secret-cloud/,
    );
  });
});
