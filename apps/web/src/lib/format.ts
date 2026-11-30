import { useFormatter, useLocale } from "next-intl";

/**
 * Indian digit grouping (1,84,250.00) for every money figure. `next-intl`'s
 * generic `en` locale groups in western threes, which reads wrong on invoices.
 */
export function useMoney() {
  const locale = useLocale();
  const numberFormat = new Intl.NumberFormat(locale.startsWith("ta") ? "ta-IN" : "en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return (value: number) => numberFormat.format(Number(value || 0));
}

function safeDate(value: string | Date | null | undefined): Date | null {
  if (value === null || value === undefined || value === "") return null;
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

export function useTime() {
  const format = useFormatter();
  return (value: string | Date | null | undefined) => {
    const date = safeDate(value);
    return date ? format.dateTime(date, { hour: "2-digit", minute: "2-digit" }) : "—";
  };
}

export function useDateTime() {
  const format = useFormatter();
  return (value: string | Date | null | undefined) => {
    const date = safeDate(value);
    return date ? format.dateTime(date, { dateStyle: "medium", timeStyle: "short" }) : "—";
  };
}
