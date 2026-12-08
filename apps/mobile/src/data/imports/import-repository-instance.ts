import { authenticatedHttp } from "../auth/auth-instance";
import { createImportRepository } from "./import-repository";

export const importRepository = createImportRepository(authenticatedHttp);
