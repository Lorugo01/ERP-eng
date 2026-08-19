import { resolve } from "node:path";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: {
      "@": resolve(import.meta.dirname, "./src"),
    },
  },
  test: {
    // Motor de calculo e parsers sao modulos puros: nao precisam de DOM.
    environment: "node",
    include: ["src/**/*.test.ts", "scripts/**/*.test.ts"],
    coverage: {
      include: ["src/calc/**", "src/search/query-parser.ts", "src/bases/**"],
    },
  },
});
