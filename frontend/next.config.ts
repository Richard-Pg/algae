import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  async redirects() {
    return [
      { source: "/history", destination: "/workspace", permanent: false },
      { source: "/dashboard", destination: "/workspace", permanent: false },
      { source: "/results", destination: "/", permanent: false },
      { source: "/reset-password", destination: "/", permanent: false }, // resets now use an emailed code
    ];
  },
};

export default nextConfig;
