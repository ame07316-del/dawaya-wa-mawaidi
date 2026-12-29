// مكتبة Web Push المشتركة بين وظائف Cloudflare Pages.
// بتعمل في بيئة Workers (Web Crypto) وفي Node للاختبار.
// المرجع: RFC 8291 (Message Encryption for Web Push) + VAPID (RFC 8292/8031).

const te = new TextEncoder();

const VAPID_SUB = "mailto:admin@dawaya-wa-mawaidi.pages.dev";
const MAX_CATCHUP_MS = 30 * 60 * 1000; // أقصى مدة رجوع للمخلّفات بين تشغيلات المجدول
const MAX_PAYLOAD = 3992; // حد RFC 8291 (3993 ناقص محدد الحشو)

// ===== أدوات  base64url =====
export function b64uToBytes(value) {
  const s = String(value || "").replace(/-/g, "+").replace(/_/g, "/");
  const padded = s + "=".repeat((4 - (s.length % 4)) % 4);
  const bin = atob(padded);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

export function bytesToB64u(bytes) {
  let bin = "";
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

export function concatBytes(parts) {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let offset = 0;
  for (const p of parts) { out.set(p, offset); offset += p.length; }
  return out;
}

// ===== HKDF (RFC 5869) باستخدام HMAC-SHA-256 =====
async function hmacSign(secret, data) {
  const key = await crypto.subtle.importKey("raw", secret, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return new Uint8Array(await crypto.subtle.sign("HMAC", key, data));
}

export async function hkdfExtract(salt, ikm) {
  return hmacSign(salt, ikm);
}

export async function hkdfExpand(prk, info, length) {
  const okm = new Uint8Array(length);
  let block = new Uint8Array(0);
  let offset = 0;
  for (let counter = 1; offset < length; counter++) {
    block = await hmacSign(prk, concatBytes([block, info, new Uint8Array([counter])]));
    const take = Math.min(block.length, length - offset);
    okm.set(block.subarray(0, take), offset);
    offset += take;
  }
  return okm;
}

// ===== تشفير رسالة الـ Push (aes128gcm) =====
// uaPublic: 65 بايت (المفتاح العام للمشترك) — auth: 16 بايت — payload: النص المراد تشفيره.
// asPublic/asPrivate/salt اختيارية وبتستعمل في اختبار الـ RFC فقط.
export async function encryptPayload({ uaPublic, auth, payload, asPublic = null, asPrivate = null, salt = null }) {
  const body = payload instanceof Uint8Array ? payload : te.encode(String(payload || ""));
  if (body.length > MAX_PAYLOAD) throw new Error("payload too large");

  let serverPublic;
  let serverPrivate;
  if (asPrivate) {
    serverPublic = asPublic;
    serverPrivate = await crypto.subtle.importKey("jwk", asPrivate, { name: "ECDH", namedCurve: "P-256" }, false, ["deriveBits"]);
  } else {
    const pair = await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, false, ["deriveBits"]);
    serverPrivate = pair.privateKey;
    serverPublic = new Uint8Array(await crypto.subtle.exportKey("raw", pair.publicKey));
  }

  const uaKey = await crypto.subtle.importKey("raw", uaPublic, { name: "ECDH", namedCurve: "P-256" }, false, []);
  const ecdhSecret = new Uint8Array(await crypto.subtle.deriveBits({ name: "ECDH", public: uaKey }, serverPrivate, 256));

  const prkKey = await hkdfExtract(auth, ecdhSecret);
  const keyInfo = concatBytes([te.encode("WebPush: info"), new Uint8Array([0]), uaPublic, serverPublic]);
  const ikm = await hkdfExpand(prkKey, keyInfo, 32);

  const headerSalt = salt || crypto.getRandomValues(new Uint8Array(16));
  const prk = await hkdfExtract(headerSalt, ikm);
  const cek = await hkdfExpand(prk, concatBytes([te.encode("Content-Encoding: aes128gcm"), new Uint8Array([0])]), 16);
  const nonce = await hkdfExpand(prk, concatBytes([te.encode("Content-Encoding: nonce"), new Uint8Array([0])]), 12);

  // الـ plaintext هو الرسالة متبوعة بمحدد الحشو 0x02 (RFC 8291 المثال في القسم 5).
  const plaintext = concatBytes([body, new Uint8Array([2])]);
  const cekKey = await crypto.subtle.importKey("raw", cek, { name: "AES-GCM" }, false, ["encrypt"]);
  const ciphertext = new Uint8Array(await crypto.subtle.encrypt(
    { name: "AES-GCM", iv: nonce, additionalData: new Uint8Array(0), tagLength: 128 },
    cekKey,
    plaintext
  ));

  // الـ header: الملح (16) + حجم السجل 4096 (4) + طول المفتاح (1) + المفتاح العام للسيرفر (65) = 86 بايت.
  const header = concatBytes([headerSalt, new Uint8Array([0, 0, 16, 0]), new Uint8Array([serverPublic.length]), serverPublic]);
  return concatBytes([header, ciphertext]);
}

// ===== مفاتيح VAPID =====
export async function generateVapidKeys() {
  const pair = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign"]);
  const publicRaw = new Uint8Array(await crypto.subtle.exportKey("raw", pair.publicKey));
  const privateJwk = await crypto.subtle.exportKey("jwk", pair.privateKey);
  return { publicKey: bytesToB64u(publicRaw), privateJwk };
}

// تحويل توقيع ECDSA من ASN.1 DER إلى الصيغة الخام R||S (64 بايت) المطلوبة في JWT.
function ecdsaDerToRaw(der) {
  if (der[0] !== 0x30) throw new Error("bad signature");
  let i = 2;
  if (der[1] & 0x80) i = 2 + (der[1] & 0x7f);
  if (der[i] !== 0x02) throw new Error("bad signature");
  const rLen = der[i + 1];
  const r = der.subarray(i + 2, i + 2 + rLen);
  i += 2 + rLen;
  if (der[i] !== 0x02) throw new Error("bad signature");
  const sLen = der[i + 1];
  const s = der.subarray(i + 2, i + 2 + sLen);
  const to32 = arr => {
    let a = arr;
    while (a.length && a[0] === 0) a = a.subarray(1);
    const out = new Uint8Array(32);
    out.set(a.subarray(Math.max(0, a.length - 32)), 32 - Math.min(32, a.length));
    return out;
  };
  return concatBytes([to32(r), to32(s)]);
}

export async function vapidToken({ privateJwk, aud, sub = VAPID_SUB, ttl = 12 * 3600 }) {
  const header = bytesToB64u(te.encode(JSON.stringify({ typ: "JWT", alg: "ES256" })));
  const payload = bytesToB64u(te.encode(JSON.stringify({
    aud,
    exp: Math.floor(Date.now() / 1000) + ttl,
    sub
  })));
  const input = `${header}.${payload}`;
  const key = await crypto.subtle.importKey("jwk", privateJwk, { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
  const sig = new Uint8Array(await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, key, te.encode(input)));
  // Web Crypto بيرجع التوقيع خام R||S (64 بايت)؛ بعض البيئات بترجعه DER — نتعامل مع الحالتين.
  const raw = sig.length === 64 ? sig : ecdsaDerToRaw(sig);
  return `${input}.${bytesToB64u(raw)}`;
}

// ===== قاعدة البيانات (D1) =====
export async function ensurePushTables(db) {
  await db.prepare("CREATE TABLE IF NOT EXISTS push_keys (id INTEGER PRIMARY KEY, public_key TEXT NOT NULL, private_jwk TEXT NOT NULL, created_at TEXT DEFAULT CURRENT_TIMESTAMP)").run();
  await db.prepare("CREATE TABLE IF NOT EXISTS push_subs (endpoint TEXT PRIMARY KEY, user_id TEXT NOT NULL DEFAULT '', p256dh TEXT NOT NULL, auth TEXT NOT NULL, tz TEXT NOT NULL DEFAULT 'UTC', schedule TEXT NOT NULL DEFAULT '[]', sent TEXT NOT NULL DEFAULT '{}', created_at TEXT DEFAULT CURRENT_TIMESTAMP, updated_at TEXT DEFAULT CURRENT_TIMESTAMP)").run();
  await db.prepare("CREATE TABLE IF NOT EXISTS push_meta (key TEXT PRIMARY KEY, value TEXT NOT NULL)").run();
}

export async function getVapidKeys(db) {
  await ensurePushTables(db);
  const row = await db.prepare("SELECT public_key, private_jwk FROM push_keys WHERE id = 1").first();
  if (row) return { publicKey: row.public_key, privateJwk: JSON.parse(row.private_jwk) };
  const keys = await generateVapidKeys();
  await db.prepare("INSERT INTO push_keys (id, public_key, private_jwk) VALUES (1, ?, ?)").bind(keys.publicKey, JSON.stringify(keys.privateJwk)).run();
  return keys;
}

// ===== الوقت المحلي حسب منطقة المستخدم =====
function localParts(epochMs, tz) {
  try {
    const fmt = new Intl.DateTimeFormat("en-CA", {
      timeZone: tz || "UTC",
      hourCycle: "h23",
      year: "numeric", month: "2-digit", day: "2-digit",
      hour: "2-digit", minute: "2-digit"
    });
    const parts = {};
    for (const p of fmt.formatToParts(new Date(epochMs))) parts[p.type] = p.value;
    return { date: `${parts.year}-${parts.month}-${parts.day}`, minutes: Number(parts.hour) * 60 + Number(parts.minute) };
  } catch {
    const d = new Date(epochMs);
    const pad = n => String(n).padStart(2, "0");
    return {
      date: `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`,
      minutes: d.getUTCHours() * 60 + d.getUTCMinutes()
    };
  }
}

function daysBetween(startDate, endDate) {
  const parse = s => { const [y, m, d] = s.split("-").map(Number); return Date.UTC(y, m - 1, d); };
  const days = [];
  for (let t = parse(startDate); t <= parse(endDate); t += 86400000) {
    const d = new Date(t);
    days.push(`${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}-${String(d.getUTCDate()).padStart(2, "0")}`);
  }
  return days;
}

// حساب الجرعات المستحقة بين وقتين محليين (من غير أي اتصال بقاعدة البيانات) — سهل اختباره.
export function dueDoses(schedule, start, end, sentMap = {}) {
  const days = daysBetween(start.date, end.date);
  const due = [];
  for (const dose of schedule) {
    const minutes = Number(dose.minutes);
    if (!Number.isFinite(minutes)) continue;
    for (const day of days) {
      if (day === start.date && minutes < start.minutes) continue;
      if (day === end.date && minutes > end.minutes) continue;
      const key = `${day}|${minutes}|${dose.medId}`;
      if (sentMap[key]) continue;
      due.push({ dose, key, day });
    }
  }
  return due;
}

// تأكيد جرعة معينة للسيرفر: لما المستخدم يضغط «أخدته»، بنعلم السيرفر
// إن الجرعة دي مش محتاج يبعتلها تنبيه تاني (حتى لو التطبيق كان مفتوح وقتها).
// key: نفس المفتاح اللي dueDoses بتستخدمه (day|minutes|medId).
export async function ackDose(db, endpoint, key) {
  await ensurePushTables(db);
  const stmt = await db.prepare("SELECT sent FROM push_subs WHERE endpoint = ?").bind(endpoint).first();
  if (!stmt) return { ok: false, reason: "no_subscription" };
  const sentMap = {};
  try { Object.assign(sentMap, JSON.parse(stmt.sent || "{}")); } catch { /* sent الفاسد يتعامل معه كأنه فاضي */ }
  sentMap[key] = 1;
  await db.prepare("UPDATE push_subs SET sent = ?, updated_at = CURRENT_TIMESTAMP WHERE endpoint = ?")
    .bind(JSON.stringify(sentMap), endpoint).run();
  return { ok: true };
}

// ===== إرسال التنبيهات المستحقة =====
// بتشتغل من أي مجدول خارجي (GitHub Actions / cron-job.org / أي HTTP scheduler):
// بتعيد إرسال أي جرعة بقت مستحقة من آخر مرة اتنده عليها المجدول، وكمان بتعمل إزالة للاشتراكات الميتة.
export async function dispatchDue(db, { dryRun = false } = {}) {
  await ensurePushTables(db);
  const now = Date.now();
  const meta = await db.prepare("SELECT value FROM push_meta WHERE key = 'last_run'").first();
  let lastRun = meta?.value ? Number(meta.value) : NaN;
  if (!Number.isFinite(lastRun)) lastRun = now - 5 * 60 * 1000;
  lastRun = Math.max(lastRun, now - MAX_CATCHUP_MS);

  const subs = (await db.prepare("SELECT endpoint, user_id, p256dh, auth, tz, schedule, sent FROM push_subs").all()).results || [];
  const keys = await getVapidKeys(db);
  const summary = { subscriptions: subs.length, due: 0, sent: 0, failed: 0, pruned: 0, dryRun };

  for (const sub of subs) {
    let schedule = [];
    try { schedule = JSON.parse(sub.schedule || "[]"); } catch { schedule = []; }
    if (!Array.isArray(schedule) || !schedule.length) continue;

    const start = localParts(lastRun, sub.tz);
    const end = localParts(now, sub.tz);
    const days = daysBetween(start.date, end.date);
    const sentMap = {};
    try { Object.assign(sentMap, JSON.parse(sub.sent || "{}")); } catch { /* sent الفاسد يتعامل معه كأنه فاضي */ }

    const due = dueDoses(schedule, start, end, sentMap);
    if (!due.length) continue;
    summary.due += due.length;
    if (dryRun) continue;

    const aud = (() => { try { return new URL(sub.endpoint).origin; } catch { return "https://fcm.googleapis.com"; } })();
    const jwt = await vapidToken({ privateJwk: keys.privateJwk, aud });
    let dead = false;
    for (const item of due) {
      const title = `وقت دواء ${item.dose.name || ""}`.trim();
      const body = `${item.dose.label || ""} — ${item.dose.dose || ""}`.replace(/\s+-\s*$/, "").trim();
      try {
        const encrypted = await encryptPayload({
          uaPublic: b64uToBytes(sub.p256dh),
          auth: b64uToBytes(sub.auth),
          payload: te.encode(JSON.stringify({ title, body, url: "/" }))
        });
        const res = await fetch(sub.endpoint, {
          method: "POST",
          headers: {
            "Content-Type": "application/octet-stream",
            "Content-Encoding": "aes128gcm",
            "Authorization": `WebPush ${jwt}`,
            "TTL": "3600",
            "Urgency": "high"
          },
          body: encrypted
        });
        if (res.ok) { sentMap[item.key] = 1; summary.sent++; }
        else {
          summary.failed++;
          if (res.status === 404 || res.status === 410) { dead = true; break; }
        }
      } catch { summary.failed++; }
    }

    // تنضيف المفاتيح القديمة (الاحتفاظ بـ 3 أيام) حتى العمود ما يكبرش.
    const cutoff = days[Math.max(0, days.length - 4)];
    const pruned = {};
    for (const [k, v] of Object.entries(sentMap)) {
      const day = k.split("|")[0];
      if (!cutoff || day >= cutoff) pruned[k] = v;
    }
    summary.pruned += Object.keys(sentMap).length - Object.keys(pruned).length;

    if (dead) {
      await db.prepare("DELETE FROM push_subs WHERE endpoint = ?").bind(sub.endpoint).run();
    } else {
      await db.prepare("UPDATE push_subs SET sent = ?, updated_at = CURRENT_TIMESTAMP WHERE endpoint = ?").bind(JSON.stringify(pruned), sub.endpoint).run();
    }
  }

  if (!dryRun) {
    await db.prepare("INSERT INTO push_meta (key, value) VALUES ('last_run', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").bind(String(now)).run();
  }
  return summary;
}
