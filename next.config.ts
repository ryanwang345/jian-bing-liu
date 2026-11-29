import { createRequire } from "node:module";
import type { NextConfig } from "next";

const require = createRequire(import.meta.url);
import { PHASE_DEVELOPMENT_SERVER } from "next/constants";
import menuPhotoSources from "./src/data/menu-photo-sources.json";

const nextConfig: NextConfig = {
  output: "standalone",
  // Let Cloudflare's edge negotiate gzip/brotli per client Accept-Encoding.
  // Keeping Next.js compression enabled inside Workers causes forced `Content-Encoding: br`
  // even when clients (plain curl, Googlebot sitemap fetcher, AI bots) do not ask for Brotli.
  compress: false,
  poweredByHeader: false,
  experimental: {
    optimizePackageImports: ["lucide-react"],
    inlineCss: true,
  },
  webpack(config, { isServer }) {
    if (!isServer) {
      // Target modern Baseline browsers (browserslist in package.json) without
      // bundling Next.js's legacy ES2019-ES2022 polyfill-module (~11 KiB).
      config.resolve.alias["next/dist/build/polyfills/polyfill-module"] = false;
      config.resolve.alias[
        require.resolve("next/dist/build/polyfills/polyfill-module")
      ] = false;
    }
    return config;
  },
  images: {
    loader: "custom",
    loaderFile: "./src/lib/cf-image-loader.ts",
    deviceSizes: [384, 512, 640, 828, 1080, 1280],
    imageSizes: [64, 128, 256, 384],
  },
  async redirects() {
    return Object.entries(menuPhotoSources).map(([source, destination]) => ({
      source,
      destination,
      permanent: false,
    }));
  },
  async headers() {
    return [
      {
        source: "/images/:path*",
        headers: [
          {
            key: "Cache-Control",
            value: "public, max-age=31536000, immutable",
          },
        ],
      },
      {
        source: "/icon.svg",
        headers: [
          {
            key: "Cache-Control",
            value: "public, max-age=31536000, immutable",
          },
        ],
      },
      {
        source: "/:path*",
        headers: [
          {
            key: "Strict-Transport-Security",
            value: "max-age=31536000; includeSubDomains; preload",
          },
          {
            key: "Cross-Origin-Opener-Policy",
            value: "same-origin-allow-popups",
          },
          {
            key: "X-Content-Type-Options",
            value: "nosniff",
          },
          {
            key: "X-Frame-Options",
            value: "SAMEORIGIN",
          },
          {
            key: "Referrer-Policy",
            value: "strict-origin-when-cross-origin",
          },
          {
            key: "Permissions-Policy",
            value: "camera=(), microphone=(), geolocation=()",
          },
        ],
      },
    ];
  },
};

export default async function config(phase: string): Promise<NextConfig> {
  if (phase === PHASE_DEVELOPMENT_SERVER) {
    const { initOpenNextCloudflareForDev } = await import("@opennextjs/cloudflare");
    await initOpenNextCloudflareForDev();
  }
  return nextConfig;
}
