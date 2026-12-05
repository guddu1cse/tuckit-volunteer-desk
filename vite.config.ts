import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

const metaUrl = (import.meta as ImportMeta & { url: string }).url;

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      "@": decodeURIComponent(new URL("./src", metaUrl).pathname),
    },
  },
  server: {
    port: 5175,
    host: true,
  },
});
