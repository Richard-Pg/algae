import { createNeonAuth } from "@neon/auth/next/server";

type Handlers = ReturnType<ReturnType<typeof createNeonAuth>["handler"]>;
type Method = keyof Handlers;

// Public address of the production sign-in service (not a secret). Override it to use another project.
const DEFAULT_BASE_URL = "https://ep-orange-rain-bo0s4cpg.neonauth.c-11.us-east-2.aws.neon.tech/neondb/auth";

let handlers: Handlers | null = null;

// Created on first use so the site still builds and serves pages without these settings.
function getHandlers(): Handlers | null {
  if (handlers) return handlers;
  const baseUrl = process.env.NEON_AUTH_BASE_URL?.trim() || DEFAULT_BASE_URL;
  const secret = process.env.NEON_AUTH_COOKIE_SECRET?.trim() || process.env.BUILD_COOKIE_SECRET;
  if (!secret || secret.length < 32) return null;
  handlers = createNeonAuth({ baseUrl, cookies: { secret } }).handler();
  return handlers;
}

const handle =
  (method: Method) =>
  async (request: Request, context: { params: Promise<{ path: string[] }> }): Promise<Response> => {
    const ready = getHandlers();
    if (!ready) {
      // Pages ask for the session on load; "nobody is signed in" keeps them working.
      if (method === "GET" && (await context.params).path.join("/") === "get-session") return Response.json(null);
      return Response.json({ message: "Sign-in is not available right now.", code: "AUTH_NOT_CONFIGURED" }, { status: 503 });
    }
    return ready[method](request, context);
  };

export const GET = handle("GET");
export const POST = handle("POST");
export const PUT = handle("PUT");
export const PATCH = handle("PATCH");
export const DELETE = handle("DELETE");
