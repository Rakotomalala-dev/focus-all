import { REALTIME_EVENT_TYPES } from "@focus/contracts";
import { describe, expect, it } from "vitest";
import { invalidatedKeys, realtimeSocketUrl } from "./realtime";

describe("client temps réel (RF-80)", () => {
  it("dérive l'URL WebSocket de l'API http", () => {
    expect(realtimeSocketUrl("http://127.0.0.1:4000/api/v1", "abc123")).toBe(
      "ws://127.0.0.1:4000/api/v1/realtime?token=abc123",
    );
  });

  it("garde TLS sur une API https", () => {
    expect(realtimeSocketUrl("https://api.focus.app/api/v1", "abc123")).toBe(
      "wss://api.focus.app/api/v1/realtime?token=abc123",
    );
  });

  it("invalide au moins une clé pour chaque type d'événement", () => {
    for (const type of REALTIME_EVENT_TYPES) {
      expect(invalidatedKeys(type).length).toBeGreaterThan(0);
    }
  });

  it("invalide toute la famille des tâches, y compris le détail", () => {
    expect(invalidatedKeys("task.updated")).toContainEqual(["tasks"]);
    expect(invalidatedKeys("comment.created")).toContainEqual(["comments"]);
    expect(invalidatedKeys("presence.updated")).toContainEqual(["workspaces"]);
  });
});
