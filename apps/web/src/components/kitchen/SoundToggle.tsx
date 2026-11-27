"use client";

import { Volume2, VolumeX } from "lucide-react";
import { Button } from "@restaurant-pos/ui";
import { useTranslations } from "next-intl";

interface SoundToggleProps {
  muted: boolean;
  onToggle: () => void;
}

export default function SoundToggle({ muted, onToggle }: SoundToggleProps) {
  const t = useTranslations();
  const label = muted ? t("kitchen.alerts.unmute") : t("kitchen.alerts.mute");

  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      onClick={onToggle}
      aria-pressed={!muted}
      aria-label={label}
      title={label}
      className="h-9 gap-2 px-3 text-xs"
      data-testid="kitchen-sound-toggle"
    >
      {muted ? (
        <VolumeX size={14} aria-hidden="true" />
      ) : (
        <Volume2 size={14} aria-hidden="true" />
      )}
      <span>{label}</span>
    </Button>
  );
}
