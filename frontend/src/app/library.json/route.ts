import { loadLibrary } from "@/lib/server/library";

// The full list for in-browser search, served from Vercel's cache.
export const revalidate = 300;

export async function GET() {
  const library = await loadLibrary();
  if (!library) return Response.json({ detail: "The library is unavailable." }, { status: 503 });
  return Response.json(library);
}
