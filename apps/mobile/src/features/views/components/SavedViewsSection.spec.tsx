import type { SavedView } from "@focus/contracts";
import { fireEvent, render, screen } from "@testing-library/react-native";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AppError } from "../../../data/http/app-error";
import "../../../i18n";
import { SavedViewsSection } from "./SavedViewsSection";

const mocks = vi.hoisted(() => ({
  useSavedViews: vi.fn(),
  create: vi.fn(),
  update: vi.fn(),
  remove: vi.fn(),
  refetch: vi.fn(),
}));

vi.mock("../api/use-saved-views", () => ({
  useSavedViews: () => mocks.useSavedViews(),
  useCreateSavedView: () => ({ mutate: mocks.create, isPending: false, error: null }),
  useUpdateSavedView: () => ({ mutate: mocks.update, isPending: false, error: null }),
  useDeleteSavedView: () => ({ mutate: mocks.remove, isPending: false, error: null }),
}));

const VIEW: SavedView = {
  id: "018f3b3c-1a2b-7c3d-8e4f-0a1b2c3d4e5f",
  name: "Urgent sans projet",
  filters: { priority: "URGENT", inbox: true },
  pinned: false,
  createdAt: "2026-12-08T10:00:00.000Z",
  updatedAt: "2026-12-08T10:00:00.000Z",
};

const FILTERS = { priority: "HIGH" as const };

function renderSection(onApply = vi.fn()) {
  render(<SavedViewsSection filters={FILTERS} onApply={onApply} />);
  return onApply;
}

describe("SavedViewsSection", () => {
  beforeEach(() => {
    mocks.useSavedViews.mockReset();
    mocks.create.mockReset();
    mocks.update.mockReset();
    mocks.remove.mockReset();
    mocks.refetch.mockReset();
  });

  it("affiche le chargement", () => {
    mocks.useSavedViews.mockReturnValue({ status: "pending" });

    renderSection();

    expect(screen.getByText("Chargement des vues…")).toBeTruthy();
  });

  it("affiche l'erreur et relance la requête", () => {
    mocks.useSavedViews.mockReturnValue({
      status: "error",
      error: new AppError({ code: "INTERNAL", status: 500 }),
      refetch: mocks.refetch,
    });

    renderSection();

    expect(screen.getByText("Impossible de charger les vues sauvegardées.")).toBeTruthy();
    fireEvent.press(screen.getByLabelText("Réessayer"));
    expect(mocks.refetch).toHaveBeenCalledTimes(1);
  });

  it("affiche l'état vide quand aucune vue n'existe", () => {
    mocks.useSavedViews.mockReturnValue({ status: "success", data: [] });

    renderSection();

    expect(screen.getByText("Aucune vue enregistrée pour l'instant.")).toBeTruthy();
  });

  it("applique les filtres d'une vue", () => {
    mocks.useSavedViews.mockReturnValue({ status: "success", data: [VIEW] });
    const onApply = renderSection();

    fireEvent.press(screen.getByLabelText("Appliquer la vue « Urgent sans projet »"));

    expect(onApply).toHaveBeenCalledWith(VIEW.filters);
  });

  it("épingle et supprime une vue", () => {
    mocks.useSavedViews.mockReturnValue({ status: "success", data: [VIEW] });
    renderSection();

    fireEvent.press(screen.getByLabelText("Épingler la vue « Urgent sans projet »"));
    expect(mocks.update).toHaveBeenCalledWith({ id: VIEW.id, patch: { pinned: true } });

    fireEvent.press(screen.getByLabelText("Supprimer la vue « Urgent sans projet »"));
    expect(mocks.remove).toHaveBeenCalledWith(VIEW.id);
  });

  it("enregistre la combinaison de filtres active", () => {
    mocks.useSavedViews.mockReturnValue({ status: "success", data: [] });
    renderSection();

    fireEvent.changeText(screen.getByLabelText("Nom de la vue"), "Haute priorité");
    fireEvent.press(screen.getByLabelText("Enregistrer la vue"));

    expect(mocks.create).toHaveBeenCalledWith(
      { name: "Haute priorité", filters: FILTERS },
      expect.objectContaining({ onSuccess: expect.any(Function) }),
    );
  });
});
