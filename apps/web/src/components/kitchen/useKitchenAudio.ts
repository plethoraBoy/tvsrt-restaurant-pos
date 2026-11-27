"use client";

import { useCallback, useEffect, useRef } from "react";

export type KitchenAlertKind = "new" | "delayed";

interface AudioContextConstructor {
  new (): AudioContext;
}

function getAudioContextConstructor(): AudioContextConstructor | null {
  if (typeof window === "undefined") return null;
  const audioWindow = window as Window & {
    webkitAudioContext?: AudioContextConstructor;
  };
  return window.AudioContext ?? audioWindow.webkitAudioContext ?? null;
}

function playTone(context: AudioContext, kind: KitchenAlertKind): void {
  if (context.state !== "running") return;

  const oscillator = context.createOscillator();
  const gain = context.createGain();
  const now = context.currentTime;

  oscillator.type = "sine";
  oscillator.frequency.setValueAtTime(kind === "delayed" ? 880 : 660, now);
  if (kind === "delayed") {
    oscillator.frequency.setValueAtTime(660, now + 0.12);
  }

  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(0.12, now + 0.02);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.25);

  oscillator.connect(gain);
  gain.connect(context.destination);
  oscillator.start(now);
  oscillator.stop(now + 0.26);
  oscillator.onended = () => {
    oscillator.disconnect();
    gain.disconnect();
  };
}

export function useKitchenAudio(enabled: boolean) {
  const contextRef = useRef<AudioContext | null>(null);
  const enabledRef = useRef(enabled);
  // Browsers block audio started without a user gesture. Creating an AudioContext
  // on page load produces a console warning, so wait for the first interaction
  // before constructing it; alerts before that point are silently skipped.
  const hasGestureRef = useRef(false);

  useEffect(() => {
    enabledRef.current = enabled;
  }, [enabled]);

  const ensureContext = useCallback(() => {
    if (contextRef.current) return contextRef.current;
    const ContextConstructor = getAudioContextConstructor();
    if (!ContextConstructor) return null;
    try {
      contextRef.current = new ContextConstructor();
      return contextRef.current;
    } catch {
      return null;
    }
  }, []);

  useEffect(() => {
    const resume = () => {
      hasGestureRef.current = true;
      const context = contextRef.current ?? ensureContext();
      if (context?.state === "suspended") {
        void context.resume().catch(() => undefined);
      }
    };
    window.addEventListener("pointerdown", resume);
    window.addEventListener("keydown", resume);
    return () => {
      window.removeEventListener("pointerdown", resume);
      window.removeEventListener("keydown", resume);
    };
  }, [ensureContext]);

  useEffect(
    () => () => {
      const context = contextRef.current;
      contextRef.current = null;
      if (context && context.state !== "closed") {
        void context.close().catch(() => undefined);
      }
    },
    [],
  );

  const playAlert = useCallback(
    (kind: KitchenAlertKind) => {
      if (!enabledRef.current || !hasGestureRef.current) return;
      const context = ensureContext();
      if (!context) return;

      if (context.state === "suspended") {
        void context.resume().then(() => playTone(context, kind)).catch(() => undefined);
        return;
      }
      playTone(context, kind);
    },
    [ensureContext],
  );

  return { playAlert };
}
