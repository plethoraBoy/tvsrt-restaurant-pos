import { NextResponse } from "next/server";
import { backendUrl } from "@/lib/server-control";
import { checkDevControlAccess } from "../_lib/dev-control-access";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Proxy the backend Swagger document so the API explorer can list every endpoint. */
export async function GET(request: Request) {
  const access = checkDevControlAccess(request.headers);
  if (!access.allowed) {
    return NextResponse.json({ error: access.error }, { status: access.status });
  }
  try {
    const response = await fetch(`${backendUrl}/docs-json`, {
      signal: AbortSignal.timeout(4000),
      cache: "no-store",
    });
    if (!response.ok) {
      return NextResponse.json(
        { error: `Swagger document unavailable (${response.status})` },
        { status: 503 },
      );
    }
    const document = (await response.json()) as { paths?: unknown; info?: unknown };
    return NextResponse.json({ paths: document.paths ?? {}, info: document.info ?? null });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Could not load the Swagger document." },
      { status: 503 },
    );
  }
}
