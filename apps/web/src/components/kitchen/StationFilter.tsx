"use client";

import { Tabs, TabsList, TabsTrigger } from "@restaurant-pos/ui";
import { useTranslations } from "next-intl";
import { KITCHEN_STATIONS, type StationSelection } from "@/lib/kitchen/types";

interface StationFilterProps {
  value: StationSelection;
  onChange: (value: StationSelection) => void;
}

export default function StationFilter({ value, onChange }: StationFilterProps) {
  const t = useTranslations();

  return (
    <Tabs
      value={value}
      onValueChange={(next) => onChange(next as StationSelection)}
      variant="secondary"
      align="start"
      className="w-auto"
    >
      <TabsList
        label={t("kitchen.filters.stationLabel")}
        className="w-full"
        data-testid="kitchen-station-filter"
      >
        <TabsTrigger value="" data-testid="kitchen-station-all">
          {t("kitchen.all")}
        </TabsTrigger>
        {KITCHEN_STATIONS.map((station) => (
          <TabsTrigger
            key={station}
            value={station}
            data-testid={`kitchen-station-${station.toLowerCase()}`}
          >
            {t(`kitchen.stations.${station.toLowerCase()}`)}
          </TabsTrigger>
        ))}
      </TabsList>
    </Tabs>
  );
}
