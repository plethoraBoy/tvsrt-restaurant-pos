"use client";

import type { ReactNode } from "react";

interface BusinessPageHeaderProps {
  title: string;
  subtitle?: string;
  actions?: ReactNode;
}

export function BusinessPageHeader({ title, subtitle, actions }: BusinessPageHeaderProps) {
  return (
    <div className="page-header">
      <div>
        <h1 className="page-title">{title}</h1>
        {subtitle ? <p className="mt-1 text-sm text-muted">{subtitle}</p> : null}
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
    </div>
  );
}
