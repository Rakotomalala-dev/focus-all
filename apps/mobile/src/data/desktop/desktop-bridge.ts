// Accès minimal au runtime Tauri v2 depuis le bundle web partagé. Aucune
// dépendance `@tauri-apps/api` n'est ajoutée (O8) : la coque injecte
// `__TAURI_INTERNALS__`, et l'absence de cet objet signifie « navigateur ».
type DesktopInvoke = (
  command: string,
  args?: Record<string, unknown>,
) => Promise<unknown>;

function isDesktopInvoke(value: unknown): value is DesktopInvoke {
  return typeof value === "function";
}

function desktopInvoke(): DesktopInvoke | null {
  const internals: unknown = Reflect.get(globalThis, "__TAURI_INTERNALS__");
  if (typeof internals !== "object" || internals === null) {
    return null;
  }
  const invoke: unknown = Reflect.get(internals, "invoke");
  return isDesktopInvoke(invoke) ? invoke : null;
}

export function isTauriRuntime(): boolean {
  return desktopInvoke() !== null;
}

/** Appelle une commande Rust de la coque ; échoue hors runtime Tauri. */
export async function invokeDesktop(
  command: string,
  args: Record<string, unknown> = {},
): Promise<unknown> {
  const invoke = desktopInvoke();
  if (invoke === null) {
    throw new Error("Desktop runtime unavailable");
  }
  return invoke(command, args);
}
