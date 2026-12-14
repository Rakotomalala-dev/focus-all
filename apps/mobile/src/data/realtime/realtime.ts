import {
  realtimeMessageSchema,
  type RealtimeEvent,
  type RealtimeEventType,
} from "@focus/contracts";

// RF-80 : canal temps réel du client. Le serveur pousse les mutations des
// autres membres ; le client invalide alors les requêtes concernées (ADR-007),
// il ne recopie jamais l'événement dans un store.
const RECONNECT_DELAY_MS = 3_000;
// Code applicatif du serveur : le jeton est refusé, inutile de réessayer avec
// le même. Un rafraîchissement de session relance le canal (voir le hook).
const UNAUTHORIZED_CLOSE_CODE = 4401;

export type RealtimeHandle = {
  readonly stop: () => void;
};

export function realtimeSocketUrl(baseUrl: string, token: string): string {
  const url = new URL(`${baseUrl.replace(/^http/, "ws")}/realtime`);
  url.searchParams.set("token", token);
  return url.toString();
}

// Clés TanStack Query à invalider, par type d'événement. Les préfixes suffisent :
// `["tasks"]` couvre la liste, le détail et la corbeille.
export function invalidatedKeys(
  type: RealtimeEventType,
): readonly (readonly string[])[] {
  switch (type) {
    case "task.created":
    case "task.updated":
    case "task.deleted":
      return [["tasks"], ["views"], ["projects"]];
    case "comment.created":
    case "comment.deleted":
      return [["comments"]];
    case "presence.updated":
      return [["workspaces"]];
  }
}

function parseEvent(raw: unknown): RealtimeEvent | undefined {
  const text = typeof raw === "string" ? raw : null;
  if (text === null) {
    return undefined;
  }
  try {
    const parsed = realtimeMessageSchema.safeParse(JSON.parse(text));
    if (!parsed.success || parsed.data.type === "ready") {
      return undefined;
    }
    return parsed.data;
  } catch {
    return undefined;
  }
}

export type RealtimeOptions = {
  readonly baseUrl: string;
  readonly getToken: () => string | null;
  readonly onEvent: (event: RealtimeEvent) => void;
  /** Rafraîchit la session quand le serveur refuse le jeton (4401). */
  readonly refreshToken?: () => Promise<string | null>;
};

export function startRealtime(options: RealtimeOptions): RealtimeHandle {
  let socket: WebSocket | null = null;
  let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  let stopped = false;
  // Une seule tentative de rafraîchissement par coupure : si le nouveau jeton
  // est encore refusé, on arrête au lieu de boucler indéfiniment.
  let authFailures = 0;

  const connect = (): void => {
    const token = options.getToken();
    if (token === null || stopped) {
      return;
    }

    const current = new WebSocket(realtimeSocketUrl(options.baseUrl, token));
    socket = current;

    current.onmessage = (message) => {
      // Tout message prouve que le canal est authentifié : la tentative
      // précédente est soldée.
      authFailures = 0;
      const event = parseEvent(message.data);
      if (event !== undefined) {
        options.onEvent(event);
      }
    };
    current.onclose = (event) => {
      if (stopped) {
        return;
      }
      if (event.code === UNAUTHORIZED_CLOSE_CODE) {
        authFailures += 1;
        const refresh = options.refreshToken;
        if (refresh === undefined || authFailures > 1) {
          return;
        }
        void refresh().then((token) => {
          if (!stopped && token !== null) {
            connect();
          }
        });
        return;
      }
      reconnectTimer = setTimeout(connect, RECONNECT_DELAY_MS);
    };
  };

  connect();

  return {
    stop: () => {
      stopped = true;
      if (reconnectTimer !== null) {
        clearTimeout(reconnectTimer);
        reconnectTimer = null;
      }
      socket?.close();
      socket = null;
    },
  };
}
