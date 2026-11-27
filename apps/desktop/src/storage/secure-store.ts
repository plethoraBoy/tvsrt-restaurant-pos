import fs from "node:fs";
import path from "node:path";
import type { TokenPair } from "@restaurant-pos/api-client";
import { authTokensSchema, type AuthTokensInput } from "../shared/contract";
import type { SafeStorageLike } from "../types/electron";
import { reportStorageFailure } from "./storage-errors";

/** Encrypts tokens with Electron safeStorage. Never exposes token values to the renderer. */
export class SecureStore {
  constructor(
    readonly filePath: string,
    private readonly safeStorage: SafeStorageLike,
    private readonly fileSystem: typeof fs = fs
  ) {}

  isAvailable(): boolean {
    try {
      return this.safeStorage.isEncryptionAvailable();
    } catch (error) {
      reportStorageFailure("secure", `available:${this.filePath}`, error);
      return false;
    }
  }

  setTokens(tokens: AuthTokensInput): boolean {
    if (!this.isAvailable()) return false;
    const parsed = authTokensSchema.safeParse(tokens);
    if (!parsed.success) {
      reportStorageFailure("secure", `validate:${this.filePath}`, parsed.error);
      return false;
    }
    try {
      const encrypted = this.safeStorage.encryptString(JSON.stringify(parsed.data));
      this.fileSystem.mkdirSync(path.dirname(this.filePath), { recursive: true });
      this.fileSystem.writeFileSync(this.filePath, new Uint8Array(encrypted), { mode: 0o600 });
      return true;
    } catch (error) {
      reportStorageFailure("secure", this.filePath, error);
      return false;
    }
  }

  getTokens(): TokenPair | null {
    if (!this.isAvailable()) return null;
    try {
      if (!this.fileSystem.existsSync(this.filePath)) return null;
      const encrypted = this.fileSystem.readFileSync(this.filePath);
      const decrypted = this.safeStorage.decryptString(encrypted);
      const parsed = authTokensSchema.safeParse(JSON.parse(decrypted));
      if (!parsed.success) return null;
      return {
        accessToken: parsed.data.accessToken,
        refreshToken: parsed.data.refreshToken,
        ...(parsed.data.expiresAt ? { expiresAt: parsed.data.expiresAt } : {})
      };
    } catch (error) {
      reportStorageFailure("secure", `read:${this.filePath}`, error);
      return null;
    }
  }

  hasTokens(): boolean {
    return this.getTokens() !== null;
  }

  clear(): boolean {
    try {
      if (this.fileSystem.existsSync(this.filePath)) this.fileSystem.unlinkSync(this.filePath);
      return true;
    } catch (error) {
      reportStorageFailure("secure", `delete:${this.filePath}`, error);
      return false;
    }
  }
}
