import { invokeDesktop, isTauriRuntime } from "../desktop/desktop-bridge";

// RF-50/RF-51 — notifications locales Web et bureau. Sur le Web, le service
// worker affiche la notification (onglet en arrière-plan inclus) ; sur le
// bureau, la commande Tauri passe par `NotificationExt`. Aucun push serveur
// ici : un rappel n'est délivré que tant que l'application est ouverte.

export type LocalNotificationPermission = "granted" | "denied" | "undetermined";

export type LocalNotificationInput = {
  readonly title: string;
  readonly body: string;
  readonly tag?: string;
  readonly taskId?: string;
};

// `setTimeout` est borné à ~24,8 jours par les navigateurs : un rappel plus
// lointain est réarmé par tranches plutôt que tronqué silencieusement.
const MAX_TIMEOUT_MS = 2_147_000_000;
const timers = new Map<number, ReturnType<typeof setTimeout>>();
let nextTimerId = 0;

function permissionOf(value: NotificationPermission): LocalNotificationPermission {
  if (value === "granted") return "granted";
  if (value === "denied") return "denied";
  return "undetermined";
}

async function ensureServiceWorker(): Promise<ServiceWorkerRegistration | null> {
  if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) {
    return null;
  }
  try {
    const existing = await navigator.serviceWorker.getRegistration("/");
    if (existing !== undefined) {
      return existing;
    }
    return await navigator.serviceWorker.register("/sw.js", { scope: "/" });
  } catch {
    return null;
  }
}

/** Prépare le canal local Web ; sans effet sur bureau et mobile. */
export async function prepareNotificationChannel(): Promise<void> {
  await ensureServiceWorker();
}

export async function getNotificationPermission(): Promise<LocalNotificationPermission> {
  // Le bureau passe par le système via Tauri : pas de permission navigateur.
  if (isTauriRuntime()) {
    return "granted";
  }
  if (typeof Notification === "undefined") {
    return "denied";
  }
  return permissionOf(Notification.permission);
}

export async function requestNotificationPermission(): Promise<LocalNotificationPermission> {
  if (isTauriRuntime()) {
    return "granted";
  }
  if (typeof Notification === "undefined") {
    return "denied";
  }
  try {
    return permissionOf(await Notification.requestPermission());
  } catch {
    return "denied";
  }
}

export async function showLocalNotification(input: LocalNotificationInput): Promise<boolean> {
  if (isTauriRuntime()) {
    try {
      await invokeDesktop("send_notification", { title: input.title, body: input.body });
      return true;
    } catch {
      return false;
    }
  }

  if (typeof Notification === "undefined" || Notification.permission !== "granted") {
    return false;
  }

  const options: NotificationOptions = {
    body: input.body,
    ...(input.tag === undefined ? {} : { tag: input.tag }),
    ...(input.taskId === undefined ? {} : { data: { taskId: input.taskId } }),
  };

  const registration = await ensureServiceWorker();
  if (registration !== null) {
    try {
      await registration.showNotification(input.title, options);
      return true;
    } catch {
      // Certains navigateurs refusent `showNotification` : le constructeur
      // reste un repli tant que la page est ouverte.
    }
  }

  try {
    const fallback = new Notification(input.title, options);
    fallback.onclick = () => {
      window.focus();
    };
    return true;
  } catch {
    return false;
  }
}

function armTimer(timerId: number, fireAt: number, deliver: () => void): void {
  const remaining = fireAt - Date.now();
  if (remaining <= 0) {
    timers.delete(timerId);
    deliver();
    return;
  }

  const step = Math.min(remaining, MAX_TIMEOUT_MS);
  const timer = setTimeout(() => {
    if (!timers.has(timerId)) {
      return;
    }
    if (step < remaining) {
      armTimer(timerId, fireAt, deliver);
      return;
    }
    timers.delete(timerId);
    deliver();
  }, step);
  timers.set(timerId, timer);
}

/** Planifie une notification locale ; renvoie un identifiant annulable. */
export async function scheduleLocalNotification(
  input: LocalNotificationInput & { readonly delaySeconds: number },
): Promise<string | null> {
  if ((await getNotificationPermission()) !== "granted") {
    return null;
  }

  if (isTauriRuntime()) {
    try {
      const result = await invokeDesktop("schedule_notification", {
        delaySeconds: Math.max(0, Math.round(input.delaySeconds)),
        title: input.title,
        body: input.body,
      });
      return typeof result === "number" && Number.isInteger(result) ? `tauri:${result}` : null;
    } catch {
      return null;
    }
  }

  nextTimerId += 1;
  const timerId = nextTimerId;
  armTimer(timerId, Date.now() + Math.max(0, input.delaySeconds) * 1000, () => {
    void showLocalNotification(input);
  });
  return `web:${timerId}`;
}

export async function cancelLocalNotification(identifier: string | null): Promise<void> {
  if (identifier === null) {
    return;
  }

  if (identifier.startsWith("tauri:")) {
    const id = Number(identifier.slice("tauri:".length));
    if (!Number.isInteger(id)) {
      return;
    }
    try {
      await invokeDesktop("cancel_scheduled_notification", { id });
    } catch {
      return;
    }
    return;
  }

  if (identifier.startsWith("web:")) {
    const id = Number(identifier.slice("web:".length));
    if (!Number.isInteger(id)) {
      return;
    }
    const timer = timers.get(id);
    if (timer === undefined) {
      return;
    }
    clearTimeout(timer);
    timers.delete(id);
  }
}

// --- Web Push subscription (RF-51 V1.1) ---

import type { WebPushSubscription } from "@focus/contracts";

function urlBase64ToUint8Array(base64: string): Uint8Array<ArrayBuffer> {
  const padding = "=".repeat((4 - (base64.length % 4)) % 4);
  const normalized = (base64 + padding).replace(/-/g, "+").replace(/_/g, "/");
  const raw = atob(normalized);
  const output = new Uint8Array(new ArrayBuffer(raw.length));
  for (let index = 0; index < raw.length; index += 1) {
    output[index] = raw.charCodeAt(index);
  }
  return output;
}

export async function subscribeWebPush(
  publicKey: string,
): Promise<WebPushSubscription | null> {
  const registration = await ensureServiceWorker();
  if (registration === null) {
    return null;
  }
  try {
    const existing = await registration.pushManager.getSubscription();
    const subscription =
      existing ??
      (await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(publicKey),
      }));
    const json = subscription.toJSON();
    const endpoint = json.endpoint;
    const p256dh = json.keys?.p256dh;
    const auth = json.keys?.auth;
    if (
      typeof endpoint !== "string" ||
      typeof p256dh !== "string" ||
      typeof auth !== "string"
    ) {
      return null;
    }
    return { endpoint, keys: { p256dh, auth } };
  } catch {
    return null;
  }
}
