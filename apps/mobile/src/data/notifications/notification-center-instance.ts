import { authenticatedHttp } from "../auth/auth-instance";
import { createNotificationCenterRepository } from "./notification-center-repository";

export const notificationCenterRepository = createNotificationCenterRepository(authenticatedHttp);
