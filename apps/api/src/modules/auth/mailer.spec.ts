import { describe, expect, it, vi } from "vitest";
import { loadEnv } from "../../config/env.schema";
import { SmtpMailer, smtpTransportOptions } from "./mailer";

// `nodemailer` crée un transport sans se connecter : le mock vérifie seulement
// que la configuration venue du `.env` est bien transmise, sans réseau.
const nodemailerMock = vi.hoisted(() => {
  const sendMail = vi.fn(async (_message: unknown): Promise<unknown> => ({}));
  const createTransport = vi.fn((_options: unknown) => ({ sendMail }));
  return { sendMail, createTransport };
});

vi.mock("nodemailer", () => ({
  default: { createTransport: nodemailerMock.createTransport },
}));

const SECRET = "x".repeat(32);

function envWith(extra: Record<string, string> = {}) {
  return loadEnv({ JWT_ACCESS_SECRET: SECRET, ...extra });
}

describe("smtpTransportOptions", () => {
  it("privilégie SMTP_URL quand elle est fournie", () => {
    const env = envWith({
      SMTP_URL: "smtp://user:pass@smtp.exemple.test:2525",
      SMTP_HOST: "ignored.test",
    });

    expect(smtpTransportOptions(env)).toBe("smtp://user:pass@smtp.exemple.test:2525");
  });

  it("compose un transport depuis SMTP_HOST/MTP_PORT et les identifiants", () => {
    const env = envWith({
      SMTP_HOST: "smtp.exemple.test",
      SMTP_PORT: "587",
      SMTP_USER: "bot",
      SMTP_PASSWORD: "mot-de-passe",
    });

    expect(smtpTransportOptions(env)).toEqual({
      host: "smtp.exemple.test",
      port: 587,
      secure: false,
      auth: { user: "bot", pass: "mot-de-passe" },
    });
  });

  it("active le TLS implicite sur le port 465", () => {
    const env = envWith({ SMTP_HOST: "smtp.exemple.test", SMTP_PORT: "465" });

    expect(smtpTransportOptions(env)).toEqual({
      host: "smtp.exemple.test",
      port: 465,
      secure: true,
    });
  });

  it("ne produit aucune authentification partielle", () => {
    const env = envWith({ SMTP_HOST: "smtp.exemple.test", SMTP_USER: "bot" });

    expect(smtpTransportOptions(env)).toEqual({
      host: "smtp.exemple.test",
      port: 587,
      secure: false,
    });
  });

  it("reste inactif sans hôte ni URL", () => {
    expect(smtpTransportOptions(envWith())).toBeNull();
  });
});

describe("SmtpMailer", () => {
  it("envoie le lien de réinitialisation avec la configuration du .env", async () => {
    nodemailerMock.createTransport.mockClear();
    nodemailerMock.sendMail.mockClear();
    const env = envWith({
      SMTP_HOST: "smtp.exemple.test",
      SMTP_PORT: "2525",
      SMTP_USER: "bot",
      SMTP_PASSWORD: "mot-de-passe",
      MAIL_FROM: "Focus <no-reply@focus.test>",
    });

    const mailer = new SmtpMailer(env);
    await mailer.sendPasswordReset({
      to: "ada@focus.local",
      link: "https://focus.test/reset?token=abc",
      expiresMinutes: 30,
    });

    expect(nodemailerMock.createTransport).toHaveBeenCalledWith({
      host: "smtp.exemple.test",
      port: 2525,
      secure: false,
      auth: { user: "bot", pass: "mot-de-passe" },
    });
    expect(nodemailerMock.sendMail).toHaveBeenCalledTimes(1);
    const message = nodemailerMock.sendMail.mock.calls[0]?.[0] as
      | { from?: string; to?: string; text?: string }
      | undefined;
    expect(message?.from).toBe("Focus <no-reply@focus.test>");
    expect(message?.to).toBe("ada@focus.local");
    expect(message?.text).toContain("https://focus.test/reset?token=abc");
  });

  it("n'envoie rien et ne journalise aucun lien sans configuration", async () => {
    nodemailerMock.createTransport.mockClear();
    nodemailerMock.sendMail.mockClear();

    const mailer = new SmtpMailer(envWith());
    await mailer.sendPasswordReset({
      to: "ada@focus.local",
      link: "https://focus.test/reset?token=secret",
      expiresMinutes: 30,
    });

    expect(nodemailerMock.createTransport).not.toHaveBeenCalled();
    expect(nodemailerMock.sendMail).not.toHaveBeenCalled();
  });
});
