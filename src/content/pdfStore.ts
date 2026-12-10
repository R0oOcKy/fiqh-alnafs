/**
 * Where the Editor keeps uploaded PDFs (server only, Editor only).
 *
 * With the R2_* variables in .env.local the files go to a Cloudflare R2 bucket
 * and pages record the file's public URL; without them they stay in
 * content/maps/<map>/pdfs/ as before (tests, and anyone without a bucket).
 * The PDFs are too large for the Git repository (several GB), which is why
 * they moved out (owner, 2026-11-02).
 */
import { DeleteObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";

export interface PdfStore {
  /** uploads the file under `key` and returns its public URL; `as` is for files that are not a lecture's PDF */
  put(key: string, bytes: Uint8Array, downloadName: string, as?: PutAs): Promise<string>;
  /** deletes a file this store owns, given its public URL; other URLs are ignored */
  remove(url: string): Promise<void>;
  /** true when the URL points into this store */
  owns(url: string): boolean;
}

/**
 * How a file that is not a lecture's PDF is stored: the ZIPs of «تحميل الكل» keep one key and are
 * replaced in place, so they must not be cached for a year, and they download under an Arabic name.
 */
export interface PutAs {
  contentType: string;
  /** the name the browser saves the file under (any language); `downloadName` stays the plain-ASCII fallback */
  saveAs: string;
  cacheControl: string;
}

/** RFC 6266: an ASCII fallback name plus the real name, percent-encoded */
export function attachmentHeader(fallback: string, name: string): string {
  const star = encodeURIComponent(name).replace(/['()*]/g, (ch) => "%" + ch.charCodeAt(0).toString(16).toUpperCase());
  return `attachment; filename="${fallback.replace(/[^\x20-\x7e]|["\\]/g, "_")}"; filename*=UTF-8''${star}`;
}

export interface R2Config {
  accountId: string;
  accessKeyId: string;
  secretAccessKey: string;
  bucket: string;
  /** public base URL of the bucket, e.g. https://pub-xxxx.r2.dev */
  publicUrl: string;
}

const KEYS = ["R2_ACCOUNT_ID", "R2_ACCESS_KEY_ID", "R2_SECRET_ACCESS_KEY", "R2_BUCKET", "R2_PUBLIC_URL"] as const;

/** The R2 settings from the environment; null when none are set. A partial set is an error, so a typo never silently falls back to the repository. */
export function r2Config(env: Record<string, string | undefined> = process.env): R2Config | null {
  const present = KEYS.filter((k) => env[k]?.trim());
  if (!present.length) return null;
  const missing = KEYS.filter((k) => !env[k]?.trim());
  if (missing.length) throw new Error(`R2 is half configured in .env.local: missing ${missing.join(", ")}`);
  const publicUrl = env.R2_PUBLIC_URL!.trim().replace(/\/+$/, "");
  if (!/^https:\/\//.test(publicUrl)) throw new Error("R2_PUBLIC_URL must start with https://");
  return {
    accountId: env.R2_ACCOUNT_ID!.trim(),
    accessKeyId: env.R2_ACCESS_KEY_ID!.trim(),
    secretAccessKey: env.R2_SECRET_ACCESS_KEY!.trim(),
    bucket: env.R2_BUCKET!.trim(),
    publicUrl,
  };
}

export function r2Store(cfg: R2Config, client?: Pick<S3Client, "send">): PdfStore {
  const s3 =
    client ??
    new S3Client({
      region: "auto",
      endpoint: `https://${cfg.accountId}.r2.cloudflarestorage.com`,
      credentials: { accessKeyId: cfg.accessKeyId, secretAccessKey: cfg.secretAccessKey },
    });
  const base = cfg.publicUrl + "/";
  return {
    owns: (url) => url.startsWith(base),
    async put(key, bytes, downloadName, as) {
      await s3.send(
        new PutObjectCommand({
          Bucket: cfg.bucket,
          Key: key,
          Body: bytes,
          ContentType: as?.contentType ?? "application/pdf",
          ContentDisposition: as ? attachmentHeader(downloadName, as.saveAs) : `inline; filename="${downloadName}"`,
          // every PDF upload gets a new key, so the file at a URL never changes
          CacheControl: as?.cacheControl ?? "public, max-age=31536000, immutable",
        }),
      );
      return base + key.split("/").map(encodeURIComponent).join("/");
    },
    async remove(url) {
      if (!url.startsWith(base)) return;
      const key = url.slice(base.length).split("?")[0].split("/").map(decodeURIComponent).join("/");
      await s3.send(new DeleteObjectCommand({ Bucket: cfg.bucket, Key: key }));
    },
  };
}

/** The store to use now: R2 when configured, otherwise null (the repository folder). */
export function defaultPdfStore(): PdfStore | null {
  const cfg = r2Config();
  return cfg ? r2Store(cfg) : null;
}

/** A fresh key per upload: <map>/<id>.<kind>.<stamp>.pdf */
export function pdfKey(map: string, id: string, kind: string, now = Date.now()): string {
  return `${map}/${id}.${kind}.${now.toString(36)}.pdf`;
}

export const isUrl = (s: string | null | undefined): s is string => Boolean(s && /^https?:\/\//.test(s));
