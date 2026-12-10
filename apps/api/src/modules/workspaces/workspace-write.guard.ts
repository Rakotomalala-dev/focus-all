import { Inject, Injectable, type CanActivate, type ExecutionContext } from "@nestjs/common";
import { DomainError } from "../../common/domain-error";
import type { AuthenticatedRequest } from "../auth/auth-context";
import { WORKSPACE_REPOSITORY, type WorkspaceRepository } from "./workspace.repository";

// RF-80 : un `VIEWER` ne modifie rien. Le contrôle est posé sur les contrôleurs
// d'écriture métier, pas dans le client. Une requête de lecture passe sans
// requête supplémentaire.
@Injectable()
export class WorkspaceWriteGuard implements CanActivate {
  constructor(@Inject(WORKSPACE_REPOSITORY) private readonly workspaces: WorkspaceRepository) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const method = request.method.toUpperCase();
    if (method === "GET" || method === "HEAD" || method === "OPTIONS") {
      return true;
    }

    const auth = request.auth;
    // Le guard global a déjà refusé une requête sans identité.
    if (auth === undefined) {
      return true;
    }

    // Seul un membre existant est évalué : un jeton hors workspace garde le
    // comportement des repositories (404), il n'apprend rien de plus ici.
    const role = await this.workspaces.roleOf(auth.workspaceId, auth.userId);
    if (role === "VIEWER") {
      throw new DomainError("workspace.forbidden");
    }
    return true;
  }
}
