import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Unraid/Docker copies can include WIP files; do not block the container on lint/types.
  eslint: {
    ignoreDuringBuilds: true,
  },
  typescript: {
    ignoreBuildErrors: process.env.ARDUBRIDGE_SKIP_LINT === "1",
  },
};

export default nextConfig;
