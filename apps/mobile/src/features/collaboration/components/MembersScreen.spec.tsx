import { fireEvent, render, screen } from "@testing-library/react-native";
import { beforeEach, describe, expect, it, vi } from "vitest";
import "../../../i18n";
import { MembersScreen } from "./MembersScreen";

type QueryState<T> =
  | { readonly status: "pending" }
  | { readonly status: "error"; readonly error: unknown; readonly refetch: () => void }
  | { readonly status: "success"; readonly data: T };

const mocks = vi.hoisted(() => {
  const state: {
    workspaces: QueryState<
      readonly { readonly id: string; readonly name: string; readonly role: string; readonly isCurrent: boolean }[]
    >;
    members: QueryState<readonly { readonly userId: string; readonly email: string; readonly displayName: string; readonly role: string }[]>;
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
    acceptMutate: vi.fn(),
    revokeMutate: vi.fn(),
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
  // RF-80 : la bascule d'espace n'est pas exercée ici.
  useSwitchWorkspace: () => ({ mutate: vi.fn(), isPending: false, isError: false, error: null }),
  useAcceptInvitation: () => ({
    mutate: mocks.acceptMutate,
    isPending: false,
    isError: false,
    error: null,
  }),
}));

const WORKSPACE = {
  id: "018f3b3c-1a2b-7c3d-8e4f-0a1b2c3d4e10",
  name: "Espace partagé",
  role: "OWNER",
  isCurrent: true,
};

describe("MembersScreen", () => {
  beforeEach(() => {
    mocks.refetch.mockReset();
    mocks.inviteMutate.mockReset();
    mocks.acceptMutate.mockReset();
    mocks.revokeMutate.mockReset();
    mocks.state.workspaces = { status: "pending" };
    mocks.state.members = { status: "pending" };
    mocks.state.invitations = { status: "success", data: [] };
  });

  it("affiche l'état de chargement", () => {
    render(<MembersScreen />);

    expect(screen.getByText("Chargement des membres…")).toBeTruthy();
  });

  it("affiche l'erreur et permet de réessayer", () => {
    mocks.state.workspaces = { status: "error", error: null, refetch: mocks.refetch };
    render(<MembersScreen />);

    expect(screen.getByText("Les membres n'ont pas pu être chargés.")).toBeTruthy();
    fireEvent.press(screen.getByLabelText("Réessayer"));
    expect(mocks.refetch).toHaveBeenCalledTimes(1);
  });

  it("affiche l'état vide sans espace courant", () => {
    mocks.state.workspaces = { status: "success", data: [] };
    render(<MembersScreen />);

    expect(screen.getByText("Aucun membre à afficher.")).toBeTruthy();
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
    render(<MembersScreen />);

    expect(screen.getByText("Léa")).toBeTruthy();
    // « Membre » apparaît pour le rôle du membre listé et pour le choix d'invitation.
    expect(screen.getAllByText("Membre").length).toBeGreaterThan(0);

    fireEvent.changeText(screen.getByLabelText("Adresse e-mail"), "karim@focus.local");
    fireEvent.press(screen.getByLabelText("Envoyer l'invitation"));

    expect(mocks.inviteMutate).toHaveBeenCalledWith(
      { email: "karim@focus.local", role: "MEMBER" },
      expect.anything(),
    );
  });

  it("accepte un code d'invitation saisi", () => {
    mocks.state.workspaces = { status: "success", data: [WORKSPACE] };
    mocks.state.members = { status: "success", data: [] };
    render(<MembersScreen />);

    fireEvent.changeText(screen.getByLabelText("Code d'invitation"), "code-de-test-0123456789");
    fireEvent.press(screen.getByLabelText("Rejoindre"));

    expect(mocks.acceptMutate).toHaveBeenCalledWith(
      "code-de-test-0123456789",
      expect.anything(),
    );
  });
});
