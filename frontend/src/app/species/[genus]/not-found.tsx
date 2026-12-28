"use client";

import { useParams } from "next/navigation";
import { MissingGenus } from "@/components/species/SpeciesView";

export default function GenusNotFound() {
  const genus = useParams<{ genus?: string }>()?.genus;
  return <MissingGenus genus={genus ? decodeURIComponent(genus) : "This genus"} />;
}
