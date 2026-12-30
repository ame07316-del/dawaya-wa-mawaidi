import { rateLimit, clientIp, originOk } from "../../vendor/security-lib.js";
// Admin access for Cloudflare Pages. Set ADMIN_TOKEN as a secret, never in source code.
const encoder = new TextEncoder();
const decoder = new TextDecoder();
const COOKIE_NAME = "dawaya_admin";
const SESSION_SECONDS = 8 * 60 * 60;

function toB64u(value) {
  const bytes = typeof value === "string" ? encoder.encode(value) : new Uint8Array(value);
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}
function fromB64u(value) {
  const base64 = value.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - value.length % 4) % 4);
  return Uint8Array.from(atob(base64), c => c.charCodeAt(0));
}
async function hmacKey(secret, usage) {
  return crypto.subtle.importKey("raw", encoder.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, [usage]);
}
async function sign(value, secret) {
  const key = await hmacKey(secret, "sign");
  return toB64u(await crypto.subtle.sign("HMAC", key, encoder.encode(value)));
}
async function verify(value, signature, secret) {
  try {
    const key = await hmacKey(secret, "verify");
    return await crypto.subtle.verify("HMAC", key, fromB64u(signature), encoder.encode(value));
  } catch { return false; }
}
function equalBytes(a, b) {
  if (a.length !== b.length) return false;
  let difference = 0;
  for (let i = 0; i < a.length; i += 1) difference |= a[i] ^ b[i];
  return difference === 0;
}
async function tokenMatches(provided, expected) {
  if (!provided || !expected || provided.length > 512) return false;
  const key = await hmacKey(expected, "sign");
  const [providedSignature, expectedSignature] = await Promise.all([
    crypto.subtle.sign("HMAC", key, encoder.encode(provided)),
    crypto.subtle.sign("HMAC", key, encoder.encode(expected))
  ]);
  return equalBytes(new Uint8Array(providedSignature), new Uint8Array(expectedSignature));
}
async function createSession(sessionSecret) {
  const payload = toB64u(JSON.stringify({ sub: "admin", role: "admin", exp: Date.now() + SESSION_SECONDS * 1000 }));
  return `${payload}.${await sign(payload, secret)}`;
}
async function readSession(cookieHeader, secret) {
  if (!secret) return null;
  const match = cookieHeader.match(new RegExp(`(?:^|;\\s*)${COOKIE_NAME}=([^;]+)`));
  if (!match) return null;
  const [payload, signature] = match[1].split(".");
  if (!payload || !signature || !(await verify(payload, signature, secret))) return null;
  try {
    const data = JSON.parse(decoder.decode(fromB64u(payload)));
    if (data.sub !== "admin" || data.role !== "admin" || Number(data.exp) <= Date.now()) return null;
    return data;
  } catch { return null; }
}
function adminCookie(value, maxAge = SESSION_SECONDS) {
  return `${COOKIE_NAME}=${value}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=${maxAge}`;
}
function json(body, status, headers = new Headers()) {
  headers.set("Cache-Control", "no-store");
  headers.set("content-type", "application/json");
  return new Response(JSON.stringify(body), { status, headers });
}

async function handle(request, env, method) {
  const headers = new Headers();
  try {
    if (method === "DELETE") {
      headers.set("Set-Cookie", adminCookie("", 0));
      return json({ ok: true }, 200, headers);
    }

    const secret = env.ADMIN_TOKEN;
    const sessionSecret = env.ADMIN_SESSION_SECRET || env.SESSION_SECRET || (secret ? `${secret}|admin-session-v1` : "");
    if (!secret) return json({ error: "الخدمة غير متاحة مؤقتًا" }, 503, headers);

    if (method === "POST") {
      if (!originOk(request.url, request.headers.get("origin"))) return json({ error: "طلب غير مسموح" }, 403, headers);
      const rl = rateLimit(`admin:${clientIp(request.headers)}`, 5, 15 * 60e3);
      if (!rl.ok) { headers.set("Retry-After", String(rl.retryAfter)); return json({ error: "محاولات كتير، جرّب بعد شوية" }, 429, headers); }
      let body;
      try { body = await request.json(); } catch { return json({ error: "طلب غير صالح" }, 400, headers); }
      const token = String(body?.token || "");
      if (!token) return json({ error: "رمز الأدمن مطلوب" }, 400, headers);
      if (!(await tokenMatches(token, secret))) return json({ error: "رمز الأدمن غير صحيح" }, 401, headers);
      headers.set("Set-Cookie", adminCookie(await createSession(sessionSecret)));
      return json({ ok: true, authenticated: true }, 200, headers);
    }

    if (method === "GET") {
      const session = await readSession(request.headers.get("cookie") || "", sessionSecret);
      if (!session) return json({ error: "جلسة الأدمن غير صالحة" }, 401, headers);
      return json({ authenticated: true }, 200, headers);
    }

    return json({ error: "method" }, 405, headers);
  } catch {
    return json({ error: "تعذر معالجة طلب الأدمن" }, 500, headers);
  }
}

export async function onRequestPost({ request, env }) { return handle(request, env, "POST"); }
export async function onRequestGet({ request, env }) { return handle(request, env, "GET"); }
export async function onRequestDelete({ request, env }) { return handle(request, env, "DELETE"); }
