import { rateLimit, clientIp, originOk } from "../vendor/security-lib.js";
// Admin access for Vercel. ADMIN_TOKEN must be set as an Environment Variable.
// The token is never returned to the browser; a signed, HttpOnly session cookie is used instead.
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
function send(res, status, body) {
  res.setHeader("Cache-Control", "no-store");
  return res.status(status).json(body);
}

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  try {
    if (req.method === "DELETE") {
      res.setHeader("Set-Cookie", adminCookie("", 0));
      return send(res, 200, { ok: true });
    }

    const secret = process.env.ADMIN_TOKEN;
    const sessionSecret = process.env.ADMIN_SESSION_SECRET || process.env.SESSION_SECRET || (secret ? `${secret}|admin-session-v1` : "");
    if (!secret) return send(res, 503, { error: "الخدمة غير متاحة مؤقتًا" });

    if (req.method === "POST") {
      if (!originOk(`https://${req.headers.host}${req.url}`, req.headers.origin)) return send(res, 403, { error: "طلب غير مسموح" });
      const rl = rateLimit(`admin:${clientIp(req.headers)}`, 5, 15 * 60e3);
      if (!rl.ok) { res.setHeader("Retry-After", rl.retryAfter); return send(res, 429, { error: "محاولات كتير، جرّب بعد شوية" }); }
      let body = req.body || {};
      if (typeof body === "string") {
        try { body = JSON.parse(body); } catch { return send(res, 400, { error: "طلب غير صالح" }); }
      }
      const token = String(body.token || "");
      if (!token) return send(res, 400, { error: "رمز الأدمن مطلوب" });
      if (!(await tokenMatches(token, secret))) return send(res, 401, { error: "رمز الأدمن غير صحيح" });
      res.setHeader("Set-Cookie", adminCookie(await createSession(sessionSecret)));
      return send(res, 200, { ok: true, authenticated: true });
    }

    if (req.method === "GET") {
      const session = await readSession(req.headers.cookie || "", sessionSecret);
      if (!session) return send(res, 401, { error: "جلسة الأدمن غير صالحة" });
      return send(res, 200, { authenticated: true });
    }

    return send(res, 405, { error: "method" });
  } catch {
    return send(res, 500, { error: "تعذر معالجة طلب الأدمن" });
  }
}
