/**
 * Signs short-lived links to the image buckets for the backend.
 *
 * Neon gives a function its branch's storage credentials at run time, so the
 * backend on Cloud Run doesn't need a copy of them. The function's address is
 * public, so each call must present a one-time ticket: the backend writes the
 * ticket's hash and the exact links it wants into public.storage_tickets, and
 * only someone who can write to the database can do that. Image bytes never
 * pass through here.
 */
import { createHash, createHmac } from "node:crypto";

const BUCKETS = new Set(["uploads", "algae-images"]);
const METHODS = new Set(["GET", "PUT", "DELETE"]);
const MAX_SECONDS = 3600;

const sha256 = (text) => createHash("sha256").update(text).digest("hex");
const hmac = (key, text) => createHmac("sha256", key).update(text).digest();
const encode = (text) => encodeURIComponent(text).replace(/[!'()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);

/** AWS Signature Version 4 in the query string, path-style address. */
export function presign({ method, bucket, key, expires }, env, now = new Date()) {
  if (!BUCKETS.has(bucket) || !METHODS.has(method) || typeof key !== "string" || !key) throw new Error("bad request in ticket");
  const seconds = Math.min(Math.max(Math.trunc(Number(expires)) || 60, 1), MAX_SECONDS);
  const endpoint = new URL(env.AWS_ENDPOINT_URL_S3);
  const stamp = now.toISOString().replace(/[-:]|\.\d{3}/g, "");
  const day = stamp.slice(0, 8);
  const scope = `${day}/${env.AWS_REGION}/s3/aws4_request`;
  const path = `/${[bucket, ...key.split("/")].map(encode).join("/")}`;
  const query = Object.entries({
    "X-Amz-Algorithm": "AWS4-HMAC-SHA256",
    "X-Amz-Credential": `${env.AWS_ACCESS_KEY_ID}/${scope}`,
    "X-Amz-Date": stamp,
    "X-Amz-Expires": String(seconds),
    "X-Amz-SignedHeaders": "host",
  })
    .map(([name, value]) => `${encode(name)}=${encode(value)}`)
    .join("&");
  const canonical = [method, path, query, `host:${endpoint.host}\n`, "host", "UNSIGNED-PAYLOAD"].join("\n");
  const signingKey = [env.AWS_REGION, "s3", "aws4_request"].reduce(hmac, hmac(`AWS4${env.AWS_SECRET_ACCESS_KEY}`, day));
  const signature = hmac(signingKey, ["AWS4-HMAC-SHA256", stamp, scope, sha256(canonical)].join("\n")).toString("hex");
  return `${endpoint.origin}${path}?${query}&X-Amz-Signature=${signature}`;
}

/** Uses up the ticket and returns the links it asks for, or null when it isn't valid. */
async function redeem(ticket) {
  const connection = process.env.DATABASE_URL;
  const host = new URL(connection).hostname.replace(/^[^.]+/, "api");
  const response = await fetch(`https://${host}/sql`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "Neon-Connection-String": connection },
    body: JSON.stringify({
      query:
        "WITH gone AS (DELETE FROM public.storage_tickets WHERE hash = $1 OR expires_at < now() RETURNING hash, links, expires_at) " +
        "SELECT links FROM gone WHERE hash = $1 AND expires_at >= now()",
      params: [sha256(ticket)],
    }),
  });
  if (!response.ok) throw new Error(`database answered ${response.status}`);
  const links = (await response.json()).rows?.[0]?.links;
  return links ? (typeof links === "string" ? JSON.parse(links) : links) : null;
}

const reply = (status, body) => Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

const handler = {
  async fetch(request) {
    const ticket = /^Bearer ([\w-]{40,100})$/.exec(request.headers.get("authorization") || "")?.[1];
    if (request.method !== "POST" || !ticket) return reply(401, { error: "ticket required" });
    try {
      const links = await redeem(ticket);
      if (!links) return reply(401, { error: "ticket not valid" });
      return reply(200, { urls: links.map((link) => presign(link, process.env)) });
    } catch (error) {
      console.error("signing failed:", error.message);
      return reply(500, { error: "signing failed" });
    }
  },
};

export default handler;
