import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// https://vitejs.dev/config/
// In dev the client runs on Vite (5173) and the game server on 3001. We proxy the
// Socket.IO endpoint so the browser can talk to `io()` same-origin in both dev and
// prod (in prod the same Express server serves dist/ and the socket).
export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      "/socket.io": {
        target: "http://localhost:3001",
        ws: true,
        changeOrigin: true,
      },
    },
  },
});
