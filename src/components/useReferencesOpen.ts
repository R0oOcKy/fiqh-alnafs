import { useSyncExternalStore } from "react";
import { readText, storageKeys, writeText } from "@/lib/storage";

/**
 * Whether the references panels are open: one state for the whole site, kept
 * in this browser (owner's brief). Open by default, and open whenever storage
 * cannot be read.
 */
const listeners = new Set<() => void>();

function read(): boolean {
  return readText(storageKeys.referencesOpen) !== "0";
}

function subscribe(cb: () => void) {
  listeners.add(cb);
  const onStorage = (e: StorageEvent) => {
    if (e.key === storageKeys.referencesOpen) cb();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(cb);
    window.removeEventListener("storage", onStorage);
  };
}

export function setReferencesOpen(open: boolean): void {
  writeText(storageKeys.referencesOpen, open ? "1" : "0");
  listeners.forEach((l) => l());
}

export function useReferencesOpen(): boolean {
  return useSyncExternalStore(subscribe, read, () => true);
}
