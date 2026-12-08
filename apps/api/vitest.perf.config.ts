import { defineConfig } from "vitest/config";

// Harnais p95 (RNF-03 à RNF-06) : il insère 10 000 tâches et prend ~400 mesures,
// donc il ne doit jamais tourner dans la suite courante (`pnpm test`). Ce fichier
// de configuration le rend explicite : seuls les `*.perf.ts` sont collectés.
export default defineConfig({
  test: {
    environment: "node",
    include: ["test/perf/**/*.perf.ts"],
    globals: false,
    restoreMocks: true,
    // Le seed et les 400 requêtes dépassent largement les 60 s de la suite
    // d'intégration, surtout sur un Postgres local lent au premier démarrage.
    testTimeout: 600_000,
    hookTimeout: 600_000,
    fileParallelism: false,
    // Mêmes migrations que `pnpm test`, une seule fois par exécution.
    globalSetup: ["./test/global-setup.ts"],
  },
});
