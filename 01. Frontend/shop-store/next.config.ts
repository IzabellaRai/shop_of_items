import type { NextConfig } from "next";
import { fileURLToPath } from "node:url";

const apiUrl = process.env.SHOP_API_URL || `http://127.0.0.1:${process.env.SHOP_API_PORT || 3001}`;

const nextConfig: NextConfig = {
  experimental: {
    agentFeedback: true,
  },
  devIndicators: false,
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    root: fileURLToPath(new URL("./", import.meta.url)),
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  async rewrites() {
    return [{ source: "/api/:path*", destination: `${apiUrl}/api/:path*` }];
  },
};

export default nextConfig;
