import type { NextConfig } from "next";
import { PHASE_DEVELOPMENT_SERVER } from "next/constants";

export default function nextConfig(phase: string): NextConfig {
  if (phase === PHASE_DEVELOPMENT_SERVER) {
    const backendUrl = process.env.KANBAN_DEV_API_URL ?? "http://127.0.0.1:8000";
    return {
      async rewrites() {
        return [{ source: "/api/:path*", destination: `${backendUrl}/api/:path*` }];
      },
    };
  }
  // FastAPI's static mount serves a folder's index.html, so /welcome/ needs welcome/index.html.
  return { output: "export", trailingSlash: true };
}
