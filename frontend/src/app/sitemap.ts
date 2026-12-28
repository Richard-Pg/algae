import type { MetadataRoute } from "next";
import { loadLibrary, SITE_URL } from "@/lib/server/library";

export const revalidate = 3600;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const library = await loadLibrary();
  return [
    { url: SITE_URL, priority: 1 },
    { url: `${SITE_URL}/species`, priority: 0.9 },
    { url: `${SITE_URL}/contribute`, priority: 0.5 },
    ...(library?.items ?? []).map((s) => ({
      url: `${SITE_URL}/species/${encodeURIComponent(s.genus)}`,
      lastModified: s.updated_at ? new Date(s.updated_at) : undefined,
      priority: 0.7,
    })),
  ];
}
