import { defineConfig } from "vitest/config";

// Tests hors ligne : faux serveur HTTP local, vrai échange stdio avec le client du SDK.
// Couverture à 100 % sur src/ (bin/ ne contient qu'un appel, testé par un vrai processus).
export default defineConfig({
  test: {
    environment: "node",
    include: ["test/**/*.test.js"],
    restoreMocks: true,
    testTimeout: 30_000,
    coverage: {
      provider: "v8",
      include: ["src/**/*.js"],
      reporter: ["text", "json-summary"],
      thresholds: { lines: 100, statements: 100, functions: 100, branches: 100 },
    },
  },
});
