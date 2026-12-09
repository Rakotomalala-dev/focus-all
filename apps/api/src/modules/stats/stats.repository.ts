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

// RF-52 : destinataire d'un résumé automatique. Seuls les comptes qui ont
// activé le résumé sont listés — l'envoi n'est jamais subi.
export type DigestRecipient = {
  readonly userId: string;
  readonly workspaceId: string;
  readonly email: string;
  readonly timezone: string;
  readonly weekStartsOn: "MONDAY" | "SUNDAY";
  readonly dailySummaryEnabled: boolean;
};

export type DayLoad = {
  readonly tasksDue: number;
  readonly estimateMinutes: number;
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
  listDigestRecipients(): Promise<readonly DigestRecipient[]>;
  dueTasksForDay(workspaceId: string, date: string): Promise<DayLoad>;
}

export const STATS_REPOSITORY = "STATS_REPOSITORY";
