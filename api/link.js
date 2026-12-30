import { rateLimit, clientIp, originOk, cleanSnapshot } from "../vendor/security-lib.js";
import { readSession } from "./auth/google.js";
import { createHash, randomBytes } from "node:crypto";
const hash = s => createHash("sha256").update(String(s)).digest("hex");
async function q(sql, params = []) {
  const a = process.env.CLOUDFLARE_ACCOUNT_ID, t = process.env.CLOUDFLARE_API_TOKEN, d = process.env.CLOUDFLARE_D1_DATABASE_ID;
  if (!a || !t || !d) throw new Error("db_not_configured");
  const r = await fetch(`https://api.cloudflare.com/client/v4/accounts/${a}/d1/database/${d}/query`, { method: "POST", headers: { Authorization: `Bearer ${t}`, "Content-Type": "application/json" }, body: JSON.stringify({ sql, params: params.map(x => String(x)) }) });
  const j = await r.json().catch(() => null);
  if (!r.ok || !j?.success) throw new Error(j?.errors?.[0]?.message || `D1 ${r.status}`);
  const first = Array.isArray(j.result) ? j.result[0] : j.result;
  return first?.results || [];
}
export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).json({ ok: false });
  if (!originOk(`https://${req.headers.host}${req.url}`, req.headers.origin)) return res.status(403).json({ ok: false });
  if (JSON.stringify(req.body || {}).length > 30000) return res.status(413).json({ ok: false });
  try {
    const b = typeof req.body === "string" ? JSON.parse(req.body || "{}") : (req.body || {});
    await q("CREATE TABLE IF NOT EXISTS family_links (code_hash TEXT PRIMARY KEY, owner_hash TEXT NOT NULL, snapshot TEXT NOT NULL, expires_at TEXT NOT NULL, updated_at TEXT NOT NULL)");
    for (const sql of ["ALTER TABLE family_links ADD COLUMN join_expires_at TEXT", "ALTER TABLE family_links ADD COLUMN joined_at TEXT", "ALTER TABLE family_links ADD COLUMN owner_user_id TEXT"]) { try { await q(sql); } catch {} }
    const now = Date.now();
    const ip = clientIp(req.headers);
    if (b.action === "create") {
      const rl = rateLimit(`link-create:${ip}`, 5, 3600e3);
      if (!rl.ok) { res.setHeader("Retry-After", rl.retryAfter); return res.status(429).json({ ok: false }); }
      const alphabet = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
      let code = ""; while (code.length < 12) { for (const x of randomBytes(16)) { if (x < 248 && code.length < 12) code += alphabet[x % alphabet.length]; } }
      const ownerToken = randomBytes(32).toString("hex");
      const snap = JSON.stringify(cleanSnapshot(b.snapshot));
      const session = await readSession(req.headers.cookie || "", process.env.SESSION_SECRET);
      await q("INSERT INTO family_links (code_hash, owner_hash, snapshot, expires_at, updated_at, join_expires_at, owner_user_id) VALUES (?, ?, ?, ?, ?, ?, ?)", [hash(code), hash(ownerToken), snap, now + 7 * 864e5, now, now + 15 * 60e3, session?.sub || ""]);
      return res.status(200).json({ ok: true, code, ownerToken, joinExpiresInMinutes: 15 });
    }
    const code = String(b.code || "").trim().toUpperCase();
    if (!code) return res.status(400).json({ ok: false });
    if (b.action === "join") {
      const rl = rateLimit(`link-join:${ip}`, 10, 15 * 60e3);
      if (!rl.ok) { res.setHeader("Retry-After", rl.retryAfter); return res.status(429).json({ ok: false }); }
      const rows = await q("SELECT snapshot, expires_at, join_expires_at, joined_at FROM family_links WHERE code_hash = ?", [hash(code)]);
      if (!rows[0] || Number(rows[0].expires_at) < now || (!rows[0].joined_at && rows[0].join_expires_at && Number(rows[0].join_expires_at) < now)) return res.status(404).json({ ok: false });
      if (!rows[0].joined_at) await q("UPDATE family_links SET joined_at = ? WHERE code_hash = ?", [now, hash(code)]);
      return res.status(200).json({ ok: true, snapshot: cleanSnapshot(JSON.parse(rows[0].snapshot)) });
    }
    if (b.action === "son-update") {
      const rl = rateLimit(`link-son-update:${ip}`, 30, 15 * 60e3);
      if (!rl.ok) { res.setHeader("Retry-After", rl.retryAfter); return res.status(429).json({ ok: false }); }
      const rows = await q("SELECT expires_at, joined_at FROM family_links WHERE code_hash = ?", [hash(code)]);
      if (!rows[0] || !rows[0].joined_at || Number(rows[0].expires_at) < now) return res.status(403).json({ ok: false });
      await q("UPDATE family_links SET snapshot = ?, updated_at = ? WHERE code_hash = ?", [JSON.stringify(cleanSnapshot(b.snapshot)), now, hash(code)]);
      return res.status(200).json({ ok: true });
    }
    if (b.action === "update" || b.action === "revoke" || b.action === "owner-fetch") {
      const rows = await q("SELECT owner_hash, snapshot, expires_at FROM family_links WHERE code_hash = ?", [hash(code)]);
      if (!rows[0] || rows[0].owner_hash !== hash(b.ownerToken || "") || Number(rows[0].expires_at) < now) return res.status(403).json({ ok: false });
      if (b.action === "revoke") await q("DELETE FROM family_links WHERE code_hash = ?", [hash(code)]);
      else if (b.action === "owner-fetch") return res.status(200).json({ ok: true, snapshot: cleanSnapshot(JSON.parse(rows[0].snapshot)) });
      else await q("UPDATE family_links SET snapshot = ?, updated_at = ? WHERE code_hash = ?", [JSON.stringify(cleanSnapshot(b.snapshot)), now, hash(code)]);
      return res.status(200).json({ ok: true });
    }
    return res.status(400).json({ ok: false });
  } catch { return res.status(500).json({ ok: false, error: "تعذر تنفيذ الربط دلوقتي" }); }
}
