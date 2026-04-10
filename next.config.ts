import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "export",
  basePath: "/batter-up-helper",
  images: {
    unoptimized: true,
  },
  trailingSlash: true,
};

export default nextConfig;
