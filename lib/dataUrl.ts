/**
 * Decode a stored `data:<mime>;base64,<payload>` string into servable bytes.
 * Images were historically inlined into HTML as data URLs; they now live behind
 * /api/... routes with real caching, so the stored form gets decoded once here.
 */
export function parseDataUrl(dataUrl: string): { mime: string; bytes: Buffer } | null {
  const m = /^data:([^;,]+);base64,([\s\S]+)$/.exec(dataUrl);
  if (!m) return null;
  try {
    return { mime: m[1], bytes: Buffer.from(m[2], "base64") };
  } catch {
    return null;
  }
}

/** For image routes addressed by `?v=<updatedAt>`. `s-maxage` lets the CDN keep
 *  the image too, so each new visitor's browser doesn't read it from the database. */
export const IMAGE_CACHE_CONTROL = "public, max-age=31536000, s-maxage=2592000, immutable";
