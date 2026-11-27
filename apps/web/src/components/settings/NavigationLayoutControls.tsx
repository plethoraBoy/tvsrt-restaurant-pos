"use client";

import { useEffect } from "react";
import type { JSX } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Button, Select } from "@restaurant-pos/ui";
import {
  builderLabel,
  builderOptionLabel,
} from "@/components/settings/themeBuilderLabels";
import {
  MOBILE_NAV_MODES,
  NAV_LAYOUTS,
  NAV_SURFACES,
  useNavigationStore,
  type MobileNavMode,
  type NavLayout,
  type NavSurface,
} from "@/store/navigationStore";

export default function NavigationLayoutControls(): JSX.Element {
  const locale = useLocale();
  const t = useTranslations();

  const layout = useNavigationStore((state) => state.layout);
  const mobileMode = useNavigationStore((state) => state.mobileMode);
  const surface = useNavigationStore((state) => state.surface);
  const setLayout = useNavigationStore((state) => state.setLayout);
  const setMobileMode = useNavigationStore((state) => state.setMobileMode);
  const setSurface = useNavigationStore((state) => state.setSurface);
  const resetPersonal = useNavigationStore((state) => state.resetPersonal);
  const hydrate = useNavigationStore((state) => state.hydrate);

  useEffect(() => {
    hydrate();
  }, [hydrate]);

  const optionLabel = (value: string): string => {
    const text = builderOptionLabel(locale, value);
    return text === value ? t(value) : text;
  };

  const layoutOptions = NAV_LAYOUTS.map((value) => ({
    id: value,
    label: optionLabel(value),
  }));
  const mobileOptions = MOBILE_NAV_MODES.map((value) => ({
    id: value,
    label: optionLabel(value),
  }));
  const surfaceOptions = NAV_SURFACES.map((value) => ({
    id: value,
    label: optionLabel(value),
  }));

  return (
    <div className="theme-control-grid">
      <div className="theme-control-row">
        <Select
          label={builderLabel(locale, "navLayout")}
          options={layoutOptions}
          value={layout}
          onChange={(value) => setLayout(value as NavLayout)}
        />
      </div>
      <div className="theme-control-row">
        <Select
          label={builderLabel(locale, "mobileNavMode")}
          options={mobileOptions}
          value={mobileMode}
          onChange={(value) => setMobileMode(value as MobileNavMode)}
        />
      </div>
      <div className="theme-control-row">
        <Select
          label={builderLabel(locale, "navSurface")}
          options={surfaceOptions}
          value={surface}
          onChange={(value) => setSurface(value as NavSurface)}
        />
      </div>
      <div className="theme-control-row flex justify-end">
        <Button type="button" variant="tertiary" size="sm" onClick={resetPersonal}>
          {builderLabel(locale, "navResetPersonal")}
        </Button>
      </div>
    </div>
  );
}
