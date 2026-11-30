import React from "react";
import { createRoot } from "react-dom/client";
import { installBridge } from "./bridge";
import "../../web/src/app/globals.css";

// The shared web modules capture the desktop bridge at import time, so the
// bridge must exist before any of them is loaded.
installBridge();

void (async () => {
  const [{ isLocale, resolveLocale }, { default: LocaleProvider }, { AppRouter }] = await Promise.all([
    import("@restaurant-pos/shared"),
    import("../../web/src/components/providers/LocaleProvider"),
    import("./router"),
  ]);
  const stored = window.localStorage.getItem("pos.locale");
  const initialLocale = isLocale(stored) ? stored : resolveLocale(navigator.language, "en");
  document.documentElement.lang = initialLocale;
  document.body.classList.add("app-shell");

  createRoot(document.getElementById("root")!).render(
    <React.StrictMode>
      <LocaleProvider initialLocale={initialLocale}>
        <AppRouter />
      </LocaleProvider>
    </React.StrictMode>,
  );
})();
