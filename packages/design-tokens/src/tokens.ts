
// Source unique du langage visuel.
// Palette : Bleu ardoise, Gris bleuté et Rouge.
// Les couleurs neutres et les textes sont centralisés ici.

export type ThemeMode = "light" | "dark";

// Palette principale extraite de l'image.
export const colors = {
  navy: "#2B2F42",
  slate: "#8D9AAF",
  mist: "#f7f8fa",
  red: "#ED2448",
  redDeep: "#D70535",
  // Variante assombrie pour le bouton primaire du thème sombre : le rouge
  // vif au texte blanc ne tient pas AA (4,25:1), celle-ci atteint 5,05:1.
  redDark: "#D81B42",

  // Variations complémentaires
  redSoft: "#FCE7EC",
  redNight: "#4A202D",

  ink: "#2B2F42",
  slateText: "#596579",
  slateMuted: "#8D9AAF",

  white: "#FFFFFF",
  night: "#1c1d1f",
  nightSoft: "#0e0f10",
  nightRaised: "#202227",
  mistDeep: "#EEF1F7",

  danger: "#D70535",
  dangerSoft: "#FF718D",

  success: "#15803D",
  successSoft: "#4ADE80",

  warning: "#B45309",
  warningSoft: "#FBBF24",

  urgentSoft: "#FF718D",
} as const;

export type Palette = {
  readonly bg: {
    readonly canvas: string;
    readonly surface: string;
    /** Surface alternée : survol, recherche et pastilles. */
    readonly surfaceAlt: string;
    readonly purple: string;
  };
  readonly text: {
    readonly primary: string;
    readonly muted: string;
    readonly onAccent: string;
    readonly link: string;
    readonly purple: string;
    readonly white: string;
  };
  readonly accent: string;
  readonly accentAlt: string;
  readonly state: {
    readonly success: string;
    readonly danger: string;
    readonly warning: string;
  };
  readonly priority: {
    readonly urgent: string;
  };
  readonly border: string;
};

export const palettes: Readonly<Record<ThemeMode, Palette>> = {
  light: {
    bg: {
      canvas: colors.mist,
      surface: colors.white,
      surfaceAlt: colors.mistDeep,
      purple: colors.redSoft,
    },
    text: {
      primary: colors.navy,
      muted: colors.slateText,
      onAccent: colors.white,
      link: colors.redDeep,
      purple: colors.redDeep,
      white: colors.white,
    },
    accent: colors.redDeep,
    accentAlt: colors.slate,
    state: {
      success: colors.success,
      danger: colors.danger,
      warning: colors.warning,
    },
    priority: {
      urgent: colors.danger,
    },
    border: "rgba(43, 47, 66, 0.12)",
  },

  dark: {
    bg: {
      canvas: colors.night,
      surface: colors.nightSoft,
      surfaceAlt: colors.nightRaised,
      purple: colors.redNight,
    },
    text: {
      primary: "#F5F6FA",
      muted: "#B5BECC",
      onAccent: colors.white,
      link: "#FF718D",
      purple: "#FF8FA5",
      white: colors.white,
    },
    accent: colors.redDark,
    accentAlt: colors.slate,
    state: {
      success: colors.successSoft,
      danger: colors.dangerSoft,
      warning: colors.warningSoft,
    },
    priority: {
      urgent: colors.urgentSoft,
    },
    border: "rgba(255, 255, 255, 0.10)",
  },
};

// Échelle d'espacement de 4 px.
export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  "2xl": 32,
  "3xl": 48,
  "4xl": 64,
} as const;

export const radii = {
  sm: 6,
  md: 12,
  lg: 20,
  xl: 30,
  pill: 999,
} as const;

export const fontFamilies = {
  text: "Outfit",
  display: "Outfit",
} as const;

// Six tailles au maximum.
export const typography = {
  xs: { size: 12, lineHeight: 17 },
  sm: { size: 14, lineHeight: 20 },
  md: { size: 16, lineHeight: 23 },
  lg: { size: 20, lineHeight: 28 },
  xl: { size: 28, lineHeight: 40 },
  display: { size: 36, lineHeight: 52 },
} as const;

export const motion = {
  fast: 120,
  base: 220,
  easing: "ease-out",
} as const;

export const border = {
  width: 1,
} as const;

type Shadow = {
  readonly shadowColor: string;
  readonly shadowOpacity: number;
  readonly shadowRadius: number;
  readonly shadowOffset: {
    readonly width: number;
    readonly height: number;
  };
  readonly elevation: number;
};

type Elevation = {
  readonly shadow: Shadow;
  /** Ombre CSS pour react-native-web. */
  readonly boxShadow: string;
};

const shadow = (
  opacity: number,
  radius: number,
  height: number,
  elevation: number
): Shadow => ({
  shadowColor: colors.navy,
  shadowOpacity: opacity,
  shadowRadius: radius,
  shadowOffset: { width: 0, height },
  elevation,
});

// Élévation douce et cohérente.
export const elevation = {
  none: {
    shadow: shadow(0, 0, 0, 0),
    boxShadow: "none",
  },
  sm: {
    shadow: shadow(0.06, 10, 2, 1),
    boxShadow: "0 2px 10px rgba(43, 47, 66, 0.06)",
  },
  md: {
    shadow: shadow(0.09, 20, 8, 3),
    boxShadow: "0 10px 28px rgba(43, 47, 66, 0.09)",
  },
  lg: {
    shadow: shadow(0.14, 36, 18, 7),
    boxShadow: "0 24px 64px rgba(43, 47, 66, 0.14)",
  },
} as const satisfies Readonly<
  Record<"none" | "sm" | "md" | "lg", Elevation>
>;


// // Source unique du langage visuel (doc 01 §7.5, doc 04 §11.2).
// // Les valeurs sont celles du design system ; les neutres de texte sont choisis
// // pour tenir le contraste AA (vérifié par tokens.spec.ts) et ne doivent pas être
// // remplacés par des littéraux dans un composant.
// export type ThemeMode = "light" | "dark";

// // Base chromatique : indigo électrique, teal, brume froide et encre profonde.
// export const colors = {
//   indigo: "#4F46E5",
//   indigoSoft: "#6366F1",
//   indigoDeep: "#3730A3",
//   violet: "#8B5CF6",
//   violetSoft: "#EDE9FE",
//   violetNight: "#241E3F",
//   teal: "#0EA5A4",
//   ink: "#0B1220",
//   slate: "#5A6478",
//   slateSoft: "#9BA6B8",
//   mist: "#F3F5F9",
//   mistDeep: "#EEF1F7",
//   white: "#FFFFFF",
//   night: "#151719",
//   nightSoft: "#1a1c1f",
//   nightRaised: "#2d3037",
//   danger: "#C02B20",
//   dangerSoft: "#FF8A80",
//   success: "#0B7A52",
//   successSoft: "#4ADE9B",
//   warning: "#8A5200",
//   warningSoft: "#FBBF24",
//   urgentSoft: "#FF6B5C",
// } as const;

// export type Palette = {
//   readonly bg: {
//     readonly canvas: string;
//     readonly surface: string;
//     /** Surface alternée : survol, champs de recherche, pastilles. */
//     readonly surfaceAlt: string;
//     readonly purple: string;
//   };
//   readonly text: {
//     readonly primary: string;
//     readonly muted: string;
//     readonly onAccent: string;
//     readonly link: string;
//     readonly purple: string;
//     readonly white: string;
//   };
//   readonly accent: string;
//   readonly accentAlt: string;
//   readonly state: {
//     readonly success: string;
//     readonly danger: string;
//     readonly warning: string;
//   };
//   readonly priority: { readonly urgent: string };
//   readonly border: string;
// };

// export const palettes: Readonly<Record<ThemeMode, Palette>> = {
//   light: {
//     bg: {
//       canvas: colors.mist,
//       surface: colors.white,
//       surfaceAlt: colors.mistDeep,
//       purple: colors.violetSoft,
//     },
//     text: {
//       primary: colors.ink,
//       muted: colors.slate,
//       onAccent: colors.white,
//       link: "#3B4FD8",
//       purple: colors.violet,
//       white: colors.white,
//     },
//     accent: colors.indigo,
//     accentAlt: colors.teal,
//     state: {
//       success: colors.success,
//       danger: colors.danger,
//       warning: colors.warning,
//     },
//     priority: { urgent: colors.danger },
//     border: "rgba(15, 23, 42, 0.08)",
//   },
//   dark: {
//     bg: {
//       canvas: colors.night,
//       surface: colors.nightSoft,
//       surfaceAlt: colors.nightRaised,
//       purple: colors.violetNight,
//     },
//     text: {
//       primary: "#F2F5FA",
//       muted: "#9BA6B8",
//       onAccent: colors.white,
//       link: "#8FB6FF",
//       purple: "#C4B5FD",
//       white: colors.white,
//     },
//     accent: "#5B5BF7",
//     accentAlt: "#2DD4BF",
//     state: {
//       success: colors.successSoft,
//       danger: colors.dangerSoft,
//       warning: colors.warningSoft,
//     },
//     priority: { urgent: colors.urgentSoft },
//     border: "rgba(255, 255, 255, 0.08)",
//   },
// };

// // Échelle d'espacement de 4 px.
// export const spacing = {
//   xs: 4,
//   sm: 8,
//   md: 12,
//   lg: 16,
//   xl: 24,
//   "2xl": 32,
//   "3xl": 48,
//   "4xl": 64,
// } as const;

// export const radii = {
//   sm: 6,
//   md: 12,
//   lg: 20,
//   xl: 30,
//   pill: 999,
// } as const;

// export const fontFamilies = {
//   text: "Outfit",
//   display: "Outfit",
// } as const;

// // Six tailles au maximum, chacune avec un interlignage ≥ 1,4.
// export const typography = {
//   xs: { size: 12, lineHeight: 17 },
//   sm: { size: 14, lineHeight: 20 },
//   md: { size: 16, lineHeight: 23 },
//   lg: { size: 20, lineHeight: 28 },
//   xl: { size: 28, lineHeight: 40 },
//   display: { size: 36, lineHeight: 52 },
// } as const;

// export const motion = {
//   fast: 120,
//   base: 220,
//   easing: "ease-out",
// } as const;

// export const border = { width: 1 } as const;

// type Shadow = {
//   readonly shadowColor: string;
//   readonly shadowOpacity: number;
//   readonly shadowRadius: number;
//   readonly shadowOffset: { readonly width: number; readonly height: number };
//   readonly elevation: number;
// };

// type Elevation = {
//   readonly shadow: Shadow;
//   /** Ombre CSS pour react-native-web. */
//   readonly boxShadow: string;
// };

// const shadow = (opacity: number, radius: number, height: number, elevation: number): Shadow => ({
//   shadowColor: colors.ink,
//   shadowOpacity: opacity,
//   shadowRadius: radius,
//   shadowOffset: { width: 0, height },
//   elevation,
// });

// // Élévation douce et cohérente : les surfaces se détachent du canvas sans
// // jamais empiler des ombres lourdes.
// export const elevation = {
//   none: { shadow: shadow(0, 0, 0, 0), boxShadow: "none" },
//   sm: { shadow: shadow(0.06, 10, 2, 1), boxShadow: "0 2px 10px rgba(11, 18, 32, 0.06)" },
//   md: { shadow: shadow(0.09, 20, 8, 3), boxShadow: "0 10px 28px rgba(11, 18, 32, 0.09)" },
//   lg: { shadow: shadow(0.14, 36, 18, 7), boxShadow: "0 24px 64px rgba(11, 18, 32, 0.14)" },
// } as const satisfies Readonly<Record<"none" | "sm" | "md" | "lg", Elevation>>;
