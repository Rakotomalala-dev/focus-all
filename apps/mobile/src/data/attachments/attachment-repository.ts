import {
  attachmentContentSchema,
  attachmentListResponseSchema,
  attachmentSchema,
  type Attachment,
  type AttachmentContent,
  type AttachmentUpload,
} from "@focus/contracts";
import type { HttpClient } from "../http/client";

// RF-21 : le transport est un JSON base64, donc le même client HTTP que le
// reste de l'app — aucune couche multipart à maintenir.
export const ATTACHMENTS_PATH = "/attachments";

export type AttachmentRepository = {
  readonly list: (taskId: string) => Promise<readonly Attachment[]>;
  readonly upload: (taskId: string, input: AttachmentUpload) => Promise<Attachment>;
  readonly download: (id: string) => Promise<AttachmentContent>;
  readonly remove: (id: string) => Promise<void>;
};

export function createAttachmentRepository(http: HttpClient): AttachmentRepository {
  return {
    list: async (taskId) => {
      const response = await http.get(`/tasks/${taskId}/attachments`, attachmentListResponseSchema);
      return response.items;
    },
    upload: (taskId, input) =>
      http.post(`/tasks/${taskId}/attachments`, input, attachmentSchema),
    download: (id) => http.get(`${ATTACHMENTS_PATH}/${id}`, attachmentContentSchema),
    remove: (id) => http.delete(`${ATTACHMENTS_PATH}/${id}`, { parse: (): void => undefined }),
  };
}
