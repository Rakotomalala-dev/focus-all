/**
 * Doublure de `expo-file-system` pour Vitest : le vrai paquet charge
 * `expo-modules-core`, qui exige le runtime natif Expo absent en Node.
 */
export const EncodingType = { UTF8: "utf8", Base64: "base64" } as const;

export async function readAsStringAsync(_uri: string, _options?: unknown): Promise<string> {
  return "";
}
