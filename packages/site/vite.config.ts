import { defineConfig } from "vitest/config";

const devProxy = {
  target: "https://camera-history.com",
  changeOrigin: true,
};

export default defineConfig({
  base: "/",
  server: {
    host: "127.0.0.1",
    port: 8083,
    proxy: {
      "/api": devProxy,
      "/group": devProxy,
      "/widget": devProxy,
      "/assets": devProxy,
    },
  },
  test: {
    environment: "node",
  },
});
