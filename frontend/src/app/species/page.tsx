import type { Metadata } from "next";
import LibraryView from "@/components/species/LibraryView";
import { byImportance } from "@/lib/librarySearch";
import { loadLibrary } from "@/lib/server/library";

export const metadata: Metadata = {
  title: "Species library",
  description: "An open library of algae and diatom genera with taxonomy, toxin and ecology notes and openly licensed photos.",
  alternates: { canonical: "/species" },
};

// Rebuilt on Vercel at most every five minutes, so visitors get the first cards with the HTML.
export const revalidate = 300;

/** Cards in the HTML. The browser loads the full list from /library.json for search and "show more". */
const FIRST_CARDS = 24;

export default async function SpeciesLibraryPage() {
  const library = await loadLibrary();
  return (
    <LibraryView
      initial={
        library && {
          items: [...library.items]
            .sort(byImportance)
            .slice(0, FIRST_CARDS)
            .map((s) => ({ ...s, species: undefined, toxin_note: undefined })),
          total: library.total,
          groups: library.groups,
        }
      }
    />
  );
}
