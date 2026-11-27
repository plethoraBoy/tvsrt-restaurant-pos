import type { StationForm, StationRecord } from "./types";
import { toNumber, toText } from "./utils";

export const EMPTY_STATION_FORM: StationForm = {
  name: "",
  code: "",
  active: true,
  sortOrder: 0,
};

export function normalizeStation(data: unknown): StationRecord | null {
  if (typeof data !== "object" || data === null || Array.isArray(data)) return null;
  const record = data as Record<string, unknown>;
  const id = toText(record.id).trim();
  if (!id) return null;
  return {
    id,
    name: toText(record.name),
    code: toText(record.code),
    active: typeof record.active === "boolean" ? record.active : true,
    sortOrder: toNumber(record.sortOrder),
  };
}

export function sortStations(stations: StationRecord[]): StationRecord[] {
  return [...stations].sort(
    (left, right) => left.sortOrder - right.sortOrder || left.name.localeCompare(right.name),
  );
}

export function stationErrors(form: StationForm): Partial<Record<keyof StationForm, string>> {
  const errors: Partial<Record<keyof StationForm, string>> = {};
  if (!form.name.trim()) errors.name = "required";
  if (!form.code.trim()) errors.code = "required";
  return errors;
}

export function buildStationPayload(form: StationForm): StationForm {
  return {
    name: form.name.trim(),
    code: form.code.trim(),
    active: form.active,
    sortOrder: toNumber(form.sortOrder),
  };
}
