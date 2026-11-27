import { redirect } from "next/navigation";

/** Compatibility alias: the localized dashboard lives at the locale root. */
export default async function DashboardAlias({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  redirect(`/${locale}`);
}
