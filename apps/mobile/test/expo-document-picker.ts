/**
 * Doublure de `expo-document-picker` pour Vitest : le vrai paquet charge
 * `expo-modules-core`, qui exige le runtime natif Expo absent en Node.
 */
export type DocumentPickerAsset = {
  readonly uri: string;
  readonly name?: string;
  readonly mimeType?: string;
  readonly size?: number;
};

export async function getDocumentAsync(
  _options?: unknown,
): Promise<{ canceled: boolean; assets: DocumentPickerAsset[] | null }> {
  return { canceled: true, assets: null };
}
