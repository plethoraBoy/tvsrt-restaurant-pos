import { createUuid } from "@restaurant-pos/business-logic";
import type { PosCartSnapshot } from "@/store/cartStore";
import { createIndexedCollection, type IndexedCollection } from "@/lib/idb";

export const HELD_DRAFTS_DATABASE_NAME = "pos-held-drafts";
export const HELD_DRAFTS_STORE_NAME = "orders";
export const HELD_DRAFTS_DATABASE_VERSION = 1;

export type HeldDraftStatus = "held" | "active";

/** A durable, resumable POS order draft. The idempotency key never changes. */
export interface HeldOrderDraft {
  id: string;
  idempotencyKey: string;
  snapshot: PosCartSnapshot;
  status: HeldDraftStatus;
  createdAt: number;
  updatedAt: number;
}

export interface HeldDraftInput {
  snapshot: PosCartSnapshot;
  status?: HeldDraftStatus;
  idempotencyKey?: string;
}

export type HeldDraftPatch = Partial<Pick<HeldOrderDraft, "snapshot" | "status">>;

let collectionPromise: Promise<IndexedCollection<HeldOrderDraft>> | undefined;

function collection(): Promise<IndexedCollection<HeldOrderDraft>> {
  if (!collectionPromise) {
    collectionPromise = createIndexedCollection<HeldOrderDraft>({
      databaseName: HELD_DRAFTS_DATABASE_NAME,
      version: HELD_DRAFTS_DATABASE_VERSION,
      storeName: HELD_DRAFTS_STORE_NAME,
      keyPath: "id",
      indexes: [
        { name: "byStatus", keyPath: "status", options: { unique: false } },
        { name: "byCreatedAt", keyPath: "createdAt", options: { unique: false } },
      ],
    }).catch((error: unknown) => {
      collectionPromise = undefined;
      throw error;
    });
  }
  return collectionPromise;
}

/** Create a new held draft with a stable ID and a stable order idempotency key. */
export async function createHeldDraft(input: HeldDraftInput): Promise<HeldOrderDraft> {
  const now = Date.now();
  const draft: HeldOrderDraft = {
    id: createUuid(),
    idempotencyKey: input.idempotencyKey ?? createUuid(),
    snapshot: input.snapshot,
    status: input.status ?? "held",
    createdAt: now,
    updatedAt: now,
  };
  await (await collection()).put(draft);
  return { ...draft };
}

export async function getHeldDraft(id: string): Promise<HeldOrderDraft | undefined> {
  return (await collection()).get(id);
}

export async function listHeldDrafts(): Promise<HeldOrderDraft[]> {
  const drafts = await (await collection()).getAll();
  return drafts.sort((left, right) => right.createdAt - left.createdAt);
}

/** Update a draft in place so resuming and re-holding never changes its key. */
export async function updateHeldDraft(
  id: string,
  patch: HeldDraftPatch,
): Promise<HeldOrderDraft | undefined> {
  const current = await getHeldDraft(id);
  if (!current) return undefined;
  const updated: HeldOrderDraft = {
    ...current,
    ...patch,
    id: current.id,
    idempotencyKey: current.idempotencyKey,
    createdAt: current.createdAt,
    updatedAt: Date.now(),
  };
  await (await collection()).put(updated);
  return { ...updated };
}

export async function deleteHeldDraft(id: string): Promise<void> {
  await (await collection()).delete(id);
}

export async function clearHeldDrafts(): Promise<void> {
  await (await collection()).clear();
}

/** Close the underlying database; records remain durable and reload on next access. */
export async function closeHeldDraftStore(): Promise<void> {
  const current = collectionPromise;
  collectionPromise = undefined;
  if (!current) return;
  const store = await current.catch(() => undefined);
  store?.close();
}

/** Test helper: close and remove every held draft. */
export async function resetHeldDraftStoreForTests(): Promise<void> {
  await closeHeldDraftStore();
  await clearHeldDrafts();
}
