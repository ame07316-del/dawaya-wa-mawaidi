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
  try {
    const b = typeof req.body === "string" ? JSON.parse(req.body || "{}") : (req.body || {});
    await q("CREATE TABLE IF NOT EXISTS family_links (code_hash TEXT PRIMARY KEY, owner_hash TEXT NOT NULL, snapshot TEXT NOT NULL, expires_at TEXT NOT NULL, updated_at TEXT NOT NULL)");
    const now = Date.now();
    if (b.action === "create") {
      const alphabet = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
      let code = ""; const bytes = randomBytes(8); for (const x of bytes) code += alphabet[x % alphabet.length];
      const ownerToken = randomBytes(24).toString("hex");
      const snap = JSON.stringify(b.snapshot || {}).slice(0, 60000);
      await q("INSERT INTO family_links (code_hash, owner_hash, snapshot, expires_at, updated_at) VALUES (?, ?, ?, ?, ?)", [hash(code), hash(ownerToken), snap, now + 30 * 864e5, now]);
      return res.status(200).json({ ok: true, code, ownerToken });
    }
    const code = String(b.code || "").trim().toUpperCase();
    if (!code) return res.status(400).json({ ok: false });
    if (b.action === "join") {
      const rows = await q("SELECT snapshot, expires_at FROM family_links WHERE code_hash = ?", [hash(code)]);
      if (!rows[0] || Number(rows[0].expires_at) < now) return res.status(404).json({ ok: false });
      return res.status(200).json({ ok: true, snapshot: JSON.parse(rows[0].snapshot) });
    }
    if (b.action === "update" || b.action === "revoke") {
      const rows = await q("SELECT owner_hash FROM family_links WHERE code_hash = ?", [hash(code)]);
      if (!rows[0] || rows[0].owner_hash !== hash(b.ownerToken || "")) return res.status(403).json({ ok: false });
      if (b.action === "revoke") await q("DELETE FROM family_links WHERE code_hash = ?", [hash(code)]);
      else await q("UPDATE family_links SET snapshot = ?, updated_at = ?, expires_at = ? WHERE code_hash = ?", [JSON.stringify(b.snapshot || {}).slice(0, 60000), now, now + 30 * 864e5, hash(code)]);
      return res.status(200).json({ ok: true });
    }
    return res.status(400).json({ ok: false });
  } catch (e) { return res.status(500).json({ ok: false, error: String(e?.message || "link_failed").slice(0, 200) }); }
}
