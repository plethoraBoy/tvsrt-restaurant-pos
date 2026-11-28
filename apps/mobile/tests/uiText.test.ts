import { customerSchema, loginSchema } from "@restaurant-pos/validation";
import { describe, expect, it } from "vitest";
import { translate } from "@/lib/i18n";
import { translateKnownMessage } from "@/lib/messages";

const NAV_KEYS = [
  "nav.dashboard",
  "nav.pos",
  "nav.orders",
  "nav.kitchen",
  "nav.menu",
  "nav.tables",
  "nav.inventory",
  "nav.customers",
  "nav.staff",
  "nav.settings",
  "app.shell.more",
  "app.shell.notifications",
] as const;

const MOBILE_KEYS = [
  "mobile.connect.qrCaptured",
  "mobile.connect.qrUnreadable",
  "mobile.connect.invalidAddress",
  "mobile.connect.step",
  "mobile.connect.title",
  "mobile.connect.subtitle",
  "mobile.connect.cameraOff",
  "mobile.connect.cameraUnavailable",
  "mobile.connect.enableCamera",
  "mobile.connect.serverAddress",
  "mobile.connect.serverAddressPlaceholder",
  "mobile.connect.savedAs",
  "mobile.connect.pairingToken",
  "mobile.connect.pairingTokenPlaceholder",
  "mobile.connect.pairingTokenHint",
  "mobile.connect.connect",
  "mobile.connect.mdnsNote",
  "mobile.login.signedIn",
  "mobile.login.step",
  "mobile.login.title",
  "mobile.login.noServer",
  "mobile.login.recentUsers",
  "mobile.login.username",
  "mobile.login.usernamePlaceholder",
  "mobile.login.pin",
  "mobile.login.pinLength",
  "mobile.login.noPin",
  "mobile.login.keypad",
  "mobile.login.signIn",
  "mobile.shell.loading",
  "mobile.shell.fallbackTitle",
  "mobile.shell.notConnected",
  "mobile.shell.signInAgain",
  "mobile.shell.noScreens.title",
  "mobile.shell.noScreens.description",
  "mobile.shell.titles.pos",
  "mobile.shell.titles.cart",
  "mobile.shell.titles.checkout",
  "mobile.shell.tabs.profile.label",
] as const;

const LOCALIZED_UI_KEYS = [
  ...NAV_KEYS,
  "common.states.offline",
  "common.states.online",
  "notifications.orderCreated",
  "notifications.syncComplete",
  "notifications.syncFailed",
  "validation.name.required",
  "validation.phone.invalid",
  "receipt.labels.grandTotal",
  "receipt.labels.thankYou",
  "a11y.close",
  "a11y.people",
  "offline.pending",
] as const;

describe("mobile UI text", () => {
  it("renders navigation labels from the shared catalog", () => {
    expect(translate("en", "nav.dashboard")).toBe("Dashboard");
    expect(translate("ta", "nav.dashboard")).toBe("டாஷ்போர்டு");
    expect(translate("en", "nav.pos")).toBe("POS Terminal");
    expect(translate("ta", "nav.pos")).toBe("POS முனையம்");
    expect(translate("en", "nav.orders")).toBe("Orders");
    expect(translate("ta", "nav.orders")).toBe("ஆர்டர்கள்");
  });

  it("localizes form validation messages", () => {
    const login = loginSchema.safeParse({ email: "", password: "short" });
    expect(login.success).toBe(false);
    if (!login.success) {
      expect(login.error.issues.map((issue) => issue.message)).toContain(
        "validation.password.min",
      );
      expect(
        translateKnownMessage("en", "validation.password.min", "auth.invalid"),
      ).toBe("Password must be at least 8 characters");
      expect(
        translateKnownMessage("ta", "validation.password.min", "auth.invalid"),
      ).toBe("கடவுச்சொல் குறைந்தது 8 எழுத்துகளாக இருக்க வேண்டும்");
    }

    const customer = customerSchema.safeParse({ name: "A", phone: "abc" });
    expect(customer.success).toBe(false);
    if (!customer.success) {
      const key = customer.error.issues[0]?.message;
      expect(key).toBe("validation.phone.invalid");
      expect(
        translateKnownMessage("ta", key, "validation.phone.invalid"),
      ).toBe("செல்லுபடியாகும் தொலைபேசி எண்ணை உள்ளிடவும்");
    }
  });

  it("renders receipt labels from shared keys in both locales", () => {
    expect(translate("en", "receipt.labels.grandTotal")).toBe("Grand total");
    expect(translate("ta", "receipt.labels.grandTotal")).toBe("இறுதித் தொகை");
    expect(translate("en", "receipt.labels.thankYou")).toBe("Thank you for dining with us");
    expect(translate("ta", "receipt.labels.thankYou")).toBe("எங்களுடன் உணவருந்தியதற்கு நன்றி");
  });

  it("has no raw English leakage in the Tamil UI keys used by mobile", () => {
    for (const key of LOCALIZED_UI_KEYS) {
      const en = translate("en", key);
      const ta = translate("ta", key);
      expect(ta, `${key} should be localized`).not.toBe(en);
      expect(ta, `${key} should not be empty`).not.toBe(key);
    }
  });

  it("ships every mobile onboarding and shell key in both catalogs", () => {
    for (const key of MOBILE_KEYS) {
      const en = translate("en", key);
      const ta = translate("ta", key);
      expect(en, `${key} should exist in English`).not.toBe(key);
      expect(ta, `${key} should exist in Tamil`).not.toBe(key);
      expect(ta, `${key} should differ from English`).not.toBe(en);
    }
  });
});
