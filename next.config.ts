import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Unraid/Docker copies can include WIP files; do not block the container on lint.
  eslint: {
    ignoreDuringBuilds: true,
  },
};

export default nextConfig;
