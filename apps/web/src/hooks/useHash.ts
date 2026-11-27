"use client";

import { useSyncExternalStore } from "react";

const listeners = new Set<() => void>();
let currentHash = "";
let started = false;

function readHash() {
  return typeof window === "undefined" ? "" : window.location.hash.slice(1);
}

let scheduled = false;

function refresh() {
  const next = readHash();
  if (next === currentHash) return;
  currentHash = next;
  // Next.js reacts to history changes inside effects; deferring keeps our
  // store notification out of the insertion-effect phase.
  if (scheduled) return;
  scheduled = true;
  queueMicrotask(() => {
    scheduled = false;
    listeners.forEach((listener) => listener());
  });
}

function start() {
  if (started || typeof window === "undefined") return;
  started = true;
  currentHash = readHash();

  window.addEventListener("hashchange", refresh);
  window.addEventListener("popstate", refresh);

  // Next.js App Router navigates with history.pushState, which does not emit
  // hashchange/popstate. Wrap both methods so hash deep links stay in sync
  // whether the user arrives by full load or by clicking a sidebar link.
  const patch = (method: "pushState" | "replaceState") => {
    const original = window.history[method];
    window.history[method] = (data, unused, url) => {
      original.call(window.history, data, unused, url);
      refresh();
    };
  };
  patch("pushState");
  patch("replaceState");
}

function subscribe(listener: () => void) {
  start();
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Reads the URL hash as an external store so deep links never need an effect. */
export function useHash() {
  return useSyncExternalStore(subscribe, () => currentHash, () => "");
}

/** Updates the hash in place, keeping sidebar deep links and page tabs in sync. */
export function setHash(value: string) {
  if (typeof window === "undefined") return;
  const suffix = value ? `#${value}` : "";
  window.history.replaceState(
    window.history.state,
    "",
    `${window.location.pathname}${window.location.search}${suffix}`,
  );
  refresh();
}
