import { createElement, type ReactNode } from "react";
import { View } from "react-native";

/**
 * Doublure de `react-native-svg` pour Vitest : le vrai module charge des
 * composants natifs Fabric que le mock de frontière de vitest-native ne couvre
 * pas. Les icônes Lucide sont décoratives ; on rend un `View` neutre.
 */
function SvgNode({ children }: { readonly children?: ReactNode }) {
  return createElement(View, null, children ?? null);
}

export const Svg = SvgNode;
export const Circle = SvgNode;
export const ClipPath = SvgNode;
export const Defs = SvgNode;
export const Ellipse = SvgNode;
export const G = SvgNode;
export const Image = SvgNode;
export const Line = SvgNode;
export const LinearGradient = SvgNode;
export const Marker = SvgNode;
export const Mask = SvgNode;
export const Path = SvgNode;
export const Pattern = SvgNode;
export const Polygon = SvgNode;
export const Polyline = SvgNode;
export const RadialGradient = SvgNode;
export const Rect = SvgNode;
export const Stop = SvgNode;
export const Symbol = SvgNode;
export const Text = SvgNode;
export const Tspan = SvgNode;
export const Use = SvgNode;

export default SvgNode;
