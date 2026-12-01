import type { Metadata } from "next";
import LibraryView, { type Library } from "@/components/species/LibraryView";

export const metadata: Metadata = {
  title: "Species library",
  description: "An open library of algae and diatom genera with taxonomy, toxin and ecology notes and openly licensed photos.",
};

const API_BASE = (process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000").replace(/\/$/, "");

// Rebuilt on Vercel at most every five minutes, so visitors get the list with the HTML.
export const revalidate = 300;

async function loadLibrary(): Promise<Library | null> {
  try {
    const response = await fetch(`${API_BASE}/api/species`, {
      next: { revalidate: 300 },
      signal: AbortSignal.timeout(15000),
    });
    if (!response.ok) return null;
    return (await response.json()) as Library;
  } catch {
    return null; // the browser will load it instead
  }
}

export default async function SpeciesLibraryPage() {
  const library = await loadLibrary();
  return <LibraryView initial={library} />;
}
