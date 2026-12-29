/**
 * localStorage behind try/catch (SPEC §7.5): private windows and blocked
 * storage must never break the page. Every function reports whether the
 * storage actually worked.
 */
export function readText(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function writeText(key: string, value: string): boolean {
  try {
    window.localStorage.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}

export function readJson<T>(key: string): T | null {
  const raw = readText(key);
  if (raw == null) return null;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

export function writeJson(key: string, value: unknown): boolean {
  return writeText(key, JSON.stringify(value));
}

export const storageKeys = {
  view: (map: string) => `cmm:view:${map}`,
  prefs: (map: string) => `cmm:prefs:${map}`,
  notes: (map: string, page: string) => `cmm:notes:${map}:${page}`,
  progress: (map: string) => `cmm:progress:${map}`,
  // the installable app (SPEC §14): visits on this device, the install offer shown, the app opened before
  visits: "cmm:visits",
  installOffered: "cmm:install-offered",
  /** the phone's «ثبّت التطبيق» pill at the top, hidden by its × */
  installPillHidden: "cmm:install-pill-hidden",
  appRan: "cmm:app-ran",
  /** the references panel on pages: "1" open (the default), "0" closed, one state for the whole site */
  referencesOpen: "cmm:references-open",
  /** the feedback form: when this browser sent (ms timestamps), for the five-a-day limit */
  feedbackSent: "cmm:feedback-sent",
  /** where each video was stopped: { [youtube id]: seconds }, on this device only */
  videoAt: "cmm:video-at",
  /** where lecture videos play from on this device: "youtube" (the default) or "own" (our cloud copy) */
  videoSource: "cmm:video-source",
};

/** sessionStorage, same guards: what lasts for this visit only (the view, the draw-in). */
export function readSessionJson<T>(key: string): T | null {
  try {
    const raw = window.sessionStorage.getItem(key);
    return raw == null ? null : (JSON.parse(raw) as T);
  } catch {
    return null;
  }
}

export function writeSessionJson(key: string, value: unknown): boolean {
  try {
    window.sessionStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}
