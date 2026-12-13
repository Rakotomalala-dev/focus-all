import { fireEvent, render, screen } from "@testing-library/react-native";
import { beforeEach, describe, expect, it, vi } from "vitest";
import "../../../i18n";
import { WorkspaceMembers } from "./WorkspaceMembers";

type QueryState<T> =
  | { readonly status: "pending" }
  | { readonly status: "error"; readonly error: unknown; readonly refetch: () => void }
  | { readonly status: "success"; readonly data: T };

const mocks = vi.hoisted(() => {
  const state: {
    workspaces: QueryState<
      readonly {
        readonly id: string;
        readonly name: string;
        readonly role: string;
        readonly isCurrent: boolean;
      }[]
    >;
    members: QueryState<
      readonly {
        readonly userId: string;
        readonly email: string;
        readonly displayName: string;
        readonly role: string;
      }[]
    >;
    invitations: QueryState<readonly unknown[]>;
  } = {
    workspaces: { status: "pending" },
    members: { status: "pending" },
    invitations: { status: "success", data: [] },
  };
  return {
    state,
    refetch: vi.fn(),
    inviteMutate: vi.fn(),
    revokeMutate: vi.fn(),
    createCodeMutate: vi.fn(),
  };
});

vi.mock("../api/use-collaboration", () => ({
  useWorkspaces: () => mocks.state.workspaces,
  useMembers: () => mocks.state.members,
  useInvitations: () => mocks.state.invitations,
  useInviteMember: () => ({
    mutate: mocks.inviteMutate,
    isPending: false,
    isError: false,
    error: null,
  }),
  useRevokeInvitation: () => ({
    mutate: mocks.revokeMutate,
    isPending: false,
    isError: false,
    error: null,
  }),
  useCreateInviteCode: () => ({
    mutate: mocks.createCodeMutate,
    isPending: false,
    isError: false,
    error: null,
  }),
  useAcceptInvitation: () => ({ mutate: vi.fn(), isPending: false, isError: false, error: null }),
}));

const WORKSPACE = {
  id: "018f3b3c-1a2b-7c3d-8e4f-0a1b2c3d4e10",
  name: "Espace partagé",
  role: "OWNER",
  isCurrent: true,
};

describe("WorkspaceMembers", () => {
  beforeEach(() => {
    mocks.refetch.mockReset();
    mocks.inviteMutate.mockReset();
    mocks.revokeMutate.mockReset();
    mocks.createCodeMutate.mockReset();
    mocks.state.workspaces = { status: "pending" };
    mocks.state.members = { status: "pending" };
    mocks.state.invitations = { status: "success", data: [] };
  });

  it("affiche l'état de chargement", () => {
    render(<WorkspaceMembers />);

    expect(screen.getByText("Chargement des membres…")).toBeTruthy();
  });

  it("affiche l'erreur et permet de réessayer", () => {
    mocks.state.workspaces = { status: "error", error: null, refetch: mocks.refetch };
    render(<WorkspaceMembers />);

    fireEvent.press(screen.getByLabelText("Réessayer"));
    expect(mocks.refetch).toHaveBeenCalledTimes(1);
  });

  it("affiche l'état vide sans espace courant", () => {
    mocks.state.workspaces = { status: "success", data: [] };
    render(<WorkspaceMembers />);

    expect(screen.getByText("Aucun membre à afficher.")).toBeTruthy();
  });

  it("ne propose aucune bascule de compte", () => {
    mocks.state.workspaces = {
      status: "success",
      data: [WORKSPACE, { ...WORKSPACE, id: "ws-2", name: "Equipe Focus", isCurrent: false }],
    };
    mocks.state.members = { status: "success", data: [] };
    render(<WorkspaceMembers />);

    expect(screen.queryByText("Basculer")).toBeNull();
    expect(screen.queryByLabelText(/Basculer/)).toBeNull();
  });

  it("liste les membres avec leur rôle et envoie une invitation", () => {
    mocks.state.workspaces = { status: "success", data: [WORKSPACE] };
    mocks.state.members = {
      status: "success",
      data: [
        {
          userId: "018f3b3c-1a2b-7c3d-8e4f-444444444444",
          email: "lea@focus.local",
          displayName: "Léa",
          role: "MEMBER",
        },
      ],
    };
    render(<WorkspaceMembers />);

    expect(screen.getByText("Léa")).toBeTruthy();

    fireEvent.changeText(screen.getByLabelText("Adresse e-mail"), "karim@focus.local");
    fireEvent.press(screen.getByLabelText("Envoyer l'invitation"));

    expect(mocks.inviteMutate).toHaveBeenCalledWith(
      { email: "karim@focus.local", role: "MEMBER" },
      expect.anything(),
    );
  });

  it("génère un code de partage et l'affiche une fois", () => {
    mocks.state.workspaces = { status: "success", data: [WORKSPACE] };
    mocks.state.members = { status: "success", data: [] };
    mocks.createCodeMutate.mockImplementation(
      (_draft: unknown, options?: { onSuccess?: (result: { code: string }) => void }) => {
        options?.onSuccess?.({ code: "code-partage-0123456789" });
      },
    );
    render(<WorkspaceMembers />);

    fireEvent.press(screen.getByLabelText("Générer un code"));

    expect(mocks.createCodeMutate).toHaveBeenCalledWith({ role: "MEMBER" }, expect.anything());
    expect(screen.getByDisplayValue("code-partage-0123456789")).toBeTruthy();
    expect(screen.getByText("Copiez ce code maintenant : il ne sera plus affiché.")).toBeTruthy();
  });
});
