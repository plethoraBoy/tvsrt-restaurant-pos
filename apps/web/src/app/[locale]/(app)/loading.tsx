import { getTranslations } from "next-intl/server";

export default async function AppSegmentLoading() {
  const t = await getTranslations("common");

  return (
    <div
      className="mx-auto w-full max-w-[var(--layout-content-max-width)] space-y-5"
      role="status"
      aria-live="polite"
      aria-busy="true"
      aria-label={t("states.loading")}
    >
      <div className="space-y-2">
        <div className="h-7 w-48 max-w-full animate-pulse rounded-[var(--radius-md)] bg-surface motion-reduce:animate-none" />
        <div className="h-4 w-80 max-w-full animate-pulse rounded-[var(--radius-md)] bg-surface motion-reduce:animate-none" />
      </div>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <div
            key={i}
            className="h-28 animate-pulse rounded-[var(--radius-lg)] border border-line bg-surface motion-reduce:animate-none"
          />
        ))}
      </div>
      <div className="h-64 animate-pulse rounded-[var(--radius-lg)] border border-line bg-surface motion-reduce:animate-none" />
    </div>
  );
}
