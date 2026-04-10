import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "export",
  basePath: "/batterup-helper",
  images: {
    unoptimized: true,
  },
  trailingSlash: true,
};

export default nextConfig;
