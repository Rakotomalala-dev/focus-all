import type { Task } from "@focus/contracts";
import { fireEvent, render, screen } from "@testing-library/react-native";
import { beforeEach, describe, expect, it, vi } from "vitest";
import "../../../i18n";
import { ConflictSection } from "./ConflictSection";

type ConflictState =
  | { readonly status: "pending" }
  | { readonly status: "error"; readonly error: unknown; readonly refetch: () => void }
  | { readonly status: "success"; readonly data: readonly Conflict[] };

type Conflict = {
  readonly id: string;
  readonly taskId: string;
  readonly operation: "CREATE" | "UPDATE" | "DELETE";
  readonly localTask: Task | null;
  readonly serverTask: Task;
  readonly createdAt: string;
};

const SERVER_TASK: Task = {
  id: "018f3b3c-1a2b-7c3d-8e4f-0a1b2c3d4e01",
  title: "Tâche serveur",
  description: "Description serveur",
  status: "TODO",
  completedAt: null,
  pinned: false,
  sectionId: null,
  sortOrder: "1",
  version: 4,
  createdAt: "2026-11-25T09:00:00.000Z",
  updatedAt: "2026-11-25T09:00:00.000Z",
  priority: "NONE",
  tagIds: [],
  reminders: [],
  reminderOffsets: [],
  recurrenceMode: "FIXED",
};

const CONFLICT: Conflict = {
  id: "018f3b3c-1a2b-7c3d-8e4f-0a1b2c3d4e02",
  taskId: SERVER_TASK.id,
  operation: "UPDATE",
  localTask: { ...SERVER_TASK, title: "Tâche locale", description: "Locale", version: 2 },
  serverTask: SERVER_TASK,
  createdAt: "2026-11-30T10:00:00.000Z",
};

const mocks = vi.hoisted(() => ({
  state: { conflict: { status: "pending" } as ConflictState, pending: false },
  resolve: vi.fn(),
  refetch: vi.fn(),
}));

vi.mock("../api/use-offline", () => ({
  useOfflineConflicts: () => mocks.state.conflict,
  useResolveConflict: () => ({
    isPending: mocks.state.pending,
    isError: false,
    variables: undefined,
    mutate: mocks.resolve,
  }),
}));

describe("ConflictSection", () => {
  beforeEach(() => {
    mocks.state.conflict = { status: "pending" };
    mocks.state.pending = false;
    mocks.resolve.mockReset();
    mocks.refetch.mockReset();
  });

  it("ne rend rien tant qu'aucun conflit n'est chargé", () => {
    const { toJSON } = render(<ConflictSection />);
    expect(toJSON()).toBeNull();
  });

  it("affiche les deux versions et propose la fusion", () => {
    mocks.state.conflict = { status: "success", data: [CONFLICT] };
    render(<ConflictSection />);

    expect(screen.getByText("Conflits de synchronisation")).toBeTruthy();
    expect(screen.getByText("Version serveur")).toBeTruthy();
    expect(screen.getByText("Votre version")).toBeTruthy();
    expect(screen.getByLabelText(/Fusionner ma description/)).toBeTruthy();
  });

  it("transmet le choix serveur", () => {
    mocks.state.conflict = { status: "success", data: [CONFLICT] };
    render(<ConflictSection />);

    fireEvent.press(screen.getByLabelText(/Garder la version serveur/));

    expect(mocks.resolve).toHaveBeenCalledWith({
      id: CONFLICT.id,
      resolution: "server",
    });
  });

  it("n'offre pas la fusion pour une suppression locale", () => {
    mocks.state.conflict = {
      status: "success",
      data: [{ ...CONFLICT, operation: "DELETE", localTask: null }],
    };
    render(<ConflictSection />);

    expect(screen.getByText("Vous aviez supprimé cette tâche.")).toBeTruthy();
    expect(screen.queryByLabelText(/Fusionner ma description/)).toBeNull();
  });
});
