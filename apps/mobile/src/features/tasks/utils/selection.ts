/**
 * RF-36 — sélection au clavier dans la liste : `j` avance, `k` recule. Le
 * premier appui depuis l'absence de sélection prend la première tâche, et la
 * sélection reste bornée aux éléments affichés.
 */
export function nextSelectionIndex(count: number, current: number, delta: -1 | 1): number {
  if (count <= 0) {
    return -1;
  }

  if (current < 0) {
    return 0;
  }

  return Math.min(count - 1, Math.max(0, current + delta));
}
