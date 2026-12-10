import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Static site: every page is built from the exported data files
  output: "export",
  turbopack: {
    rules: {
      "*.css": { loaders: ["@tailwindcss/turbopack"] },
    },
  },
};

export default nextConfig;
