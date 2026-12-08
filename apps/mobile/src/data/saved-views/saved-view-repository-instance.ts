import { authenticatedHttp } from "../auth/auth-instance";
import { createSavedViewRepository } from "./saved-view-repository";

export const savedViewRepository = createSavedViewRepository(authenticatedHttp);
