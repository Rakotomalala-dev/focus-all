import { authenticatedHttp } from "../auth/auth-instance";
import { createFocusSessionRepository } from "./focus-session-repository";

export const focusSessionRepository = createFocusSessionRepository(authenticatedHttp);
