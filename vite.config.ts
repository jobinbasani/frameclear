import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
const headers = {
  "Cross-Origin-Opener-Policy": "same-origin",
  "Cross-Origin-Embedder-Policy": "require-corp",
};
// Both the development and production preview servers listen on the LAN.
export default defineConfig({
  plugins: [react()],
  optimizeDeps: { exclude: ["@ffmpeg/ffmpeg"] },
  server: { host: "0.0.0.0", headers },
  preview: { host: "0.0.0.0", port: 4179, headers },
});
