import { authenticatedHttp } from "../auth/auth-instance";
import { createTimeEntryRepository } from "./time-entry-repository";

export const timeEntryRepository = createTimeEntryRepository(authenticatedHttp);