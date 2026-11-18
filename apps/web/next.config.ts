import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  output: process.env.BUILD_STANDALONE === "true" ? "standalone" : undefined,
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
