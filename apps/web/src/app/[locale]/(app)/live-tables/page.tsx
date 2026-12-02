import { redirect } from "next/navigation";

/**
 * Compatibility alias: the live floor screen lives at `/tables/live`.
 *
 * This route previously rendered a second implementation backed by
 * `lib/live-tables/sample-data`, so it showed fabricated tables and orders
 * while the real screen read the API. Nothing linked to it. Keeping the redirect
 * means an old bookmark still lands on the working screen.
 */
export default async function LiveTablesAlias({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  redirect(`/${locale}/tables/live`);
}
