import { defineConfig } from "tsup";

export default defineConfig([
  {
    entry: { cli: "src/cli.tsx" },
    format: ["esm"],
    target: "node20",
    platform: "node",
    sourcemap: true,
    clean: true,
    splitting: false,
    banner: {
      js: "#!/usr/bin/env node",
    },
    external: ["react", "ink"],
    esbuildOptions(options) {
      options.jsx = "automatic";
    },
  },
  {
    entry: { index: "src/index.ts" },
    format: ["esm"],
    target: "node20",
    platform: "node",
    dts: true,
    sourcemap: true,
    clean: false,
    splitting: false,
    external: ["react", "ink"],
    esbuildOptions(options) {
      options.jsx = "automatic";
    },
  },
]);
