import path from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const root = path.dirname(fileURLToPath(import.meta.url));
const packageSource = (name: string): string => path.resolve(root, "..", "..", "packages", name, "src", "index.ts");

export default defineConfig({
  resolve: {
    alias: [
      { find: "@restaurant-pos/configuration", replacement: packageSource("configuration") },
      { find: "@restaurant-pos/types", replacement: packageSource("types") },
      { find: "@restaurant-pos/validation", replacement: packageSource("validation") },
      { find: "@restaurant-pos/business-logic", replacement: packageSource("business-logic") },
      { find: "@restaurant-pos/shared", replacement: packageSource("shared") },
      { find: "@restaurant-pos/api-client", replacement: packageSource("api-client") }
    ]
  },
  test: {
    environment: "node",
    include: ["tests/**/*.test.ts"]
  }
});
