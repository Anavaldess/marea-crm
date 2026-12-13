import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Every page reads live data from Postgres, so pages are rendered per request (force-dynamic).
  cacheComponents: false,
  // The admin route reads the CSVs in /data to load the raw source tables: ship them with the function.
  outputFileTracingIncludes: {
    "/admin": ["./data/*.csv"],
  },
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
