import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AppError } from "../../../data/http/app-error";
import "../../../i18n";
import { AuthScreen } from "./AuthScreen";

vi.mock("../../../data/device/timezone", () => ({
  detectTimezone: () => "Europe/Paris",
}));

// Hors routeur, aucun paramètre OAuth n'est présent (RF-05).
vi.mock("expo-router", () => ({
  useLocalSearchParams: () => ({}),
}));

const mocks = vi.hoisted(() => ({
  loginMutateAsync: vi.fn(),
  registerMutateAsync: vi.fn(),
  resetMutateAsync: vi.fn(),
  loginResult: {
    isPending: false,
    isError: false,
    error: null as unknown,
  },
  registerResult: {
    isPending: false,
    isError: false,
    error: null as unknown,
  },
  resetResult: {
    isPending: false,
    isError: false,
    isSuccess: false,
    error: null as unknown,
  },
  googleStart: vi.fn(),
}));

// Les mutations sont mockées : l'écran doit être vérifiable sans réseau, sans
// store de session ni SecureStore.
vi.mock("../api/use-auth", () => ({
  useLogin: () => ({ ...mocks.loginResult, mutateAsync: mocks.loginMutateAsync }),
  useRegister: () => ({ ...mocks.registerResult, mutateAsync: mocks.registerMutateAsync }),
  useRequestPasswordReset: () => ({
    ...mocks.resetResult,
    mutateAsync: mocks.resetMutateAsync,
  }),
  // RF-70 : sans défi, l'écran reste à l'étape identifiants.
  useMfaChallenge: () => null,
  useSetMfaChallenge: () => () => undefined,
  useVerifyMfa: () => ({
    ...mocks.resetResult,
    mutateAsync: mocks.resetMutateAsync,
  }),
  // RF-05 : le consentement Google quitte l'écran ; ici seul le déclencheur est
  // observé, le retour est couvert par la spec HTTP de l'API.
  useStartGoogleSignIn: () => ({ isPending: false, mutate: mocks.googleStart }),
  useCompleteGoogleSignIn: () => ({ isPending: false, mutateAsync: vi.fn() }),
}));

describe("AuthScreen", () => {
  it("propose la connexion Google (RF-05)", () => {
    render(<AuthScreen />);

    fireEvent.press(screen.getByLabelText("Continuer avec Google"));

    expect(mocks.googleStart).toHaveBeenCalledTimes(1);
  });

  beforeEach(() => {
    mocks.googleStart.mockReset();
    mocks.loginMutateAsync.mockReset();
    mocks.registerMutateAsync.mockReset();
    mocks.resetMutateAsync.mockReset();
    mocks.loginResult.isError = false;
    mocks.loginResult.error = null;
    mocks.registerResult.isError = false;
    mocks.registerResult.error = null;
    mocks.resetResult.isError = false;
    mocks.resetResult.isSuccess = false;
    mocks.resetResult.error = null;
  });

  it("envoie une demande de réinitialisation sans révéler le compte", async () => {
    mocks.resetMutateAsync.mockResolvedValue(undefined);

    render(<AuthScreen />);

    fireEvent.press(screen.getByLabelText("Mot de passe oublié ?"));
    expect(screen.getByText("Mot de passe oublié ?")).toBeTruthy();

    fireEvent.changeText(screen.getByLabelText("Adresse e-mail"), "ada@focus.local");
    fireEvent.press(screen.getByLabelText("Envoyer le lien"));

    await waitFor(() => {
      expect(mocks.resetMutateAsync).toHaveBeenCalledWith("ada@focus.local");
    });
  });

  it("ouvre en mode connexion sans champ de nom", () => {
    render(<AuthScreen />);

    expect(screen.getByText("Ravi de vous revoir")).toBeTruthy();
    expect(screen.getByLabelText("Adresse e-mail")).toBeTruthy();
    expect(screen.getByLabelText("Mot de passe")).toBeTruthy();
    expect(screen.queryByLabelText("Nom affiché")).toBeNull();
  });

  it("refuse un formulaire vide sans appeler le serveur", async () => {
    render(<AuthScreen />);

    fireEvent.press(screen.getByLabelText("Se connecter"));

    await waitFor(() => {
      expect(
        screen.getByText("Vérifiez l'e-mail et le mot de passe (10 caractères minimum)."),
      ).toBeTruthy();
    });
    expect(mocks.loginMutateAsync).not.toHaveBeenCalled();
  });

  it("envoie les identifiants saisis", async () => {
    render(<AuthScreen />);

    fireEvent.changeText(screen.getByLabelText("Adresse e-mail"), "demo@focus.local");
    fireEvent.changeText(screen.getByLabelText("Mot de passe"), "focus-dev-password");
    fireEvent.press(screen.getByLabelText("Se connecter"));

    await waitFor(() => {
      expect(mocks.loginMutateAsync).toHaveBeenCalledWith({
        email: "demo@focus.local",
        password: "focus-dev-password",
      });
    });
  });

  it("traduit un refus d'identifiants", () => {
    mocks.loginResult.isError = true;
    mocks.loginResult.error = new AppError({ code: "UNAUTHENTICATED", status: 401 });

    render(<AuthScreen />);

    expect(screen.getByText("E-mail ou mot de passe incorrect.")).toBeTruthy();
  });

  it("bascule en inscription et transmet le nom affiché", async () => {
    render(<AuthScreen />);

    fireEvent.press(screen.getByLabelText("Créer un compte"));

    expect(screen.getByText("Créer votre compte")).toBeTruthy();
    expect(screen.getByLabelText("Nom affiché")).toBeTruthy();

    fireEvent.changeText(screen.getByLabelText("Nom affiché"), "Ada");
    fireEvent.changeText(screen.getByLabelText("Adresse e-mail"), "ada@focus.local");
    fireEvent.changeText(screen.getByLabelText("Mot de passe"), "motdepasse-solide");
    fireEvent.press(screen.getByLabelText("Créer mon compte"));

    await waitFor(() => {
      expect(mocks.registerMutateAsync).toHaveBeenCalledWith({
        email: "ada@focus.local",
        password: "motdepasse-solide",
        displayName: "Ada",
        timezone: "Europe/Paris",
      });
    });
  });
});
