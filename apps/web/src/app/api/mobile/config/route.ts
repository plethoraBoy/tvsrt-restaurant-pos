import { NextResponse } from "next/server";
import { absoluteApkUrl, MOBILE_APK_URL } from "@/lib/mobile-app";
import { resolveMobileNetwork } from "@/lib/mobile-network";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const config = await resolveMobileNetwork(request, (origin) =>
    absoluteApkUrl(MOBILE_APK_URL, origin),
  );

  return NextResponse.json(config, {
    headers: { "Cache-Control": "no-store, max-age=0" },
  });
}
