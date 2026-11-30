
// Source unique du langage visuel.

export type ThemeMode = "light" | "dark";

export const colors = {
  blue: "#3092fa",
  mustard: "#a5a824",
  turquoiseLight: "#a1a1a11f",
  turquoiseDark: "#191919",
  turquoiseExtraDark: "#1c1c1cfb",
  darkGreen: "#264402",
  black: "#0a0a0a",
  lightBlue: "#aad2ff",
  purple: "#53408d",
  mediumGreen: "#72d756",
  white: "#ffffff",
  darkGray: "#2f3e4e",
  lightCoolGray: "#f6f7fb",
  utilitarianRed: "#e62600",
  lightYellow: "#fbe2ad",
  appleGreen: "#2cc302",
  darkGrayBlue: "#bac9e8",
} as const;

export type Palette = {
  readonly bg: { readonly canvas: string; readonly surface: string, readonly purple : string };
  readonly text: {
    readonly primary: string;
    readonly muted: string;
    readonly onAccent: string;
    readonly link: string;
    readonly purple : string
  };
  readonly accent: string;
  readonly accentAlt: string;
  readonly state: {
    readonly success: string;
    readonly danger: string;
    readonly warning: string;
  };
  readonly priority: { readonly urgent: string };
  readonly border: string;
};

export const palettes: Readonly<Record<ThemeMode, Palette>> = {
  light: {
    bg: {
      canvas: colors.lightCoolGray,
      surface: colors.white,
      purple : colors.purple
    },
    text: {
      primary: colors.black,
      muted: colors.darkGray,
      onAccent: colors.black,
      link: colors.purple,
      purple : colors.purple
    },
    accent: colors.appleGreen,
    accentAlt: colors.blue,
    state: {
      success: colors.darkGreen,
      danger: colors.utilitarianRed,
      warning: colors.mustard,
    },
    priority: { urgent: colors.utilitarianRed },
    border: "#a1a1a136",
  },

  dark: {
    bg: {
      canvas: colors.turquoiseExtraDark,
      surface: colors.black,
      purple : colors.purple
    },
    text: {
      primary: colors.white,
      muted: colors.darkGrayBlue,
      onAccent: colors.black,
      link: colors.lightBlue,
      purple : colors.purple
    },
    accent: colors.appleGreen,
    accentAlt: colors.blue,
    state: {
      success: colors.mediumGreen,
      danger: colors.utilitarianRed,
      warning: colors.lightYellow,
    },
    priority: { urgent: colors.utilitarianRed },
    border: colors.turquoiseLight,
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
  display: { size: 34, lineHeight: 48 },
} as const;

export const motion = {
  fast: 120,
  base: 220,
  easing: "ease-out",
} as const;

export const border = { width: 1 } as const;



// // Source unique du langage visuel (doc 01 §7.5, doc 04 §11.2). Les valeurs
// // sont celles du document ; les neutres de texte, non listés, sont choisis pour
// // tenir le contraste AA (vérifié par tokens.spec.ts) et ne doivent pas être
// // remplacés par des littéraux dans un composant.

// export type ThemeMode = "light" | "dark";

// export type Palette = {
//   readonly bg: { readonly canvas: string; readonly surface: string };
//   readonly text: {
//     readonly primary: string;
//     readonly muted: string;
//     readonly onAccent: string;
//     // Couleur de lien distincte de l'accent : l'accent sert de fond et n'a pas
//     // le contraste AA nécessaire pour du texte sur les surfaces claires.
//     readonly link: string;
//   };
//   readonly accent: string;
//   readonly accentAlt: string;
//   readonly state: { readonly success: string; readonly danger: string; readonly warning: string };
//   readonly priority: { readonly urgent: string };
//   // Bordure 1 px à 8 % d'opacité : le langage « papier calme » préfère les
//   // bordures aux ombres (doc 01 §7.5, doc 04 §11.2).
//   readonly border: string;
// };

// export const palettes: Readonly<Record<ThemeMode, Palette>> = {
//   light: {
//     bg: { canvas: "#F7F7F5", surface: "#FFFFFF" },
//     text: {
//       primary: "#14181D",
//       muted: "#5A6068",
//       onAccent: "#14181D",
//       link: "#1F5FBF",
//     },
//     accent: "#E8A33D",
//     accentAlt: "#4F8DF7",
//     // Les états servent aussi de couleur de texte (erreurs, avertissements) :
//     // les valeurs claires sont volontairement plus sombres que les valeurs
//     // sombres pour tenir AA sur `canvas` et `surface`.
//     state: { success: "#1F7A55", danger: "#B3261E", warning: "#8A5200" },
//     priority: { urgent: "#F0553C" },
//     border: "rgba(11, 15, 20, 0.08)",
//   },
//   dark: {
//     bg: { canvas: "#0B0F14", surface: "#121821" },
//     text: {
//       primary: "#ECEEF1",
//       muted: "#9AA3AE",
//       onAccent: "#14181D",
//       link: "#8FB6FF",
//     },
//     accent: "#E8A33D",
//     accentAlt: "#4F8DF7",
//     state: { success: "#3FB984", danger: "#E05C5C", warning: "#F2B65C" },
//     priority: { urgent: "#F0553C" },
//     border: "rgba(255, 255, 255, 0.08)",
//   },
// };

// // Échelle 4 px du doc 04 §11.2 : tout espacement d'un composant vient d'ici.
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
//   pill: 999,
// } as const;

// export const fontFamilies = {
//   text: "Outfit",
//   display: "Outfit",
// } as const;

// // Six tailles au maximum (doc 04 §11.2) ; chaque interlignage respecte le
// // ratio ≥ 1,4 exigé par le même document.
// export const typography = {
//   xs: { size: 12, lineHeight: 17 },
//   sm: { size: 14, lineHeight: 20 },
//   md: { size: 16, lineHeight: 23 },
//   lg: { size: 20, lineHeight: 28 },
//   xl: { size: 28, lineHeight: 40 },
//   display: { size: 34, lineHeight: 48 },
// } as const;

// export const motion = {
//   fast: 120,
//   base: 220,
//   easing: "ease-out",
// } as const;

// export const border = { width: 1 } as const;




