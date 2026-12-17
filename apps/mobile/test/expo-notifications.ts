/**
 * Doublure de `expo-notifications` pour Vitest : le vrai paquet charge
 * `expo-modules-core`, qui exige le runtime natif Expo absent en Node.
 * Les tests de composants ne planifient aucune notification réelle.
 */
export const AndroidImportance = { HIGH: 4 } as const;

export const SchedulableTriggerInputTypes = { DATE: "date" } as const;

export function setNotificationHandler(_handler: unknown): void {}

export async function setNotificationChannelAsync(_id: string, _channel: unknown): Promise<void> {}

export async function getPermissionsAsync(): Promise<{ status: string }> {
  return { status: "undetermined" };
}

export async function requestPermissionsAsync(): Promise<{ status: string }> {
  return { status: "undetermined" };
}

export async function getExpoPushTokenAsync(): Promise<{ data: string }> {
  return { data: "" };
}

export async function cancelAllScheduledNotificationsAsync(): Promise<void> {}

export async function getAllScheduledNotificationsAsync(): Promise<
  { identifier: string; content: { data: unknown } }[]
> {
  return [];
}

export async function cancelScheduledNotificationAsync(_identifier: string): Promise<void> {}

export async function scheduleNotificationAsync(_request: unknown): Promise<string> {
  return "";
}
