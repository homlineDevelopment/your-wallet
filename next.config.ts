import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  devIndicators: false,
  // Authentication and settings actions receive passwords as arguments.
  logging: { serverFunctions: false },
  // Optional isolated output for local checks while the dev server is running.
  distDir: process.env.NEXT_BUILD_DIR || ".next",
  async headers() {
    return [{ source: "/auth/recovery", headers: [
      { key: "Cache-Control", value: "private, no-store" },
      { key: "Referrer-Policy", value: "no-referrer" },
    ] }];
  },
  // Local preview host observed in the development server's blocked-origin log.
  allowedDevOrigins: ["172.21.0.1"],
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
