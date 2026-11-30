import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";
import { reactNative } from "vitest-native";

export default defineConfig({
  resolve: {
    alias: {
      // Les composants Fabric de `react-native-svg` ne sont pas couverts par
      // le mock de frontière de vitest-native.
      "react-native-svg": fileURLToPath(
        new URL("./test/react-native-svg.tsx", import.meta.url),
      ),
    },
  },
  // Le plugin transforme les sources Flow de React Native, mocke la frontière
  // native et branche RNTL ; il configure aussi le runtime JSX.
  plugins: [reactNative()],
  test: {
    environment: "node",
    include: ["src/**/*.spec.{ts,tsx}"],
    // Sans inline, Vitest externalise ces paquets et l'alias ci-dessus ne
    // s'applique pas au require interne de react-native-svg.
    server: { deps: { inline: ["lucide-react-native", "react-native-svg"] } },
    // RNTL enregistre ses matchers au chargement via `expect.extend`.
    globals: true,
    restoreMocks: true,
    // Seuil de non-régression : la couverture est mesurée sur tout `src`, y
    // compris les écrans non montés par les tests. Les seuils seront ajustés
    // sur la mesure réelle, jamais l'inverse.
    coverage: {
      provider: "v8",
      reporter: ["text", "json-summary"],
      reportsDirectory: "coverage",
      include: ["src/**/*.{ts,tsx}"],
      exclude: ["src/**/*.spec.{ts,tsx}", "src/**/*.d.ts"],
      // Mesure du 2026-11-30 : 50,88 / 52,66 / 37 / 52,27. Seuils fixés juste
      // en dessous pour bloquer une régression sans rendre la CI instable.
      thresholds: {
        statements: 50,
        branches: 50,
        functions: 35,
        lines: 50,
      },
    },
  },
});
