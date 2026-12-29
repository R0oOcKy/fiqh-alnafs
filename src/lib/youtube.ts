/** Extracts the YouTube video id from watch/short/embed URLs. */
export function youtubeId(url: string | null | undefined): string | null {
  if (!url) return null;
  try {
    const u = new URL(url);
    if (u.hostname === "youtu.be") return u.pathname.slice(1) || null;
    if (u.hostname.endsWith("youtube.com") || u.hostname.endsWith("youtube-nocookie.com")) {
      const v = u.searchParams.get("v");
      if (v) return v;
      const m = u.pathname.match(/\/(embed|shorts|live)\/([^/?]+)/);
      if (m) return m[2];
    }
  } catch {
    return null;
  }
  return null;
}

export const YOUTUBE_EMBED_ORIGIN = "https://www.youtube-nocookie.com";

export function youtubeEmbedUrl(id: string): string {
  return `${YOUTUBE_EMBED_ORIGIN}/embed/${id}`;
}

/** YouTube's player state for a video that played to its end */
export const PLAYER_ENDED = 0;

/**
 * What an embedded player reports through postMessage once it is told we are
 * listening (`enablejsapi=1`): its state and how far it has played. Anything
 * else (other frames, other messages) gives null.
 */
export function playerReport(data: unknown): { state?: number; time?: number; duration?: number } | null {
  let msg: unknown = data;
  if (typeof data === "string") {
    try {
      msg = JSON.parse(data);
    } catch {
      return null;
    }
  }
  if (!msg || typeof msg !== "object") return null;
  const { event, info } = msg as { event?: unknown; info?: unknown };
  if (event === "onStateChange" && typeof info === "number") return { state: info };
  if ((event === "infoDelivery" || event === "initialDelivery") && info && typeof info === "object") {
    const i = info as Record<string, unknown>;
    const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : undefined);
    const out = { state: num(i.playerState), time: num(i.currentTime), duration: num(i.duration) };
    return out.state == null && out.time == null && out.duration == null ? null : out;
  }
  return null;
}

/**
 * The embedded player's error, if the message is one: YouTube sends `onError` with a code when the video cannot
 * play there (2 bad id, 5 player error, 100 removed or private, 101/150 not allowed to be embedded).
 */
export function playerError(data: unknown): number | null {
  let msg: unknown = data;
  if (typeof data === "string") {
    try {
      msg = JSON.parse(data);
    } catch {
      return null;
    }
  }
  if (!msg || typeof msg !== "object") return null;
  const { event, info } = msg as { event?: unknown; info?: unknown };
  return event === "onError" && typeof info === "number" ? info : null;
}

/** a lecture counts as watched once it ends, or once all but its last few percent have played */
export function watchedToEnd(r: { state?: number; time?: number; duration?: number }, share = 0.97): boolean {
  if (r.state === PLAYER_ENDED) return true;
  return r.time != null && r.duration != null && r.duration > 0 && r.time >= r.duration * share;
}

/** the `start` for the player: a few seconds before where the visitor stopped, so the sentence is heard whole */
export function resumeStart(saved: unknown): number {
  return typeof saved === "number" && Number.isFinite(saved) && saved > 5 ? Math.floor(saved) - 5 : 0;
}
