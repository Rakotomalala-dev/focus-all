import { describe, expect, it } from "vitest";
import { nextSelectionIndex } from "./selection";

describe("nextSelectionIndex (RF-36)", () => {
  it("part de la première tâche quand rien n'est sélectionné", () => {
    expect(nextSelectionIndex(3, -1, 1)).toBe(0);
    expect(nextSelectionIndex(3, -1, -1)).toBe(0);
  });

  it("avance et recule d'une tâche", () => {
    expect(nextSelectionIndex(3, 0, 1)).toBe(1);
    expect(nextSelectionIndex(3, 2, -1)).toBe(1);
  });

  it("reste borné aux extrémités de la liste", () => {
    expect(nextSelectionIndex(3, 2, 1)).toBe(2);
    expect(nextSelectionIndex(3, 0, -1)).toBe(0);
  });

  it("ne sélectionne rien dans une liste vide", () => {
    expect(nextSelectionIndex(0, -1, 1)).toBe(-1);
    expect(nextSelectionIndex(0, 0, -1)).toBe(-1);
  });
});
