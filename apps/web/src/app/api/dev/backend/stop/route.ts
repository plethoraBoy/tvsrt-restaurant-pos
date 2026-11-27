import { NextResponse } from "next/server";
import { stopBackend } from "@/lib/server-control";
import { checkDevControlAccess } from "../_lib/dev-control-access";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const access = checkDevControlAccess(request.headers);
  if (!access.allowed) {
    return NextResponse.json({ error: access.error }, { status: access.status });
  }
  const result = await stopBackend();
  return NextResponse.json(result, { status: result.success ? 200 : 400 });
}
