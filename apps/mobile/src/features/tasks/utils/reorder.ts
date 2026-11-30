// RF-12 : le glisser ne mute la liste qu'au relâchement. La même fonction sert
// aux flèches accessibles, pour que les deux chemins produisent un ordre
// identique et testable.
export function moveItem<T>(items: readonly T[], from: number, to: number): readonly T[] {
  if (from === to || from < 0 || to < 0 || from >= items.length || to >= items.length) {
    return items;
  }
  const next = [...items];
  const [moved] = next.splice(from, 1);
  if (moved === undefined) return items;
  next.splice(to, 0, moved);
  return next;
}
