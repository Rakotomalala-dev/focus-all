/**
 * Doublure de `expo-sqlite` pour Vitest : le vrai paquet charge
 * `expo-modules-core`, qui exige le runtime natif Expo absent en Node.
 * Aucun test de composant n'ouvre de base : l'appel échoue explicitement.
 */
export async function openDatabaseAsync(_name: string): Promise<never> {
  throw new Error("expo-sqlite n'est pas disponible dans les tests Node");
}
