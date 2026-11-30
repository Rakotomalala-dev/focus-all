import { describe, expect, it } from "vitest";
import { applyMarkdownAction } from "./markdown-format";

describe("applyMarkdownAction (RF-21)", () => {
  it("entoure la sélection en gras et la garde sélectionnée", () => {
    const result = applyMarkdownAction("Une idée", { start: 4, end: 8 }, "bold");

    expect(result.text).toBe("Une **idée**");
    expect(result.selection).toEqual({ start: 6, end: 10 });
  });

  it("insère des marqueurs vides quand rien n'est sélectionné", () => {
    const result = applyMarkdownAction("", { start: 0, end: 0 }, "italic");

    expect(result.text).toBe("**");
    expect(result.selection).toEqual({ start: 1, end: 1 });
  });

  it("crée un lien Markdown autour de la sélection", () => {
    const result = applyMarkdownAction("Documentation", { start: 0, end: 13 }, "link");

    expect(result.text).toBe("[Documentation]()");
    expect(result.selection).toEqual({ start: 16, end: 16 });
  });

  it("préfixe toutes les lignes sélectionnées en puces", () => {
    const result = applyMarkdownAction("un\ndeux", { start: 0, end: 7 }, "bullet");

    expect(result.text).toBe("- un\n- deux");
    expect(result.selection.start).toBe(2);
  });

  it("bascule une case à cocher déjà présente", () => {
    const added = applyMarkdownAction("tâche", { start: 0, end: 0 }, "checkbox");
    expect(added.text).toBe("- [ ] tâche");

    const removed = applyMarkdownAction(added.text, { start: 0, end: 0 }, "checkbox");
    expect(removed.text).toBe("tâche");
  });

  it("borne une sélection hors du texte", () => {
    const result = applyMarkdownAction("abc", { start: -5, end: 99 }, "bold");

    expect(result.text).toBe("**abc**");
    expect(result.selection).toEqual({ start: 2, end: 5 });
  });
});
