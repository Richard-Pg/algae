import { cache } from "react";
import type { Library, SpeciesRecord } from "@/lib/types";

const API_BASE = (process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000").replace(/\/$/, "");
export const SITE_URL = "https://algaeai.vercel.app";

/** The whole library, rebuilt at most every five minutes. Null when the API can't be reached. */
export const loadLibrary = cache(async (): Promise<Library | null> => {
  try {
    const response = await fetch(`${API_BASE}/api/species`, { next: { revalidate: 300 }, signal: AbortSignal.timeout(15000) });
    return response.ok ? ((await response.json()) as Library) : null;
  } catch {
    return null;
  }
});

/** One genus. "missing" is a definite 404; null means the API couldn't answer. */
export const loadSpecies = cache(async (genus: string): Promise<SpeciesRecord | "missing" | null> => {
  try {
    const response = await fetch(`${API_BASE}/api/species/${encodeURIComponent(genus)}`, {
      next: { revalidate: 300 },
      signal: AbortSignal.timeout(15000),
    });
    if (response.status === 404) return "missing";
    return response.ok ? ((await response.json()) as SpeciesRecord) : null;
  } catch {
    return null;
  }
});
