import { authenticatedHttp } from "../auth/auth-instance";
import { createAttachmentRepository } from "./attachment-repository";

export const attachmentRepository = createAttachmentRepository(authenticatedHttp);
