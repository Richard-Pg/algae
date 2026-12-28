const GBIF = "https://api.gbif.org/v1";
const ALGAL_KINGDOMS = ["bacteria", "chromista", "plantae", "protozoa"];

interface GbifMatch {
  usageKey?: number;
  genusKey?: number;
  kingdom?: string;
  matchType?: string;
  confidence?: number;
  scientificName?: string;
  alternatives?: GbifMatch[];
}

/** Resolve a genus to a GBIF key, preferring kingdoms that contain algae. */
export async function resolveGenusKey(genus: string): Promise<{ key: number; name: string } | null> {
  const res = await fetch(`${GBIF}/species/match?name=${encodeURIComponent(genus)}&rank=GENUS&verbose=true`);
  if (!res.ok) return null;
  const data: GbifMatch = await res.json();
  const candidates = [data, ...(data.alternatives || [])].filter(
    (c) => c.usageKey && c.matchType !== "NONE" && (c.confidence ?? 0) >= 80,
  );
  const match = candidates.find((c) => ALGAL_KINGDOMS.includes((c.kingdom || "").toLowerCase()));
  if (!match) return null;
  return { key: (match.genusKey || match.usageKey) as number, name: match.scientificName || genus };
}

export interface GbifSummary {
  occurrences: number;
  images: { url: string; credit?: string; license?: string; sourceUrl?: string }[];
}

/** Short name for a licence URL or note; null when the image may not be reused. */
export function licenseLabel(raw?: string): string | null | undefined {
  if (!raw) return undefined;
  const cc = /creativecommons\.org\/licenses\/([a-z-]+)\/([\d.]+)/i.exec(raw);
  if (cc) return `CC ${cc[1].toUpperCase()} ${cc[2]}`;
  if (/publicdomain|CC0/i.test(raw)) return "CC0";
  if (/all rights reserved/i.test(raw)) return null;
  const code = /^CC[_ ]BY[A-Z_ -]*[\d_.]*$/i.exec(raw.trim());
  if (code) return raw.trim().replace(/(\d)_(\d)/, "$1.$2").replace(/_/g, " ").replace(/BY (NC|ND|SA)/, "BY-$1");
  return raw.length > 60 ? `${raw.slice(0, 57)}…` : raw;
}

export async function fetchGbifSummary(taxonKey: number): Promise<GbifSummary> {
  const [countRes, mediaRes] = await Promise.all([
    fetch(`${GBIF}/occurrence/search?taxonKey=${taxonKey}&limit=0`),
    fetch(`${GBIF}/occurrence/search?taxonKey=${taxonKey}&mediaType=StillImage&limit=24`),
  ]);
  const count = countRes.ok ? await countRes.json() : { count: 0 };
  const media = mediaRes.ok ? await mediaRes.json() : { results: [] };
  const seen = new Set<string>();
  const images: GbifSummary["images"] = [];
  for (const result of media.results || []) {
    for (const item of result.media || []) {
      const url: string | undefined = item.identifier;
      if (item.type === "StillImage" && url?.startsWith("http") && !seen.has(url)) {
        seen.add(url);
        const license = licenseLabel(item.license || result.license);
        if (license === null) continue; // all rights reserved
        images.push({
          url,
          credit: item.creator || item.rightsHolder || result.institutionCode,
          license,
          sourceUrl: result.key ? `https://www.gbif.org/occurrence/${result.key}` : undefined,
        });
      }
    }
  }
  return { occurrences: count.count || 0, images: images.slice(0, 8) };
}

export function gbifSpeciesUrl(key: number): string {
  return `https://www.gbif.org/species/${key}`;
}
