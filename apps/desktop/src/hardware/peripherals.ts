import { resolveLocale, translate, type Locale } from "@restaurant-pos/shared";
import type { CustomerDisplayInput, DrawerInput } from "../shared/contract";
import { makeStatus, type HardwareOperationResult } from "./types";
import { aggregateStatus } from "./types";

/** Cash drawer adapter. A pulse writer can be injected for real hardware. */
export class CashDrawerAdapter {
  private locale: Locale;

  constructor(
    private readonly pulse?: (pulseMs: number) => Promise<void>,
    locale: Locale = "en"
  ) {
    this.locale = resolveLocale(locale);
  }

  setLocale(locale: Locale): void {
    this.locale = resolveLocale(locale);
  }

  status() {
    return makeStatus(
      "cash-drawer",
      "cash-drawer",
      this.pulse ? "ready" : "simulated",
      this.pulse ? undefined : translate(this.locale, "hardware.status.drawerStub")
    );
  }

  async open(input: DrawerInput): Promise<HardwareOperationResult> {
    try {
      if (this.pulse) await this.pulse(input.pulseMs);
      return {
        ok: true,
        status: aggregateStatus([this.status()]),
        detail: this.pulse
          ? translate(this.locale, "hardware.status.drawerPulse", { duration: input.pulseMs })
          : translate(this.locale, "hardware.status.drawerSimulated", { duration: input.pulseMs })
      };
    } catch (error) {
      const message = translate(this.locale, "hardware.status.drawerFailed");
      return {
        ok: false,
        status: aggregateStatus([makeStatus("cash-drawer", "cash-drawer", "error", message)]),
        detail: message
      };
    }
  }
}

/** Customer-facing display adapter with a deterministic in-memory fallback. */
export class CustomerDisplayAdapter {
  private lastMessage: string[] = [];
  private locale: Locale;

  constructor(
    private readonly writer?: (lines: string[]) => Promise<void>,
    locale: Locale = "en"
  ) {
    this.locale = resolveLocale(locale);
  }

  setLocale(locale: Locale): void {
    this.locale = resolveLocale(locale);
  }

  status() {
    return makeStatus(
      "customer-display",
      "customer-display",
      this.writer ? "ready" : "simulated",
      this.writer ? undefined : translate(this.locale, "hardware.status.customerDisplayStub")
    );
  }

  async show(input: CustomerDisplayInput): Promise<HardwareOperationResult> {
    try {
      const lines = input.lines.map((line) => line.slice(0, 80));
      if (this.writer) await this.writer(lines);
      else this.lastMessage = lines;
      return {
        ok: true,
        status: aggregateStatus([this.status()]),
        detail: this.writer
          ? undefined
          : translate(this.locale, "hardware.status.customerDisplayed", { message: this.lastMessage.join(" | ") })
      };
    } catch (error) {
      const message = translate(this.locale, "hardware.status.customerDisplayFailed");
      return {
        ok: false,
        status: aggregateStatus([makeStatus("customer-display", "customer-display", "error", message)]),
        detail: message
      };
    }
  }
}
