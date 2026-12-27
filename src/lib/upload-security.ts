export type DetectedUploadKind = "png" | "jpeg" | "webp" | "pdf";

export interface DetectedFileType {
  kind: DetectedUploadKind;
  mimeType: string;
  extension: string;
}

export const MAX_UPLOAD_BYTES = 8 * 1024 * 1024; // 8 MB

const SIGNATURES: ReadonlyArray<{
  kind: DetectedUploadKind;
  mimeType: string;
  extension: string;
  matches: (bytes: Uint8Array) => boolean;
}> = [
  {
    kind: "png",
    mimeType: "image/png",
    extension: "png",
    // 89 50 4E 47 0D 0A 1A 0A
    matches: (b) =>
      b.length >= 8 &&
      b[0] === 0x89 &&
      b[1] === 0x50 &&
      b[2] === 0x4e &&
      b[3] === 0x47 &&
      b[4] === 0x0d &&
      b[5] === 0x0a &&
      b[6] === 0x1a &&
      b[7] === 0x0a,
  },
  {
    kind: "jpeg",
    mimeType: "image/jpeg",
    extension: "jpg",
    // FF D8 FF
    matches: (b) => b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff,
  },
  {
    kind: "webp",
    mimeType: "image/webp",
    extension: "webp",
    // "RIFF" ???? "WEBP"
    matches: (b) =>
      b.length >= 12 &&
      b[0] === 0x52 &&
      b[1] === 0x49 &&
      b[2] === 0x46 &&
      b[3] === 0x46 &&
      b[8] === 0x57 &&
      b[9] === 0x45 &&
      b[10] === 0x42 &&
      b[11] === 0x50,
  },
  {
    kind: "pdf",
    mimeType: "application/pdf",
    extension: "pdf",
    // "%PDF-"
    matches: (b) =>
      b.length >= 5 &&
      b[0] === 0x25 &&
      b[1] === 0x50 &&
      b[2] === 0x44 &&
      b[3] === 0x46 &&
      b[4] === 0x2d,
  },
];

/**
 * Inspects binary magic bytes rather than trusting caller-supplied extensions or MIME headers.
 */
export function detectUploadedFileType(bytes: Uint8Array): DetectedFileType | null {
  for (const sig of SIGNATURES) {
    if (sig.matches(bytes)) {
      return { kind: sig.kind, mimeType: sig.mimeType, extension: sig.extension };
    }
  }
  return null;
}

export function validateUploadedFile(
  bytes: Uint8Array,
  options: {
    allowedKinds: readonly DetectedUploadKind[];
    maxBytes?: number;
  },
): { ok: true; fileType: DetectedFileType } | { ok: false; error: string } {
  const maxBytes = options.maxBytes ?? MAX_UPLOAD_BYTES;
  if (bytes.byteLength === 0) {
    return { ok: false, error: "File is empty" };
  }
  if (bytes.byteLength > maxBytes) {
    const mb = Math.round(maxBytes / (1024 * 1024));
    return { ok: false, error: `File must be smaller than ${mb} MB` };
  }
  const detected = detectUploadedFileType(bytes);
  if (!detected || !options.allowedKinds.includes(detected.kind)) {
    const label = options.allowedKinds.map((k) => k.toUpperCase()).join(", ");
    return {
      ok: false,
      error: `Unsupported file content. Please upload a valid ${label} file.`,
    };
  }
  return { ok: true, fileType: detected };
}

export function sanitizeBaseFileName(fileName: string, canonicalExtension: string): string {
  const withoutExt = fileName.replace(/\.[^.]+$/, "");
  const clean = withoutExt
    .replace(/[^a-zA-Z0-9_-]/g, "_")
    .replace(/_+/g, "_")
    .replace(/^_|_$/g, "")
    .slice(0, 60);
  return `${clean || "upload"}.${canonicalExtension}`;
}

/**
 * Lightweight sliding-window in-memory rate limiter for upload and mutation endpoints.
 */
const buckets = new Map<string, number[]>();

export function checkRateLimit(
  key: string,
  options: { maxRequests: number; windowMs: number; now?: number },
): { allowed: true; remaining: number } | { allowed: false; retryAfterSec: number } {
  const now = options.now ?? Date.now();
  const windowStart = now - options.windowMs;
  const recent = (buckets.get(key) ?? []).filter((ts) => ts > windowStart);

  if (recent.length >= options.maxRequests) {
    const oldest = recent[0] ?? now;
    const retryAfterSec = Math.max(1, Math.ceil((oldest + options.windowMs - now) / 1000));
    buckets.set(key, recent);
    return { allowed: false, retryAfterSec };
  }

  recent.push(now);
  buckets.set(key, recent);

  // Opportunistic cleanup so long-lived server processes stay bounded
  if (buckets.size > 500) {
    for (const [k, list] of buckets.entries()) {
      const kept = list.filter((ts) => ts > windowStart);
      if (kept.length === 0) buckets.delete(k);
      else buckets.set(k, kept);
    }
  }

  return { allowed: true, remaining: Math.max(0, options.maxRequests - recent.length) };
}

export function resetRateLimitBucketsForTests() {
  buckets.clear();
}
