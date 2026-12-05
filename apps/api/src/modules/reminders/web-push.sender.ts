import { Inject, Injectable, Logger } from "@nestjs/common";
import type { WebPushSubscription } from "@focus/contracts";
import webpush from "web-push";
import { APP_ENV } from "../../config/app-config.module";
import type { Env } from "../../config/env.schema";

export const WEB_PUSH_SENDER = "WEB_PUSH_SENDER";

export type WebPushMessage = {
  readonly title: string;
  readonly body: string;
  readonly data?: Record<string, string>;
};

export interface WebPushSender {
  /** Clé publique VAPID, ou `null` quand le canal n'est pas configuré. */
  publicKey(): string | null;
  send(
    subscriptions: readonly WebPushSubscription[],
    message: WebPushMessage,
  ): Promise<void>;
}

// RF-51 : Web Push serveur avec VAPID. Les clés sont optionnelles : sans elles,
// l'API continue de fonctionner et les notifications restent locales/Expo.
@Injectable()
export class VapidWebPushSender implements WebPushSender {
  private readonly logger = new Logger(VapidWebPushSender.name);
  private readonly key: string | null;
  private enabled = false;

  constructor(@Inject(APP_ENV) env: Env) {
    const publicKey = env.VAPID_PUBLIC_KEY;
    const privateKey = env.VAPID_PRIVATE_KEY;
    this.key = publicKey ?? null;

    if (publicKey !== undefined && privateKey !== undefined) {
      try {
        webpush.setVapidDetails(
          env.VAPID_SUBJECT ?? "mailto:no-reply@focus.local",
          publicKey,
          privateKey,
        );
        this.enabled = true;
      } catch (error) {
        // Une paire invalide ne doit pas empêcher le démarrage de l'API.
        this.logger.warn(`Configuration VAPID invalide: ${String(error)}`);
      }
    }
  }

  publicKey(): string | null {
    return this.enabled ? this.key : null;
  }

  async send(
    subscriptions: readonly WebPushSubscription[],
    message: WebPushMessage,
  ): Promise<void> {
    if (!this.enabled || subscriptions.length === 0) {
      return;
    }

    const payload = JSON.stringify(message);
    const results = await Promise.allSettled(
      subscriptions.map((subscription) =>
        webpush.sendNotification(
          { endpoint: subscription.endpoint, keys: subscription.keys },
          payload,
        ),
      ),
    );
    const failures = results.filter((result) => result.status === "rejected");
    if (failures.length === results.length) {
      throw new Error("Web Push a échoué pour tous les abonnements");
    }
    if (failures.length > 0) {
      this.logger.warn(
        `Web Push partiellement délivré (${failures.length}/${results.length} échecs)`,
      );
    }
  }
}
