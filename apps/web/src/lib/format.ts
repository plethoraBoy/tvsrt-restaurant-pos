import { useFormatter } from "next-intl";

export function useMoney() {
  const format = useFormatter();
  return (value: number) =>
    format.number(Number(value || 0), {
      style: "currency",
      currency: "INR",
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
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
