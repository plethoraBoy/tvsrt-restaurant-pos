import type { HardwareStatusView } from "../shared/contract";

export type HardwareState = HardwareStatusView["overall"];
export type HardwareComponentKind = HardwareStatusView["components"][number]["kind"];

export interface HardwareOperationResult {
  ok: boolean;
  status: HardwareStatusView;
  detail?: string;
}

export interface HardwareStatusListener {
  (status: HardwareStatusView): void;
}

export function makeStatus(
  id: string,
  kind: HardwareComponentKind,
  state: HardwareState,
  message?: string,
  details?: unknown
): HardwareStatusView["components"][number] {
  return {
    id,
    kind,
    state,
    lastCheckedAt: new Date().toISOString(),
    ...(message ? { message } : {}),
    ...(details === undefined ? {} : { details })
  };
}

export function aggregateStatus(components: HardwareStatusView["components"]): HardwareStatusView {
  let overall: HardwareState = "ready";
  if (components.some((component) => component.state === "error")) overall = "error";
  else if (components.some((component) => component.state === "unavailable")) overall = "unavailable";
  else if (components.some((component) => component.state === "simulated")) overall = "simulated";
  return { overall, components };
}
