import React, { lazy, Suspense } from "react";

type Loader = () => Promise<{ default: React.ComponentType<any> }>;

interface DynamicOptions {
  ssr?: boolean;
  loading?: () => React.ReactNode;
}

export default function dynamic(loader: Loader, options: DynamicOptions = {}) {
  const Component = lazy(loader);
  const fallback = options.loading?.() ?? null;
  return function DynamicComponent(props: Record<string, unknown>) {
    return (
      <Suspense fallback={fallback}>
        <Component {...props} />
      </Suspense>
    );
  };
}
