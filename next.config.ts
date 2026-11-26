import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Static HTML export: `npm run build` → folder `out/`, deploy anywhere for free
  output: "export",
  images: { unoptimized: true },
};

export default nextConfig;
