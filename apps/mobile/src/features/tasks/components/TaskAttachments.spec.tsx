import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { describe, expect, it, vi } from "vitest";
import "../../../i18n";
import { TaskAttachments } from "./TaskAttachments";

const mocks = vi.hoisted(() => ({
  list: vi.fn(),
  uploadMutate: vi.fn(),
  removeMutate: vi.fn(),
  getDocumentAsync: vi.fn(),
  readAsStringAsync: vi.fn(),
}));

vi.mock("expo-document-picker", () => ({
  getDocumentAsync: mocks.getDocumentAsync,
}));

vi.mock("expo-file-system", () => ({
  readAsStringAsync: mocks.readAsStringAsync,
  EncodingType: { Base64: "base64" },
}));

vi.mock("../api/use-attachments", () => ({
  useTaskAttachments: () => mocks.list(),
  useAttachmentMutations: () => ({
    upload: { mutate: mocks.uploadMutate, isPending: false, isError: false, error: null },
    remove: { mutate: mocks.removeMutate, isPending: false, isError: false, error: null },
  }),
}));

const ATTACHMENT = {
  id: "018f3b3c-1a2b-7c3d-8e4f-0a1b2c3d4e91",
  taskId: "018f3b3c-1a2b-7c3d-8e4f-0a1b2c3d4e92",
  fileName: "notes.txt",
  mimeType: "text/plain",
  sizeBytes: 2048,
  createdAt: "2026-12-09T08:00:00.000Z",
};

describe("TaskAttachments", () => {
  it("liste les pièces jointes et permet de supprimer", () => {
    mocks.list.mockReturnValue({ status: "success", data: [ATTACHMENT] });

    render(<TaskAttachments taskId="018f3b3c-1a2b-7c3d-8e4f-0a1b2c3d4e92" />);

    expect(screen.getByText("notes.txt")).toBeTruthy();
    fireEvent.press(screen.getByLabelText(/Supprimer/));
    expect(mocks.removeMutate).toHaveBeenCalledWith(ATTACHMENT.id);
  });

  it("affiche l'état vide", () => {
    mocks.list.mockReturnValue({ status: "success", data: [] });

    render(<TaskAttachments taskId="018f3b3c-1a2b-7c3d-8e4f-0a1b2c3d4e92" />);

    expect(screen.getByText("Aucune pièce jointe.")).toBeTruthy();
  });

  it("lit le fichier choisi et l'envoie en base64", async () => {
    mocks.list.mockReturnValue({ status: "success", data: [] });
    mocks.getDocumentAsync.mockResolvedValue({
      canceled: false,
      assets: [{ uri: "file:///notes.txt", name: "notes.txt", mimeType: "text/plain" }],
    });
    mocks.readAsStringAsync.mockResolvedValue("aGVsbG8=");

    render(<TaskAttachments taskId="018f3b3c-1a2b-7c3d-8e4f-0a1b2c3d4e92" />);
    fireEvent.press(screen.getByLabelText("Ajouter un fichier"));

    await waitFor(() => {
      expect(mocks.uploadMutate).toHaveBeenCalledWith({
        fileName: "notes.txt",
        mimeType: "text/plain",
        contentBase64: "aGVsbG8=",
      });
    });
  });
});
