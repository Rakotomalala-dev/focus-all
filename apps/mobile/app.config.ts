
import type { ExpoConfig } from "expo/config";

// Identité propre au projet : rien n'est repris d'un produit existant.
const config: ExpoConfig = {
  name: "Focus",
  slug: "focus",
  owner: "falarohy",
  version: "0.1.0",
  scheme: "focus",
  orientation: "portrait",
  userInterfaceStyle: "automatic",
  platforms: ["android", "ios", "web"],
  // Expo Go active déjà la New Architecture (pont « bridgeless ») ; la déclarer
  // rend les builds autonomes identiques au mode de développement.
  newArchEnabled: true,

  icon: "./assets/images/icon.png",

  android: {
    package: "app.focus.mobile",
    adaptiveIcon: {
      foregroundImage: "./assets/images/adaptive-icon.png",
      backgroundColor: "#DB0F43",
    },
  },

  ios: {
    bundleIdentifier: "app.focus.mobile",
    supportsTablet: true,
  },

  web: {
    bundler: "metro",
    output: "static",
    name: "Focus",
    favicon: "./public/icons/icon-192.png",
  },

  plugins: [
    "expo-router",
    "expo-secure-store",
    "expo-notifications",
    // Le Compose Compiler embarqué par expo-modules-core (1.5.15) exige Kotlin
    // 1.9.25 ; la valeur par défaut de SDK 52 (1.9.24) fait échouer Gradle.
    ["expo-build-properties", { android: { kotlinVersion: "1.9.25" } }],
  ],

  experiments: {
    typedRoutes: true,
  },

  extra: {
    eas: {
      projectId: "c0e15029-a704-437d-b450-522c971d6502",
    },
  },
};

export default config;
