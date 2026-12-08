import { authenticatedHttp } from "../auth/auth-instance";
import { createHabitRepository } from "./habit-repository";

export const habitRepository = createHabitRepository(authenticatedHttp);
