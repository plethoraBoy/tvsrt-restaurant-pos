/**
 * Tiny typed wrapper around the browser IndexedDB API.
 *
 * The queue only needs one object store with string keys, so this deliberately
 * stays smaller than a general-purpose IDB library and adds no runtime deps.
 */

export interface IndexedCollection<T> {
  getAll(): Promise<T[]>;
  get(key: string): Promise<T | undefined>;
  put(value: T): Promise<void>;
  delete(key: string): Promise<void>;
  clear(): Promise<void>;
  close(): void;
}

export interface IndexedCollectionOptions {
  databaseName: string;
  version: number;
  storeName: string;
  keyPath?: string;
  indexes?: ReadonlyArray<{
    name: string;
    keyPath: string;
    options?: IDBIndexParameters;
  }>;
}

function errorMessage(error: unknown, fallback: string): string {
  if (error instanceof Error && error.message) return error.message;
  return fallback;
}

function requestError(request: { error: DOMException | null }, fallback: string): Error {
  return new Error(errorMessage(request.error, fallback));
}

export function openIndexedDatabase(options: IndexedCollectionOptions): Promise<IDBDatabase> {
  if (typeof indexedDB === "undefined") {
    return Promise.reject(new Error("IndexedDB is unavailable in this environment"));
  }

  return new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(options.databaseName, options.version);

    request.onupgradeneeded = () => {
      const database = request.result;
      const existing = database.objectStoreNames.contains(options.storeName);
      const store = existing
        ? request.transaction?.objectStore(options.storeName)
        : database.createObjectStore(options.storeName, { keyPath: options.keyPath ?? "id" });

      if (!store) return;
      for (const index of options.indexes ?? []) {
        if (!store.indexNames.contains(index.name)) {
          store.createIndex(index.name, index.keyPath, index.options);
        }
      }
    };

    request.onsuccess = () => {
      const database = request.result;
      database.onversionchange = () => database.close();
      resolve(database);
    };
    request.onerror = () => reject(requestError(request, "Failed to open IndexedDB"));
    request.onblocked = () => reject(new Error("IndexedDB upgrade is blocked by another tab"));
  });
}

/** Open (once) and return a small CRUD facade for a single object store. */
export function createIndexedCollection<T>(
  options: IndexedCollectionOptions,
): Promise<IndexedCollection<T>> {
  let databasePromise: Promise<IDBDatabase> | undefined;

  const database = (): Promise<IDBDatabase> => {
    if (!databasePromise) {
      databasePromise = openIndexedDatabase(options).catch((error: unknown) => {
        databasePromise = undefined;
        throw error;
      });
    }
    return databasePromise;
  };

  const read = async <TResult>(
    fallback: string,
    createRequest: (store: IDBObjectStore) => IDBRequest<TResult>,
  ): Promise<TResult> => {
    const db = await database();
    return new Promise<TResult>((resolve, reject) => {
      const transaction = db.transaction(options.storeName, "readonly");
      const request = createRequest(transaction.objectStore(options.storeName));
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(requestError(request, fallback));
      transaction.onabort = () =>
        reject(new Error(errorMessage(transaction.error, "IndexedDB read was aborted")));
    });
  };

  const write = async (
    fallback: string,
    apply: (store: IDBObjectStore) => void,
  ): Promise<void> => {
    const db = await database();
    return new Promise<void>((resolve, reject) => {
      const transaction = db.transaction(options.storeName, "readwrite");
      transaction.oncomplete = () => resolve();
      transaction.onabort = () =>
        reject(new Error(errorMessage(transaction.error, fallback)));
      transaction.onerror = () =>
        reject(new Error(errorMessage(transaction.error, fallback)));
      apply(transaction.objectStore(options.storeName));
    });
  };

  return Promise.resolve({
    getAll: () => read("Failed to read the IndexedDB queue", (store) => store.getAll() as IDBRequest<T[]>),
    get: (key) => read("Failed to read the IndexedDB queue", (store) => store.get(key) as IDBRequest<T | undefined>),
    put: (value) => write("Failed to write the IndexedDB queue", (store) => {
      store.put(value);
    }),
    delete: (key) => write("Failed to delete from the IndexedDB queue", (store) => {
      store.delete(key);
    }),
    clear: () => write("Failed to clear the IndexedDB queue", (store) => {
      store.clear();
    }),
    close: () => {
      void database().then(
        (db) => db.close(),
        () => undefined,
      );
      databasePromise = undefined;
    },
  });
}
