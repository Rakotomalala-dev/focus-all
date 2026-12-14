import { describe, expect, it } from "vitest";
import { loadEnv } from "./env.schema";

const SECRET = "x".repeat(32);

describe("loadEnv", () => {
  it("applique les valeurs par défaut documentées", () => {
    const env = loadEnv({ JWT_ACCESS_SECRET: SECRET });

    expect(env).toEqual({
      NODE_ENV: "development",
      PORT: 4000,
      API_PREFIX: "/api/v1",
      CORS_ORIGINS: ["http://localhost:8081", "http://tauri.localhost", "tauri://localhost"],
      JWT_ACCESS_SECRET: SECRET,
      JWT_ACCESS_TTL: "15m",
      JWT_REFRESH_TTL: "30d",
      JWT_ISSUER: "focus-api",
      JWT_AUDIENCE: "focus-clients",
      REALTIME_HEARTBEAT_MS: 30_000,
      ARGON2_MEMORY_KIB: 19_456,
      ARGON2_TIME_COST: 2,
      SMTP_URL: undefined,
      SMTP_HOST: undefined,
      SMTP_PORT: 587,
      SMTP_USER: undefined,
      SMTP_PASSWORD: undefined,
      MAIL_FROM: "Focus <no-reply@focus.local>",
      APP_PUBLIC_URL: "http://localhost:8081",
      ATTACHMENT_DRIVER: "local",
      ATTACHMENT_DIR: undefined,
      CLOUDINARY_URL: undefined,
    });
  });

  it("accepte Cloudinary avec son URL d'identifiants", () => {
    const env = loadEnv({
      JWT_ACCESS_SECRET: SECRET,
      ATTACHMENT_DRIVER: "cloudinary",
      CLOUDINARY_URL: "cloudinary://123456789:secret-cloud@focus-demo",
    });

    expect(env.ATTACHMENT_DRIVER).toBe("cloudinary");
    expect(env.CLOUDINARY_URL).toBe("cloudinary://123456789:secret-cloud@focus-demo");
  });

  it("refuse le pilote Cloudinary sans identifiants ou mal formés", () => {
    expect(() => loadEnv({ JWT_ACCESS_SECRET: SECRET, ATTACHMENT_DRIVER: "cloudinary" })).toThrow(
      /CLOUDINARY_URL/,
    );
    expect(() =>
      loadEnv({
        JWT_ACCESS_SECRET: SECRET,
        ATTACHMENT_DRIVER: "cloudinary",
        CLOUDINARY_URL: "https://exemple.test",
      }),
    ).toThrow(/CLOUDINARY_URL/);
  });

  it("lit le quadruplet SMTP hôte/port/identifiants", () => {
    const env = loadEnv({
      JWT_ACCESS_SECRET: SECRET,
      SMTP_HOST: "smtp.exemple.test",
      SMTP_PORT: "2525",
      SMTP_USER: "focus",
      SMTP_PASSWORD: "secret-smtp",
    });

    expect(env.SMTP_HOST).toBe("smtp.exemple.test");
    expect(env.SMTP_PORT).toBe(2525);
    expect(env.SMTP_USER).toBe("focus");
    expect(env.SMTP_PASSWORD).toBe("secret-smtp");
  });

  it("autorise les origines locales de la webview Tauri en plus du web", () => {
    const env = loadEnv({ JWT_ACCESS_SECRET: SECRET });

    expect(env.CORS_ORIGINS).toEqual(
      expect.arrayContaining(["http://tauri.localhost", "tauri://localhost"]),
    );
  });

  it("ajoute toujours les origines Tauri même si CORS_ORIGINS les omet", () => {
    const env = loadEnv({ JWT_ACCESS_SECRET: SECRET, CORS_ORIGINS: "http://a.test" });

    expect(env.CORS_ORIGINS).toEqual([
      "http://a.test",
      "http://tauri.localhost",
      "tauri://localhost",
    ]);
  });

  it("lit le port et le préfixe fournis", () => {
    const env = loadEnv({ JWT_ACCESS_SECRET: SECRET, PORT: "4100", API_PREFIX: "/api/v2" });

    expect(env.PORT).toBe(4100);
    expect(env.API_PREFIX).toBe("/api/v2");
  });

  it("retombe sur 4000 pour un PORT vide, mais refuse un PORT non numérique", () => {
    expect(loadEnv({ JWT_ACCESS_SECRET: SECRET, PORT: "" }).PORT).toBe(4000);
    expect(() => loadEnv({ JWT_ACCESS_SECRET: SECRET, PORT: "abc" })).toThrow(/PORT/);
  });

  it("refuse un secret absent ou trop court sans recopier sa valeur", () => {
    expect(() => loadEnv({})).toThrow(/JWT_ACCESS_SECRET/);

    const shortSecret = "trop-court";
    try {
      loadEnv({ JWT_ACCESS_SECRET: shortSecret });
      expect.unreachable("un secret court doit faire échouer le chargement");
    } catch (error) {
      // Le message cite la variable, jamais sa valeur (S-5/S-12).
      expect(error instanceof Error ? error.message : "").not.toContain(shortSecret);
    }
  });

  it("refuse un préfixe sans barre oblique et un NODE_ENV inconnu", () => {
    expect(() => loadEnv({ JWT_ACCESS_SECRET: SECRET, API_PREFIX: "api/v1" })).toThrow(
      /API_PREFIX/,
    );
    expect(() => loadEnv({ JWT_ACCESS_SECRET: SECRET, NODE_ENV: "staging" })).toThrow(/NODE_ENV/);
  });

  it("découpe CORS_ORIGINS en ignorant les entrées vides", () => {
    const env = loadEnv({
      JWT_ACCESS_SECRET: SECRET,
      CORS_ORIGINS: " http://a.test , http://b.test ,, ",
    });

    expect(env.CORS_ORIGINS).toEqual([
      "http://a.test",
      "http://b.test",
      "http://tauri.localhost",
      "tauri://localhost",
    ]);
  });
});
