/**
 * Doublure de la racine `expo` pour Vitest : le vrai module charge
 * `expo/src/Expo.fx`, qui installe le runtime d'hiver et importe des modules
 * natifs. Les seuls tests qui touchent `expo` n'ont besoin que de ce garde.
 */
export function isRunningInExpoGo(): boolean {
  return false;
}
