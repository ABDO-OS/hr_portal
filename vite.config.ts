import { fileURLToPath } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { loadEnv } from "vite";
import { defineConfig } from "vitest/config";
import { readSupabaseConfig } from "./src/shared/config/supabase";

export default defineConfig(({ mode }) => {
  const publicConfig = mode === "test" ? null : readSupabaseConfig(loadEnv(mode, process.cwd()));

  return {
    plugins: [react(), tailwindcss()],
    // Only the validated public Supabase configuration enters the browser bundle.
    envPrefix: [],
    define: { __SUPABASE_PUBLIC_CONFIG__: JSON.stringify(publicConfig) },
    resolve: {
      alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
    },
    build: {
      rollupOptions: {
        output: {
          manualChunks: publicConfig
            ? (id) => id.includes("/node_modules/@supabase/") ? "supabase" : undefined
            : undefined,
        },
      },
    },
    test: {
      environment: "jsdom",
      // Bound parallel jsdom startup so lazy route tests have consistent scheduling.
      maxWorkers: 2,
      setupFiles: ["./tests/setup.ts"],
    },
  };
});
