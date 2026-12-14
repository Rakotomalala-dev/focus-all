import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { startRealtime } from "./realtime";

// RF-80 : quand le serveur ferme avec 4401 (jeton expiré), le canal doit
// rafraîchir la session puis rouvrir un socket avec le nouveau jeton.
class FakeSocket {
  static readonly instances: FakeSocket[] = [];

  onmessage: ((message: { data: string }) => void) | null = null;
  onclose: ((event: { code: number }) => void) | null = null;
  readonly url: string;

  constructor(url: string) {
    this.url = url;
    FakeSocket.instances.push(this);
  }

  close(): void {
    // Le test déclenche `onclose` lui-même.
  }
}

function tokenOf(url: string): string | null {
  return new URL(url).searchParams.get("token");
}

describe("rafraîchissement du canal temps réel (RF-80)", () => {
  beforeEach(() => {
    FakeSocket.instances.length = 0;
    vi.stubGlobal("WebSocket", FakeSocket);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("rafraîchit puis rouvre le socket après un 4401", async () => {
    let currentToken = "jeton-expire";
    const refreshToken = vi.fn(async () => {
      currentToken = "jeton-neuf";
      return currentToken;
    });

    const handle = startRealtime({
      baseUrl: "http://127.0.0.1:4000/api/v1",
      getToken: () => currentToken,
      refreshToken,
      onEvent: () => undefined,
    });

    expect(FakeSocket.instances).toHaveLength(1);
    expect(tokenOf(FakeSocket.instances[0]?.url ?? "")).toBe("jeton-expire");

    FakeSocket.instances[0]?.onclose?.({ code: 4401 });
    await vi.waitFor(() => {
      expect(FakeSocket.instances).toHaveLength(2);
    });

    expect(refreshToken).toHaveBeenCalledTimes(1);
    expect(tokenOf(FakeSocket.instances[1]?.url ?? "")).toBe("jeton-neuf");
    handle.stop();
  });

  it("s'arrête quand le rafraîchissement échoue", async () => {
    const handle = startRealtime({
      baseUrl: "http://127.0.0.1:4000/api/v1",
      getToken: () => "jeton-expire",
      refreshToken: async () => null,
      onEvent: () => undefined,
    });

    FakeSocket.instances[0]?.onclose?.({ code: 4401 });
    await Promise.resolve();

    expect(FakeSocket.instances).toHaveLength(1);
    handle.stop();
  });

  it("ne boucle pas si le nouveau jeton est encore refusé", async () => {
    const refreshToken = vi.fn(async () => "jeton-toujours-refuse");
    const handle = startRealtime({
      baseUrl: "http://127.0.0.1:4000/api/v1",
      getToken: () => "jeton-toujours-refuse",
      refreshToken,
      onEvent: () => undefined,
    });

    FakeSocket.instances[0]?.onclose?.({ code: 4401 });
    await vi.waitFor(() => {
      expect(FakeSocket.instances).toHaveLength(2);
    });

    FakeSocket.instances[1]?.onclose?.({ code: 4401 });
    await Promise.resolve();

    expect(refreshToken).toHaveBeenCalledTimes(1);
    expect(FakeSocket.instances).toHaveLength(2);
    handle.stop();
  });
});
