export type DayCount = {
  /** Jour civil dans le fuseau de l'utilisateur. */
  readonly date: string;
  readonly count: number;
};

export type DaySeconds = {
  readonly date: string;
  readonly seconds: number;
};

export type StatsUserContext = {
  readonly timezone: string;
  readonly weekStartsOn: "MONDAY" | "SUNDAY";
  /** Destinataire du bilan envoyé par e-mail (RF-45). */
  readonly email: string;
};

export interface StatsRepository {
  findUserContext(userId: string): Promise<StatsUserContext | null>;
  completedTasksByDay(
    workspaceId: string,
    fromDate: string,
    toDate: string,
    timezone: string,
  ): Promise<readonly DayCount[]>;
  postponedReminders(
    workspaceId: string,
    userId: string,
    fromDate: string,
    toDate: string,
  ): Promise<number>;
  trackedSecondsByDay(
    userId: string,
    fromDate: string,
    toDate: string,
    timezone: string,
  ): Promise<readonly DaySeconds[]>;
}

export const STATS_REPOSITORY = "STATS_REPOSITORY";
