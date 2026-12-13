import { fireEvent, render, screen } from "@testing-library/react-native";
import { beforeEach, describe, expect, it, vi } from "vitest";
import "../../../i18n";
import { JoinScreen } from "./JoinScreen";

const mocks = vi.hoisted(() => ({
  acceptMutate: vi.fn(),
  replace: vi.fn(),
  session: { status: "signedIn" as "signedIn" | "signedOut" | "loading" },
  workspaces: {
    status: "success" as "pending" | "error" | "success",
    data: [{ id: "ws-1", name: "Espace partagé", role: "MEMBER", isCurrent: false }],
  },
}));

vi.mock("expo-router", () => ({
  useRouter: () => ({ replace: mocks.replace }),
}));

vi.mock("../../auth", () => ({
  useSession: () => mocks.session,
}));

vi.mock("../api/use-collaboration", () => ({
  useAcceptInvitation: () => ({
    mutate: mocks.acceptMutate,
    isPending: false,
    isError: false,
    error: null,
  }),

}));

describe("JoinScreen", () => {
  beforeEach(() => {
    mocks.acceptMutate.mockReset();
    mocks.replace.mockReset();
    mocks.session.status = "signedIn";
  });

  it("invite à se connecter quand la session est fermée", () => {
    mocks.session.status = "signedOut";
    render(<JoinScreen />);

    expect(screen.getByText(/Connectez-vous pour rejoindre un espace/)).toBeTruthy();
    fireEvent.press(screen.getByLabelText("Se connecter"));
    expect(mocks.replace).toHaveBeenCalledWith("/login");
  });

  it("garde le code du lien pendant la connexion", () => {
    mocks.session.status = "signedOut";
    render(<JoinScreen initialCode="code-invitation-0123456789" />);

    fireEvent.press(screen.getByLabelText("Se connecter"));
    expect(mocks.replace).toHaveBeenCalledWith({
      pathname: "/login",
      params: { next: "code-invitation-0123456789" },
    });
  });

  it("préremplit le code du lien et accepte l'invitation", () => {
    mocks.acceptMutate.mockImplementation(
      (_token: string, options?: { onSuccess?: () => void }) => {
        options?.onSuccess?.();
      },
    );
    render(<JoinScreen initialCode="code-invitation-0123456789" />);

    expect(screen.getByDisplayValue("code-invitation-0123456789")).toBeTruthy();
    fireEvent.press(screen.getByLabelText("Rejoindre"));

    expect(mocks.acceptMutate).toHaveBeenCalledWith(
      "code-invitation-0123456789",
      expect.anything(),
    );
    expect(screen.getByText(/Aucune bascule de compte/)).toBeTruthy();
    expect(screen.queryByLabelText(/Basculer/)).toBeNull();
  });

  it("ouvre mes tâches", () => {
    render(<JoinScreen />);

    fireEvent.press(screen.getByLabelText("Voir mes tâches"));
    expect(mocks.replace).toHaveBeenCalledWith("/");
  });
});
