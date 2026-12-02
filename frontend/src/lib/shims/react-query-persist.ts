// No-op persistence shims for the offline query-cache persister packages.
// The app cache is in-memory; persistence across reloads is intentionally disabled.

export function createSyncStoragePersister(_options: {
  storage: any;
  key?: string;
  throttleTime?: number;
  serialize?: (data: any) => string;
  deserialize?: (data: string) => any;
}): any {
  return {
    persistClient: () => undefined,
    restoreClient: () => undefined,
    removeClient: () => undefined,
  };
}

export function persistQueryClient(_options: {
  queryClient: any;
  persister: any;
  maxAge?: number;
  buster?: string;
}): () => void {
  return () => undefined;
}

export function persistQueryClientSaveClient() {
  /* no-op */
}

export function persistQueryClientRestoreClient() {
  /* no-op */
}
