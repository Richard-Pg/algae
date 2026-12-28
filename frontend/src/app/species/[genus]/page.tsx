import type { Metadata } from "next";
import { notFound, permanentRedirect } from "next/navigation";
import SpeciesView from "@/components/species/SpeciesView";
import { loadSpecies } from "@/lib/server/library";
import { riskTone } from "@/lib/format";

type Props = { params: Promise<{ genus: string }> };

// Built on the first visit to each genus, then refreshed at most every five minutes.
export const revalidate = 300;
export const generateStaticParams = () => [];

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const genus = decodeURIComponent((await params).genus);
  const record = await loadSpecies(genus);
  if (record === "missing") return { title: `${genus} isn't in the library`, robots: { index: false } };
  if (!record) return { title: genus };
  const tone = riskTone(record.toxin?.risk_level);
  const summary = (record.description || "").replace(/\s+/g, " ").trim();
  return {
    title: `${record.genus}: identification, ${tone === "none" ? "habitat and photos" : "toxins and habitat"}`,
    description: summary.length > 158 ? `${summary.slice(0, 158).replace(/\s+\S*$/, "")}…` : summary || undefined,
    alternates: { canonical: `/species/${encodeURIComponent(record.genus)}` },
  };
}

export default async function GenusPage({ params }: Props) {
  const genus = decodeURIComponent((await params).genus);
  const record = await loadSpecies(genus);
  if (record === "missing") notFound();
  if (record && record.genus !== genus) permanentRedirect(`/species/${encodeURIComponent(record.genus)}`);
  return <SpeciesView key={genus} genus={genus} initial={record} />;
}
