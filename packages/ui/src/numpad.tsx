"use client";

import { Delete } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "./cn";

export interface NumpadProps {
  value: string;
  onChange: (value: string) => void;
  onDone?: () => void;
  /** Optional quick values rendered above the keypad. */
  quickValues?: readonly { label: ReactNode; value: string }[];
  label?: string;
  className?: string;
}

/**
 * Touch-first numeric entry. Every key is a real button with an accessible
 * name and a 44px target; the token-driven CSS raises it to 48px in touch mode.
 */
export function Numpad({
  value,
  onChange,
  onDone,
  quickValues = [],
  label = "Number pad",
  className,
}: NumpadProps) {
  const press = (key: string) => {
    if (key === "backspace") {
      onChange(value.slice(0, -1));
      return;
    }
    if (key === "00") {
      onChange(`${value}00`);
      return;
    }
    onChange(`${value}${key}`);
  };

  return (
    <div className={cn("ui-numpad", className)} role="group" aria-label={label}>
      {quickValues.length > 0 ? (
        <div className="ui-numpad__quick">
          {quickValues.map((quick) => (
            <button
              key={String(quick.value)}
              type="button"
              className="ui-numpad__quick-key"
              onClick={() => onChange(quick.value)}
              aria-label={`Set ${String(quick.label)}`}
            >
              {quick.label}
            </button>
          ))}
        </div>
      ) : null}
      <div className="ui-numpad__grid">
        {["1", "2", "3", "4", "5", "6", "7", "8", "9", "00", "0", "backspace"].map((key) => (
          <button
            key={key}
            type="button"
            className="ui-numpad__key"
            onClick={() => press(key)}
            aria-label={key === "backspace" ? "Delete last digit" : key}
          >
            {key === "backspace" ? <Delete size={18} aria-hidden /> : key}
          </button>
        ))}
      </div>
      {onDone ? (
        <button type="button" className="ui-numpad__done" onClick={onDone}>
          Done
        </button>
      ) : null}
    </div>
  );
}
