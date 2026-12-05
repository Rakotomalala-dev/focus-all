import { describe, expect, it } from "vitest";
import { focusNotificationBodyKey } from "./focus-notification-content";

describe("focusNotificationBodyKey", () => {
  it("annonce la pause après une phase de concentration", () => {
    expect(focusNotificationBodyKey("FOCUS")).toBe("focus.notificationFocusBody");
  });

  it("annonce la reprise après une pause courte", () => {
    expect(focusNotificationBodyKey("SHORT_BREAK")).toBe("focus.notificationBreakBody");
  });

  it("annonce la reprise après une pause longue", () => {
    expect(focusNotificationBodyKey("LONG_BREAK")).toBe("focus.notificationBreakBody");
  });
});
