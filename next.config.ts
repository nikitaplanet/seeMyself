import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  // 開發時從區網 IP（手機或 http://192.168.x.x:3000）開站：不加這行 dev server 會擋掉
  // /_next 的開發用資源與 HMR，頁面無法 hydrate，按鈕（含登入）都不會有反應。
  allowedDevOrigins: ["192.168.1.147"],
  cacheComponents: true,
  partialPrefetching: true,
  // sweph is a native (node-gyp) module: never bundle it, load it with Node's require (spec §2.2).
  serverExternalPackages: ["sweph"],
  // node-gyp-build picks the prebuilt binary at runtime, so file tracing can't see it; ship the
  // prebuilds explicitly or the serverless function (e.g. on Vercel) fails to load sweph.
  outputFileTracingIncludes: {
    "/api/*": ["./node_modules/sweph/prebuilds/**/*", "./node_modules/node-gyp-build/**/*"],
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
