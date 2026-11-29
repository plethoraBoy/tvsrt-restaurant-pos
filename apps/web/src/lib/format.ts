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

export function useTime() {
  const format = useFormatter();
  return (value: string | Date) =>
    format.dateTime(new Date(value), {
      hour: "2-digit",
      minute: "2-digit",
    });
}

export function useDateTime() {
  const format = useFormatter();
  return (value: string | Date) =>
    format.dateTime(new Date(value), {
      dateStyle: "medium",
      timeStyle: "short",
    });
}
