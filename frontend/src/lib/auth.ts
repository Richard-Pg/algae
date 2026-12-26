import { createAuthClient } from "@neon/auth/next";

/** Browser client for Neon Auth. It talks to /api/auth on this site, never to Neon directly. */
export const authClient = createAuthClient();

export interface AuthUser {
  id: string;
  email: string;
  name: string;
}

// API tokens last 15 minutes. Reuse one for a while instead of asking before every request.
const TOKEN_REUSE_MS = 10 * 60 * 1000;
let cached: { token: string; at: number } | null = null;
let pending: Promise<string | null> | null = null;
let signedIn: boolean | null = null;
let generation = 0; // goes up when the account or name changes, so a late reply is not kept

export function clearApiToken() {
  generation += 1;
  cached = null;
  pending = null;
}

/** The signed-in user, or null. */
export async function currentUser(): Promise<AuthUser | null> {
  const { data } = await authClient.getSession();
  const user = data?.user;
  signedIn = Boolean(user);
  if (!user) clearApiToken();
  return user ? { id: user.id, email: user.email, name: user.name || "" } : null;
}

export function markSignedOut() {
  signedIn = false;
  clearApiToken();
}

/** A token for the AlgaeAI API, or null when nobody is signed in. */
export async function apiToken(): Promise<string | null> {
  if (cached && Date.now() - cached.at < TOKEN_REUSE_MS) return cached.token;
  if (!pending) {
    const started = generation;
    pending = fetchToken()
      .then((token) => {
        if (token && started === generation) cached = { token, at: Date.now() };
        return token;
      })
      .catch(() => null)
      .finally(() => {
        if (started === generation) pending = null;
      });
  }
  return pending;
}

async function fetchToken(): Promise<string | null> {
  if (signedIn === null) await currentUser();
  if (!signedIn) return null;
  const { data } = await authClient.token();
  return data?.token ?? null;
}
