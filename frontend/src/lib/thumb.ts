/**
 * Small, fast thumbnails for library cards and galleries.
 *
 * Many reference photos come from museum and herbarium servers as full-size
 * originals (some are 4000×6000). Those are routed through wsrv.nl, an open
 * image CDN, which resizes and caches them as WebP. iNaturalist already serves
 * sized "medium" files from a fast CDN, so those are used as they are, and so
 * are photos from Nordic Microalgae, whose licence doesn't allow altered copies.
 */

const PASS_THROUGH = ["inaturalist-open-data.s3.amazonaws.com", "static.inaturalist.org", "nordicmicroalgae.org", "thumb.wikimedia.org", "wsrv.nl"];

export function thumbUrl(src: string | null | undefined, width = 640, height?: number): string | null {
  if (!src) return null;
  let host = "";
  try {
    host = new URL(src).host;
  } catch {
    return src; // relative or data URL: leave it alone
  }
  if (PASS_THROUGH.some((h) => host === h || host.endsWith(`.${h}`))) return src;
  const params = new URLSearchParams({ url: src, w: String(width), output: "webp", q: "72" });
  if (height) {
    params.set("h", String(height));
    params.set("fit", "cover");
    params.set("a", "attention");
  }
  return `https://wsrv.nl/?${params}`;
}
