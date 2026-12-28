import { randomBytes } from "node:crypto";
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Signs the 5-minute session cache cookie. A new one per build is fine: when the
  // signature doesn't match, the session is simply read again from Neon Auth.
  // Only app/api/auth reads it, so it ends up in server code and never in the browser.
  env: { BUILD_COOKIE_SECRET: randomBytes(32).toString("hex") },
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
