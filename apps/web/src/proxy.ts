import createMiddleware from "next-intl/middleware";
import { NextResponse, type NextRequest } from "next/server";
import { routing } from "./i18n/routing";

const intlMiddleware = createMiddleware(routing);
// Keep in sync with next.config.ts: production socket traffic goes to the
// deployed Render API, local dev stays on the local gateway.
const defaultBackendOrigin =
  process.env.NODE_ENV === "production"
    ? "https://skyview-all-api.onrender.com"
    : "http://localhost:4000";
const backendOrigin = (process.env.BACKEND_ORIGIN ?? defaultBackendOrigin).replace(/\/+$/, "");

function isSocketPath(pathname: string) {
  return (
    pathname === "/socket.io" ||
    pathname.startsWith("/socket.io/") ||
    pathname === "/socketio" ||
    pathname.startsWith("/socketio/")
  );
}

export default function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;

  // Next's rewrite table cannot match the bare "/socket.io" handshake path
  // reliably when i18n routing is enabled. Proxy it explicitly before the
  // locale middleware so browser socket clients work in dev and production.
  if (isSocketPath(pathname)) {
    const backendPath = pathname.replace(/^\/socketio(?=\/|$)/, "/socket.io");
    return NextResponse.rewrite(new URL(`${backendPath}${search}`, backendOrigin));
  }

  return intlMiddleware(request);
}

export const config = {
  matcher: [
    // Keep next-intl away from API/static files, but explicitly include the
    // Socket.IO handshake paths so the proxy above can rewrite them.
    "/((?!api|trpc|_next|_vercel|.*\\..*).*)",
    "/socket.io/:path*",
    "/socketio/:path*",
  ],
};
