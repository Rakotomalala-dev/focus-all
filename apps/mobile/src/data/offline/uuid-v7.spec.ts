import { describe, expect, it } from "vitest";
import { uuidV7 } from "./uuid-v7";

const UUID_V7 =
  /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

describe("uuidV7", () => {
  it("produit un UUID version 7 et variante RFC 9562", () => {
    expect(uuidV7()).toMatch(UUID_V7);
  });

  it("reste unique sur un grand lot", () => {
    const values = new Set(Array.from({ length: 1_000 }, () => uuidV7()));
    expect(values.size).toBe(1_000);
  });

  it("encode l'horodatage pour un tri chronologique", () => {
    const earlier = uuidV7(1_700_000_000_000);
    const later = uuidV7(1_700_000_001_000);

    expect(earlier < later).toBe(true);
    expect(earlier.slice(0, 8)).toBe("018bcfe5");
  });
});
