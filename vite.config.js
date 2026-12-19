import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import path from "node:path";
import { fileURLToPath } from "node:url";

const rootDir = path.dirname(fileURLToPath(import.meta.url));

// The frontend lives in client/. In development Vite serves it on
// http://localhost:5173 and proxies /api to the Express server on port 3001.
// For production, `npm run build` writes dist/client/ and `npm start`
// serves that folder AND the API from the single port 3001 — exactly
// like the hosted version behaved.
export default defineConfig({
  root: path.join(rootDir, "client"),
  publicDir: path.join(rootDir, "client", "public"),
  plugins: [react(), tailwindcss()],
  server: {
    port: 5173,
    proxy: { "/api": "http://localhost:3001" },
  },
  build: {
    outDir: path.join(rootDir, "dist", "client"),
    emptyOutDir: true,
  },
});
