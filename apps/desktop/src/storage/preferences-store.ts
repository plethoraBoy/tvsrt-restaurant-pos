import { DEFAULT_APPEARANCE, DEFAULT_LOCALE } from "@restaurant-pos/configuration";
import { preferencesSchema, type PreferencesInput } from "../shared/contract";
import type { StoreData } from "./local-store";

interface PreferencesStoreLike {
  getSnapshot(): StoreData;
  update<T>(mutator: (data: StoreData) => T): T;
}

export class PreferencesStore {
  private listeners = new Set<(value: PreferencesInput) => void>();

  constructor(private readonly store: PreferencesStoreLike) {}

  get(): PreferencesInput {
    return { ...this.store.getSnapshot().preferences };
  }

  set(value: PreferencesInput): PreferencesInput {
    const parsed = preferencesSchema.safeParse(value);
    if (!parsed.success) return this.get();
    const next = parsed.data;
    this.store.update((data) => {
      data.preferences = { ...next };
    });
    const snapshot = this.get();
    for (const listener of this.listeners) listener(snapshot);
    return snapshot;
  }

  subscribe(listener: (value: PreferencesInput) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  defaults(): PreferencesInput {
    return { appearance: DEFAULT_APPEARANCE, locale: DEFAULT_LOCALE };
  }
}
