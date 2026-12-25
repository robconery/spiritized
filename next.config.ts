import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Spreadsheets up to 5 MB come in through a server action (D-043); the default stops at 1 MB.
  experimental: { serverActions: { bodySizeLimit: "6mb" } },
};

export default nextConfig;
