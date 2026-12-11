import { Inject, Injectable, Logger } from "@nestjs/common";
import nodemailer, { type Transporter } from "nodemailer";
import { APP_ENV } from "../../config/app-config.module";
import type { Env } from "../../config/env.schema";

// Port de livraison : le service d'authentification ne dépend pas de SMTP. Les
// tests remplacent cette implémentation par une boîte mémoire, sans réseau.
export const MAILER = Symbol("MAILER");

export type Mailer = {
  readonly sendPasswordReset: (input: {
    readonly to: string;
    readonly link: string;
    readonly expiresMinutes: number;
  }) => Promise<void>;
  readonly sendAccountDeleted: (input: { readonly to: string }) => Promise<void>;
  // RF-80 : invitation à un workspace partagé. Le jeton en clair n'existe que
  // dans cet e-mail, jamais dans une réponse de l'API.
  readonly sendWorkspaceInvitation: (input: {
    readonly to: string;
    readonly workspaceName: string;
    readonly inviterName: string;
    readonly role: string;
    readonly token: string;
    readonly expiresDays: number;
  }) => Promise<void>;
  // RF-52 : résumé quotidien automatique (activé par l'utilisateur).
  readonly sendDailySummary: (input: {
    readonly to: string;
    readonly date: string;
    readonly tasksDue: number;
    readonly estimateMinutes: number;
  }) => Promise<void>;
  // RF-45 : bilan hebdomadaire, à la demande ou par le worker du lundi.
  readonly sendWeeklyReview: (input: {
    readonly to: string;
    readonly weekStart: string;
    readonly weekEnd: string;
    readonly completedTasks: number;
    readonly postponedReminders: number;
    readonly trackedSeconds: number;
  }) => Promise<void>;
};

type SmtpTransportOptions =
  | string
  | {
      readonly host: string;
      readonly port: number;
      readonly secure: boolean;
      readonly auth?: { readonly user: string; readonly pass: string };
    };

// Priorité à `SMTP_URL` (forme historique) puis au quadruplet hôte/port/
// identifiants déjà présent dans les `.env` de développement. Le port 465 ouvre
// une session TLS implicite ; les autres ports démarrent en clair et montent en
// STARTTLS si le serveur l'annonce. Une paire identifiant/mot de passe
// incomplète ne produit pas d'authentification, plutôt qu'un demi-secret.
export function smtpTransportOptions(
  env: Pick<Env, "SMTP_URL" | "SMTP_HOST" | "SMTP_PORT" | "SMTP_USER" | "SMTP_PASSWORD">,
): SmtpTransportOptions | null {
  if (env.SMTP_URL !== undefined) {
    return env.SMTP_URL;
  }
  if (env.SMTP_HOST === undefined) {
    return null;
  }
  const auth =
    env.SMTP_USER === undefined || env.SMTP_PASSWORD === undefined
      ? undefined
      : { user: env.SMTP_USER, pass: env.SMTP_PASSWORD };
  return {
    host: env.SMTP_HOST,
    port: env.SMTP_PORT,
    secure: env.SMTP_PORT === 465,
    ...(auth === undefined ? {} : { auth }),
  };
}

function maskEmail(email: string): string {
  const [local, domain] = email.split("@");
  if (local === undefined || domain === undefined) {
    return "***";
  }
  return `${local.slice(0, 2)}***@${domain}`;
}

@Injectable()
export class SmtpMailer implements Mailer {
  private readonly logger = new Logger(SmtpMailer.name);
  private readonly transport: Transporter | null;
  private readonly from: string;

  constructor(@Inject(APP_ENV) env: Env) {
    this.from = env.MAIL_FROM;
    const options = smtpTransportOptions(env);
    this.transport = options === null ? null : nodemailer.createTransport(options);
  }

  private async send(to: string, subject: string, text: string): Promise<void> {
    if (this.transport === null) {
      // Aucun jeton ni lien n'est journalisé : seule l'absence de configuration
      // est signalée (S-5).
      this.logger.warn(
        `SMTP non configuré (SMTP_URL ou SMTP_HOST) : e-mail « ${subject} » non envoyé à ${maskEmail(to)}`,
      );
      return;
    }

    await this.transport.sendMail({ from: this.from, to, subject, text });
  }

  async sendPasswordReset(input: {
    to: string;
    link: string;
    expiresMinutes: number;
  }): Promise<void> {
    await this.send(
      input.to,
      "Réinitialisez votre mot de passe Focus",
      [
        "Une réinitialisation de mot de passe a été demandée pour votre compte Focus.",
        "",
        `Ouvrez ce lien dans les ${input.expiresMinutes} minutes :`,
        input.link,
        "",
        "Si vous n'êtes pas à l'origine de cette demande, ignorez cet e-mail.",
      ].join("\n"),
    );
  }

  async sendDailySummary(input: {
    to: string;
    date: string;
    tasksDue: number;
    estimateMinutes: number;
  }): Promise<void> {
    await this.send(
      input.to,
      `Votre journée Focus — ${input.date}`,
      [
        `Résumé du ${input.date}.`,
        "",
        `Tâches à faire aujourd'hui : ${input.tasksDue}`,
        `Charge estimée : ${input.estimateMinutes} min`,
        "",
        "Ouvrez Focus pour voir le détail.",
      ].join("\n"),
    );
  }

  async sendWeeklyReview(input: {
    to: string;
    weekStart: string;
    weekEnd: string;
    completedTasks: number;
    postponedReminders: number;
    trackedSeconds: number;
  }): Promise<void> {
    const trackedMinutes = Math.round(input.trackedSeconds / 60);
    await this.send(
      input.to,
      `Votre bilan Focus — semaine du ${input.weekStart}`,
      [
        `Bilan de la semaine du ${input.weekStart} au ${input.weekEnd}.`,
        "",
        `Tâches terminées : ${input.completedTasks}`,
        `Rappels reportés : ${input.postponedReminders}`,
        `Temps suivi : ${trackedMinutes} min`,
        "",
        "Retrouvez le détail dans Focus, onglet Statistiques.",
      ].join("\n"),
    );
  }

  async sendWorkspaceInvitation(input: {
    to: string;
    workspaceName: string;
    inviterName: string;
    role: string;
    token: string;
    expiresDays: number;
  }): Promise<void> {
    await this.send(
      input.to,
      `Invitation à l'espace « ${input.workspaceName} » sur Focus`,
      [
        `${input.inviterName} vous invite à rejoindre l'espace « ${input.workspaceName} » avec le rôle ${input.role}.`,
        "",
        `Code d'invitation, valable ${input.expiresDays} jours :`,
        input.token,
        "",
        "Saisissez ce code dans Focus, écran Membres, pour rejoindre l'espace.",
        "Si vous ne connaissez pas cette personne, ignorez cet e-mail.",
      ].join("\n"),
    );
  }

  async sendAccountDeleted(input: { to: string }): Promise<void> {
    await this.send(
      input.to,
      "Votre compte Focus a été supprimé",
      [
        "Votre compte Focus a été désactivé immédiatement.",
        "Toutes vos données seront définitivement purgées sous 30 jours.",
        "",
        "Si vous n'êtes pas à l'origine de cette demande, contactez le support.",
      ].join("\n"),
    );
  }
}
