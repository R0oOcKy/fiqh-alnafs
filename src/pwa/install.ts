import { useSyncExternalStore } from "react";
import { readJson, storageKeys, writeJson } from "@/lib/storage";

/** Chrome's `beforeinstallprompt` event (not in lib.dom). */
interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>;
}

export interface InstallState {
  /** Chrome, Edge, Android: the browser offered to install and we can show its dialog */
  canPrompt: boolean;
  /** iPhone or iPad in Safari, where the person adds the site from the share sheet themselves */
  ios: boolean;
  /** Firefox on Android: no install event, the person installs from the browser's own ⋮ menu */
  menu: boolean;
  /** running as the installed app */
  standalone: boolean;
  /** the app was opened before on this device (standalone only) */
  ranBefore: boolean;
}

const SERVER: InstallState = { canPrompt: false, ios: false, menu: false, standalone: false, ranBefore: false };
let state: InstallState = SERVER;
let deferred: BeforeInstallPromptEvent | null = null;
const listeners = new Set<() => void>();
let started = false;

function set(patch: Partial<InstallState>) {
  state = { ...state, ...patch };
  listeners.forEach((l) => l());
}

function isStandalone(): boolean {
  return window.matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
}

function isIos(): boolean {
  const ua = navigator.userAgent;
  return /iPad|iPhone|iPod/.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
}

function isFirefoxAndroid(): boolean {
  const ua = navigator.userAgent;
  return /Android/.test(ua) && /Firefox\//.test(ua);
}

/** Starts listening once; safe to call from every subscriber. */
function start() {
  if (started || typeof window === "undefined") return;
  started = true;
  const standalone = isStandalone();
  const ranBefore = standalone && readJson<boolean>(storageKeys.appRan) === true;
  if (standalone) writeJson(storageKeys.appRan, true);
  set({ standalone, ranBefore, ios: isIos() && !standalone, menu: isFirefoxAndroid() && !standalone });
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    deferred = e as BeforeInstallPromptEvent;
    set({ canPrompt: true });
  });
  window.addEventListener("appinstalled", () => {
    deferred = null;
    set({ canPrompt: false, ios: false, menu: false, standalone: true });
  });
}

function subscribe(cb: () => void) {
  start();
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
}

/** The install affordance's state (SPEC §14.4). */
export function useInstall(): InstallState {
  return useSyncExternalStore(subscribe, () => state, () => SERVER);
}

/** Shows the browser's install dialog; the event is only good once. */
export async function promptInstall(): Promise<void> {
  const e = deferred;
  if (!e) return;
  deferred = null;
  set({ canPrompt: false });
  try {
    await e.prompt();
  } catch {
    /* the browser refused (already installed, or not a user gesture) */
  }
}
