import { NextResponse } from "next/server";
import { getStatus } from "@/lib/server-control";
import { apiTesterWritesEnabled, checkDevControlAccess } from "../_lib/dev-control-access";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const access = checkDevControlAccess(request.headers);
  if (!access.allowed) {
    return NextResponse.json({ error: access.error }, { status: access.status });
  }
  return NextResponse.json({
    ...(await getStatus()),
    writesEnabled: apiTesterWritesEnabled(),
  });
}
