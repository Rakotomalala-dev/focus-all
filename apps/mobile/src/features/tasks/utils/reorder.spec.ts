import { describe, expect, it } from "vitest";
import { moveItem } from "./reorder";

describe("moveItem (RF-12)", () => {
  const items = ["a", "b", "c", "d"] as const;

  it("déplace un élément vers le bas", () => {
    expect(moveItem(items, 0, 2)).toEqual(["b", "c", "a", "d"]);
  });

  it("déplace un élément vers le haut", () => {
    expect(moveItem(items, 3, 1)).toEqual(["a", "d", "b", "c"]);
  });

  it("ne change rien pour un déplacement identique ou hors bornes", () => {
    expect(moveItem(items, 1, 1)).toBe(items);
    expect(moveItem(items, -1, 2)).toBe(items);
    expect(moveItem(items, 2, 9)).toBe(items);
  });
});
