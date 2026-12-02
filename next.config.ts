import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  experimental: {
    agentFeedback: true,
  },
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
    // TAMBAHKAN BAGIAN INI
    resolveAlias: {
      fs: {
        browser: "./lib/empty.ts", // Arahkan ke file kosong yang baru dibuat
      },
    },
  },
};

export default nextConfig;