import { authenticatedHttp } from "../auth/auth-instance";
import { createWorkspaceRepository } from "./workspace-repository";

export const workspaceRepository = createWorkspaceRepository(authenticatedHttp);
