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
  },
});
