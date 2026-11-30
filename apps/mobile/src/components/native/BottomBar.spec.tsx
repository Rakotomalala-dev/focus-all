import { fireEvent, render, screen } from "@testing-library/react-native";
import { beforeEach, describe, expect, it, vi } from "vitest";
import "../../i18n";
import { BottomBar } from "./BottomBar";

const mocks = vi.hoisted(() => ({ navigate: vi.fn(), pathname: "/" }));

vi.mock("expo-router", () => ({
  useRouter: () => ({ navigate: mocks.navigate }),
  usePathname: () => mocks.pathname,
}));

describe("BottomBar", () => {
  beforeEach(() => {
    mocks.navigate.mockReset();
    mocks.pathname = "/";
  });

  it("affiche les cinq destinations principales", () => {
    render(<BottomBar />);

    expect(screen.getByText("Aujourd'hui")).toBeTruthy();
    expect(screen.getByText("Mes tâches")).toBeTruthy();
    expect(screen.getByText("Projets")).toBeTruthy();
    expect(screen.getByText("Tags")).toBeTruthy();
    expect(screen.getByText("Réglages")).toBeTruthy();
  });

  it("marque l'onglet courant et laisse les autres inactifs", () => {
    mocks.pathname = "/projects";
    render(<BottomBar />);

    expect(screen.getByLabelText("Projets").props.accessibilityState).toMatchObject({
      selected: true,
    });
    expect(screen.getByLabelText("Mes tâches").props.accessibilityState).toMatchObject({
      selected: false,
    });
  });

  it("garde l'onglet parent actif sur une fiche détaillée", () => {
    mocks.pathname = "/projects/018f3b3c-1a2b-7c3d-8e4f-0a1b2c3d4e5f";
    render(<BottomBar />);

    expect(screen.getByLabelText("Projets").props.accessibilityState).toMatchObject({
      selected: true,
    });
  });

  it("garde l'onglet « Mes tâches » actif sur une fiche tâche", () => {
    mocks.pathname = "/tasks/018f3b3c-1a2b-7c3d-8e4f-0a1b2c3d4e5f";
    render(<BottomBar />);

    expect(screen.getByLabelText("Mes tâches").props.accessibilityState).toMatchObject({
      selected: true,
    });
    expect(screen.getByLabelText("Aujourd'hui").props.accessibilityState).toMatchObject({
      selected: false,
    });
  });

  it("n'active « Mes tâches » que sur la liste", () => {
    mocks.pathname = "/tags";
    render(<BottomBar />);

    expect(screen.getByLabelText("Mes tâches").props.accessibilityState).toMatchObject({
      selected: false,
    });
    expect(screen.getByLabelText("Tags").props.accessibilityState).toMatchObject({
      selected: true,
    });
  });

  it("navigue vers l'onglet choisi", () => {
    render(<BottomBar />);

    fireEvent.press(screen.getByLabelText("Projets"));

    expect(mocks.navigate).toHaveBeenCalledWith("/projects");
  });
});
