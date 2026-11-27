"use client";

import type { ReactNode } from "react";

interface AdvancedPageHeaderProps {
  title: string;
  subtitle: string;
  actions?: ReactNode;
}

export default function AdvancedPageHeader({
  title,
  subtitle,
  actions,
}: AdvancedPageHeaderProps) {
  return (
    <div className="page-header">
      <div>
        <h1 className="page-title">{title}</h1>
        <p className="mt-1 text-sm text-muted">{subtitle}</p>
      </div>
      {actions ? <div className="toolbar">{actions}</div> : null}
    </div>
  );
}
