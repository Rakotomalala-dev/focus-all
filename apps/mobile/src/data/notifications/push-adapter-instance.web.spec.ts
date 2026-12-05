import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  prepare: vi.fn(async () => undefined),
  getPermission: vi.fn(async () => "granted" as const),
  requestPermission: vi.fn(async () => "granted" as const),
}));

vi.mock("./local-notification", () => ({
  prepareNotificationChannel: mocks.prepare,
  getNotificationPermission: mocks.getPermission,
  requestNotificationPermission: mocks.requestPermission,
}));

import { platformPushAdapter } from "./push-adapter-instance.web";

describe("platformPushAdapter (Web)", () => {
  beforeEach(() => {
    mocks.prepare.mockClear();
  });

  it("prépare le service worker lors de l'activation", async () => {
    await platformPushAdapter.prepare?.();

    expect(mocks.prepare).toHaveBeenCalledTimes(1);
  });
});
