import fs from "node:fs";
import path from "node:path";
import { z } from "zod";
import { DEFAULT_APPEARANCE, DEFAULT_LOCALE } from "@restaurant-pos/configuration";
import {
  preferencesSchema,
  scannerConfigSchema,
  serializedOfflineOperationSchema,
  type PreferencesInput,
  type ScannerConfigInput,
  type SerializedOfflineOperation
} from "../shared/contract";
import { reportStorageFailure } from "./storage-errors";

const storeDataInputSchema = z.object({
  version: z.number().int().optional(),
  preferences: preferencesSchema.optional(),
  cache: z.record(z.string(), z.unknown()).optional(),
  queue: z.array(serializedOfflineOperationSchema).optional(),
  scanner: scannerConfigSchema.optional()
});

export interface StoreData {
  version: 1;
  preferences: PreferencesInput;
  cache: Record<string, unknown>;
  queue: SerializedOfflineOperation[];
  scanner: ScannerConfigInput;
}

const defaultPreferences: PreferencesInput = {
  appearance: DEFAULT_APPEARANCE,
  locale: DEFAULT_LOCALE
};

const defaultScanner: ScannerConfigInput = {
  enabled: false,
  minLength: 3,
  maxLength: 128,
  interKeyDelayMs: 200
};

export function createDefaultStoreData(): StoreData {
  return {
    version: 1,
    preferences: { ...defaultPreferences },
    cache: {},
    queue: [],
    scanner: { ...defaultScanner }
  };
}

const defaults = createDefaultStoreData;

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

/** Non-secret JSON state. Secrets always go through SecureStore instead. */
export class LocalStore {
  private data: StoreData;

  constructor(readonly filePath: string, private readonly fileSystem: typeof fs = fs) {
    this.data = this.read();
  }

  private read(): StoreData {
    try {
      if (!this.fileSystem.existsSync(this.filePath)) return defaults();
      const content = this.fileSystem.readFileSync(this.filePath, "utf8");
      const parsed = storeDataInputSchema.safeParse(JSON.parse(content));
      if (!parsed.success) return defaults();
      return {
        version: 1,
        preferences: parsed.data.preferences ?? { ...defaultPreferences },
        cache: parsed.data.cache ?? {},
        queue: parsed.data.queue ?? [],
        scanner: parsed.data.scanner ?? { ...defaultScanner }
      };
    } catch (error) {
      reportStorageFailure("local", `read:${this.filePath}`, error);
      return defaults();
    }
  }

  getSnapshot(): StoreData {
    return clone(this.data);
  }

  update<T>(mutator: (data: StoreData) => T): T {
    const result = mutator(this.data);
    this.write();
    return result;
  }

  private write(): void {
    const directory = path.dirname(this.filePath);
    const temporary = `${this.filePath}.tmp`;
    try {
      this.fileSystem.mkdirSync(directory, { recursive: true });
      this.fileSystem.writeFileSync(temporary, JSON.stringify(this.data, null, 2), { mode: 0o600 });
      try {
        this.fileSystem.renameSync(temporary, this.filePath);
      } catch {
        this.fileSystem.writeFileSync(this.filePath, JSON.stringify(this.data, null, 2), { mode: 0o600 });
        this.fileSystem.unlinkSync(temporary);
      }
    } catch (error) {
      // Persistence failures must never take down the app or drop queued work;
      // in-memory state remains valid and the failure is reported to the shell.
      reportStorageFailure("local", this.filePath, error);
    }
  }
}
