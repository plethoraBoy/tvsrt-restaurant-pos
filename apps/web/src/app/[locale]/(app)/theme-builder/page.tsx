import { redirect } from "next/navigation";

/** Compatibility alias: the unified workspace lives at `/theme-designer`. */
export default async function ThemeBuilderAlias({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  redirect(`/${locale}/theme-designer`);
}
