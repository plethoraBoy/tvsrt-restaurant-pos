import { fileURLToPath } from "node:url";
import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

// The workspace root is the repository root, which owns apps/ and packages/.
const workspaceRoot = fileURLToPath(new URL("../../", import.meta.url));

// Server-side rewrite targets. NEXT_PUBLIC_API_BASE_URL is a browser-relative
// path ("/api") and cannot be used as a rewrite destination, so deployments
// must provide the backend origins explicitly. Localhost remains the dev default
// and every per-service origin falls back to BACKEND_ORIGIN when not set.
// Production builds default to the deployed Render API; local dev keeps the
// local gateway. An explicit BACKEND_ORIGIN always wins.
const defaultBackendOrigin =
  process.env.NODE_ENV === "production"
    ? "https://skyview-all-api.onrender.com"
    : "http://localhost:4000";
const backendOrigin = (process.env.BACKEND_ORIGIN ?? defaultBackendOrigin).replace(/\/+$/, "");

const normalizeOrigin = (value: string | undefined, fallback: string) =>
  (value?.trim() || fallback).replace(/\/+$/, "");

const coreOrigin = normalizeOrigin(process.env.CORE_API_ORIGIN, backendOrigin);
const catalogOrigin = normalizeOrigin(process.env.CATALOG_API_ORIGIN, backendOrigin);
const ordersOrigin = normalizeOrigin(process.env.ORDERS_API_ORIGIN, backendOrigin);
const analyticsOrigin = normalizeOrigin(process.env.ANALYTICS_API_ORIGIN, backendOrigin);

/**
 * Route prefixes owned by each deployed API service. These mirror the
 * API_SERVICE module split in backend/src/nest/app.module.ts. Keep the list in
 * sync whenever a controller prefix is added or moved.
 */
const apiRouteGroups = [
  {
    origin: coreOrigin,
    prefixes: ["auth", "users", "roles", "permissions", "branches", "settings"],
  },
  {
    origin: catalogOrigin,
    prefixes: [
      "menu-items",
      "categories",
      "menu-csv",
      "ingredients",
      "inventory",
      "recipes",
      "waste",
    ],
  },
  {
    origin: ordersOrigin,
    prefixes: [
      "orders",
      "payments",
      "invoices",
      "kitchen",
      "floors",
      "reservations",
      "pos-drafts",
    ],
  },
  {
    origin: analyticsOrigin,
    prefixes: [
      "reports",
      "customers",
      "loyalty",
      "audit",
      "enterprise",
      "integrations",
      "automation",
    ],
  },
];

// Defence-in-depth browser headers. The API sets its own helmet policy; these
// apply to the Next.js shell and static assets. A strict CSP is deliberately not
// set here because Next.js inline bootstrap scripts and next-intl would need a
// nonce strategy that is outside this change.
const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "X-DNS-Prefetch-Control", value: "on" },
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=(), payment=(), usb=(), bluetooth=(), serial=()",
  },
  ...(process.env.NODE_ENV === "production"
    ? [{ key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" }]
    : []),
];

const nextConfig: NextConfig = {
  allowedDevOrigins: ["127.0.0.1"],
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
  // Socket.IO negotiates on "/socket.io/". Next.js would otherwise 308 that to
  // "/socket.io" before rewrites run, which breaks the WebSocket handshake.
  skipTrailingSlashRedirect: true,
  output: "standalone",
  outputFileTracingRoot: workspaceRoot,
  turbopack: { root: workspaceRoot },
  transpilePackages: [
    "@restaurant-pos/api-client",
    "@restaurant-pos/brand",
    "@restaurant-pos/business-logic",
    "@restaurant-pos/configuration",
    "@restaurant-pos/shared",
    "@restaurant-pos/types",
    "@restaurant-pos/ui",
    "@restaurant-pos/validation",
  ],
  async rewrites() {
    return {
      beforeFiles: [
        // The browser connectivity probe uses /api/health; the backend exposes /health.
        { source: "/api/health", destination: `${backendOrigin}/health`, locale: false },
        // Socket.IO negotiates on the bare "/socket.io" path. It must be
        // proxied before Next.js resolves its own 404/route tree. The core
        // service is the socket host; set BACKEND_ORIGIN to its URL.
        { source: "/socket.io", destination: `${backendOrigin}/socket.io`, locale: false },
        { source: "/socket.io/", destination: `${backendOrigin}/socket.io/`, locale: false },
        { source: "/socket.io/:path*", destination: `${backendOrigin}/socket.io/:path*`, locale: false },
        // Alias without a dot so Next's file-like path handling cannot swallow
        // the bare handshake URL. The browser client uses this path.
        { source: "/socketio", destination: `${backendOrigin}/socket.io`, locale: false },
        { source: "/socketio/:path*", destination: `${backendOrigin}/socket.io/:path*`, locale: false },
        // Split-API routing. Specific prefixes are matched before the
        // catch-all below, so each request reaches the service that owns it.
        ...apiRouteGroups.flatMap(({ origin, prefixes }) =>
          prefixes.flatMap((prefix) => [
            { source: `/api/${prefix}`, destination: `${origin}/api/${prefix}`, locale: false as const },
            {
              source: `/api/${prefix}/:path*`,
              destination: `${origin}/api/${prefix}/:path*`,
              locale: false as const,
            },
          ]),
        ),
      ],
      afterFiles: [
        // Fallback for any endpoint not listed above (useful when running the
        // unsplit "all" service locally).
        { source: "/api/:path*", destination: `${backendOrigin}/api/:path*` },
      ],
    };
  },
};

const withNextIntl = createNextIntlPlugin("./src/i18n/request.ts");

export default withNextIntl(nextConfig);
