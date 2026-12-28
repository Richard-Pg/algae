import { samplePhotoUrl, SAMPLES } from "@/lib/samples";

/**
 * Serves the sample photos from our own domain, because the browser may only
 * read the bytes of an image from another site when that site allows it.
 */
export const dynamicParams = false;
export const generateStaticParams = () => SAMPLES.map(({ id }) => ({ id }));

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const sample = SAMPLES.find((s) => s.id === id);
  if (!sample) return new Response("Not found", { status: 404 });
  try {
    const photo = await fetch(samplePhotoUrl(sample, "large"), { signal: AbortSignal.timeout(15000) });
    if (!photo.ok) throw new Error(`photo ${photo.status}`);
    return new Response(await photo.arrayBuffer(), {
      headers: { "Content-Type": "image/jpeg", "Cache-Control": "public, max-age=86400, s-maxage=2592000" },
    });
  } catch {
    return new Response("Sample unavailable", { status: 502 });
  }
}
