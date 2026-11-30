import React, { useCallback, useMemo, useSyncExternalStore } from "react";

type Listener = () => void;

const listeners = new Set<Listener>();
let currentPath = normalise(window.location.pathname);
let currentSearch = window.location.search;

function normalise(path: string): string {
  const withoutLocale = path.replace(/^\/(en|ta)(?=\/|$)/, "");
  return withoutLocale || "/";
}

function emit() {
  for (const listener of listeners) listener();
}

function navigate(to: string, replace = false) {
  const url = new URL(to, window.location.origin);
  if (url.origin !== window.location.origin) {
    window.location.assign(url.href);
    return;
  }
  if (replace) window.history.replaceState({}, "", url.pathname + url.search + url.hash);
  else window.history.pushState({}, "", url.pathname + url.search + url.hash);
  currentPath = normalise(url.pathname);
  currentSearch = url.search;
  emit();
  window.scrollTo(0, 0);
}

window.addEventListener("popstate", () => {
  currentPath = normalise(window.location.pathname);
  currentSearch = window.location.search;
  emit();
});

function subscribe(listener: Listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function usePathname(): string {
  return useSyncExternalStore(subscribe, () => currentPath, () => "/");
}

export function useSearchParams(): URLSearchParams {
  const search = useSyncExternalStore(subscribe, () => currentSearch, () => "");
  return useMemo(() => new URLSearchParams(search), [search]);
}

export function useParams<T extends Record<string, string> = Record<string, string>>(): T {
  return {} as T;
}

export function useRouter() {
  return useMemo(
    () => ({
      push: (to: string) => navigate(to),
      replace: (to: string) => navigate(to, true),
      back: () => window.history.back(),
      forward: () => window.history.forward(),
      refresh: () => emit(),
      prefetch: (_to: string) => {},
    }),
    [],
  );
}

export function redirect(to: string): never {
  navigate(to, true);
  throw new Error(`NEXT_REDIRECT:${to}`);
}

export function notFound(): never {
  navigate("/", true);
  throw new Error("NEXT_NOT_FOUND");
}

interface LinkProps extends React.AnchorHTMLAttributes<HTMLAnchorElement> {
  href: string;
  prefetch?: boolean;
}

export function Link({ href, onClick, children, ...rest }: LinkProps) {
  const handleClick = useCallback(
    (event: React.MouseEvent<HTMLAnchorElement>) => {
      onClick?.(event);
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const target = rest.target;
      if (target && target !== "_self") return;
      if (href.startsWith("http") || href.startsWith("mailto:") || href.startsWith("tel:")) return;
      event.preventDefault();
      navigate(href);
    },
    [href, onClick, rest.target],
  );
  return (
    <a href={href} onClick={handleClick} {...rest}>
      {children}
    </a>
  );
}

export default { Link, useRouter, usePathname, useSearchParams, redirect, notFound };
