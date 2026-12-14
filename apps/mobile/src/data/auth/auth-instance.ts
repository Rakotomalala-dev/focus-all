import Constants from "expo-constants";
import { Platform } from "react-native";
import { createHttpClient } from "../http/client";
import { useConnectionStore } from "../offline/connection-store";
import { createAuthApi } from "./auth-api";
import { useSessionStore } from "./session-store";

const API_PORT = 4000;
const API_PREFIX = "/api/v1";

// Sur un téléphone, `localhost` désigne le téléphone : une API lancée sur la
// machine de développement y est donc injoignable. En développement, Metro
// expose son hôte (`hostUri` = « 192.168.x.x:8081 ») ; on réutilise cet hôte avec
// le port de l'API pour que le test sur appareil physique fonctionne sans
// configuration. `EXPO_PUBLIC_API_URL` reste prioritaire pour cibler une API
// distante (build de production, tunnel, émulateur Android via 10.0.2.2).
function resolveApiBaseUrl(): string {
  const configured = process.env.EXPO_PUBLIC_API_URL;
  if (configured !== undefined && configured.length > 0) {
    return configured;
  }

  const hostUri = Constants.expoConfig?.hostUri;
  const host = hostUri?.split(":")[0];
  if (host !== undefined && host.length > 0) {
    return `http://${host}:${API_PORT}${API_PREFIX}`;
  }

  return `http://localhost:${API_PORT}${API_PREFIX}`;
}

// Exporté pour le canal temps réel, qui dérive `ws://` de la même origine.
export const API_BASE_URL = resolveApiBaseUrl();

// Les liens signés renvoyés par l'API sont relatifs (`/api/v1/...`) : le client
// les résout avec l'origine de sa propre configuration.
export function resolveApiUrl(path: string): string {
  return new URL(path, API_BASE_URL).toString();
}

export const publicHttp = createHttpClient({
  baseUrl: API_BASE_URL,
  platform: Platform.OS,
});

// Un seul rafraîchissement à la fois : cinq requêtes qui reçoivent 401 en même
// temps doivent produire un refresh, pas cinq rotations (dont quatre
// révoqueraient la famille côté serveur).
let refreshInFlight: Promise<string | null> | null = null;

// Exporté pour le canal temps réel : un socket refusé avec 4401 rafraîchit la
// session puis rouvre le socket.
export async function refreshAccessToken(): Promise<string | null> {
  const { tokens, clear } = useSessionStore.getState();
  if (tokens === null) {
    return null;
  }

  refreshInFlight ??= authApi
    .refresh(tokens.refreshToken)
    .then((next) => {
      useSessionStore.getState().setTokens(next);
      return next.accessToken;
    })
    .catch(() => {
      // Refresh refusé (expiré, révoqué, rejeu) : la session locale est morte,
      // l'écran de connexion reprend la main.
      clear();
      return null;
    })
    .finally(() => {
      refreshInFlight = null;
    });

  return refreshInFlight;
}

export const authenticatedHttp = createHttpClient({
  baseUrl: API_BASE_URL,
  platform: Platform.OS,
  auth: {
    getAccessToken: () => useSessionStore.getState().tokens?.accessToken ?? null,
    refreshAccessToken,
  },
  // Toute requête authentifiée renseigne la connectivité : une réponse reçue
  // (même 4xx/5xx) prouve que le réseau est là, un échec sans réponse non.
  onNetworkStatusChange: (isOnline) => {
    useConnectionStore.getState().setOnline(isOnline);
  },
});

// RF-05 : le flux Google démarre côté API, qui porte le `client_id` et le
// `state` signé. Le client ne reçoit que l'URL de consentement.
export function googleConsentUrl(): string {
  return `${API_BASE_URL}/auth/oauth/google`;
}

export const authApi = createAuthApi(publicHttp, authenticatedHttp);
