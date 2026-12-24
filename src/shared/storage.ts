import type { StorageItems } from './types';

/**
 * Thin typed wrapper over chrome.storage.sync — the single point where
 * extension data is read/written. The promise-based chrome.storage APIs
 * reject on `chrome.runtime.lastError`, so callers just await/catch.
 */

/** Reads every item in chrome.storage.sync. */
export async function readAll(): Promise<StorageItems> {
  return (await chrome.storage.sync.get(null)) as StorageItems;
}

/** Reads the given keys; missing keys are absent from the result. */
export async function read(keys: string[]): Promise<StorageItems> {
  return (await chrome.storage.sync.get(keys)) as StorageItems;
}

/** Writes (merges) the given items. */
export async function write(items: StorageItems): Promise<void> {
  await chrome.storage.sync.set(items);
}

/** Removes the given keys (no-op for keys that don't exist). */
export async function remove(keys: string | string[]): Promise<void> {
  await chrome.storage.sync.remove(keys);
}