import { fireEvent, render, screen } from "@testing-library/react-native";
import { beforeEach, describe, expect, it, vi } from "vitest";
import "../../../i18n";
import { TaskComments } from "./TaskComments";

type QueryState<T> =
  | { readonly status: "pending" }
  | { readonly status: "error"; readonly error: unknown; readonly refetch: () => void }
  | { readonly status: "success"; readonly data: T };

const mocks = vi.hoisted(() => {
  const state: {
    comments: QueryState<
      readonly {
        readonly id: string;
        readonly taskId: string;
        readonly authorId: string;
        readonly authorDisplayName: string;
        readonly body: string;
        readonly createdAt: string;
        readonly updatedAt: string;
      }[]
    >;
  } = { comments: { status: "pending" } };
  return {
    state,
    refetch: vi.fn(),
    addMutate: vi.fn(),
    removeMutate: vi.fn(),
    ownUserId: "018f3b3c-1a2b-7c3d-8e4f-444444444444",
  };
});

vi.mock("../api/use-collaboration", () => ({
  useTaskComments: () => mocks.state.comments,
  useAddComment: () => ({
    mutate: mocks.addMutate,
    isPending: false,
    isError: false,
    error: null,
  }),
  useRemoveComment: () => ({
    mutate: mocks.removeMutate,
    isPending: false,
    isError: false,
    error: null,
  }),
}));

vi.mock("../../../data/auth/session-store", () => {
  const useSessionStore = (selector: (state: { readonly user: { readonly id: string } }) =>
    unknown): unknown => selector({ user: { id: mocks.ownUserId } });
  return { useSessionStore };
});

const COMMENT = {
  id: "018f3b3c-1a2b-7c3d-8e4f-0a1b2c3d4e77",
  taskId: "018f3b3c-1a2b-7c3d-8e4f-0a1b2c3d4e5f",
  authorId: "018f3b3c-1a2b-7c3d-8e4f-444444444444",
  authorDisplayName: "Léa",
  body: "Je m'en occupe.",
  createdAt: "2026-12-11T10:00:00.000Z",
  updatedAt: "2026-12-11T10:00:00.000Z",
};

const OTHER_COMMENT = {
  ...COMMENT,
  id: "018f3b3c-1a2b-7c3d-8e4f-0a1b2c3d4e78",
  authorId: "018f3b3c-1a2b-7c3d-8e4f-555555555555",
  authorDisplayName: "Karim",
  body: "Bien reçu.",
};

describe("TaskComments", () => {
  beforeEach(() => {
    mocks.refetch.mockReset();
    mocks.addMutate.mockReset();
    mocks.removeMutate.mockReset();
    mocks.state.comments = { status: "pending" };
  });

  it("affiche l'état de chargement", () => {
    render(<TaskComments taskId={COMMENT.taskId} />);

    expect(screen.getByText("Chargement des commentaires…")).toBeTruthy();
  });

  it("affiche l'erreur et permet de réessayer", () => {
    mocks.state.comments = { status: "error", error: null, refetch: mocks.refetch };
    render(<TaskComments taskId={COMMENT.taskId} />);

    expect(screen.getAllByText("Réessayer").length).toBeGreaterThan(0);
    fireEvent.press(screen.getByLabelText("Réessayer"));
    expect(mocks.refetch).toHaveBeenCalledTimes(1);
  });

  it("affiche l'état vide", () => {
    mocks.state.comments = { status: "success", data: [] };
    render(<TaskComments taskId={COMMENT.taskId} />);

    expect(screen.getByText("Aucun commentaire pour le moment.")).toBeTruthy();
  });

  it("affiche les commentaires et ne propose la suppression que sur les siens", () => {
    mocks.state.comments = { status: "success", data: [COMMENT, OTHER_COMMENT] };
    render(<TaskComments taskId={COMMENT.taskId} />);

    expect(screen.getByText("Je m'en occupe.")).toBeTruthy();
    expect(screen.getByText("Bien reçu.")).toBeTruthy();
    expect(screen.getAllByLabelText("Supprimer")).toHaveLength(1);
  });

  it("publie un commentaire non vide", () => {
    mocks.state.comments = { status: "success", data: [] };
    render(<TaskComments taskId={COMMENT.taskId} />);

    fireEvent.changeText(screen.getByLabelText("Écrire un commentaire"), "  Nouvelle note  ");
    fireEvent.press(screen.getByLabelText("Publier"));

    expect(mocks.addMutate).toHaveBeenCalledWith("Nouvelle note", expect.anything());
  });

  it("n'envoie rien pour un commentaire vide", () => {
    mocks.state.comments = { status: "success", data: [] };
    render(<TaskComments taskId={COMMENT.taskId} />);

    fireEvent.changeText(screen.getByLabelText("Écrire un commentaire"), "   ");
    fireEvent.press(screen.getByLabelText("Publier"));

    expect(mocks.addMutate).not.toHaveBeenCalled();
  });

  it("supprime un commentaire dont on est l'auteur", () => {
    mocks.state.comments = { status: "success", data: [COMMENT] };
    render(<TaskComments taskId={COMMENT.taskId} />);

    fireEvent.press(screen.getByLabelText("Supprimer"));

    expect(mocks.removeMutate).toHaveBeenCalledWith(COMMENT.id);
  });
});
