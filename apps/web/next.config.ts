import path from "path";
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  transpilePackages: ["@repo/ui"],
  output: process.env.BUILD_STANDALONE === "true" ? "standalone" : undefined,
  turbopack: {
    resolveAlias: {
      cn: "./node_modules/cn/dist/index.js",
    },
  },
  webpack: (config) => {
    config.resolve.alias = {
      ...(config.resolve.alias || {}),
      cn: path.resolve(__dirname, "node_modules/cn/dist/index.js"),
    };
    return config;
  },
  async redirects() {
    return [
      {
        source: "/request",
        destination: "/requests",
        permanent: true,
      },
      {
        source: "/request/:path*",
        destination: "/requests/:path*",
        permanent: true,
      },
    ];
  },
};

export default nextConfig;
