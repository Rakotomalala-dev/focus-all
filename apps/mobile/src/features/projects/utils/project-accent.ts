import type { ProjectColor } from "@focus/contracts";
import { projectColorTokens } from "@focus/design-tokens";

export type ProjectAccent = {
  readonly surface: string;
  readonly ink: string;
};

const FALLBACK: Readonly<Record<"light" | "dark", ProjectAccent>> = {
  light: { surface: "#EEF1F7", ink: "#596579" },
  dark: { surface: "#202227", ink: "#B5BECC" },
};

// RF-10 : la couleur du projet vient d'un token de la palette fermée. Un projet
// sans couleur garde la teinte neutre du thème.
export function projectAccent(color: ProjectColor | null, mode: "light" | "dark"): ProjectAccent {
  if (color === null) return FALLBACK[mode];
  return projectColorTokens[color][mode];
}
