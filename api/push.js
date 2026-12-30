function isAllowedPushEndpoint(v){try{const u=new URL(v);return u.protocol==="https:"&&/(^|\.)(googleapis\.com|push\.services\.mozilla\.com|notify\.windows\.com|push\.apple\.com)$/.test(u.hostname)}catch{return false}}
// واجهة الإشعارات في Vercel (Firebase FCM + Web Push) — تتصل بقاعدة بيانات Cloudflare D1 عبر HTTP API.
import { ensurePushTables, getVapidKeys, dispatchDue, ackDose } from "../vendor/push-lib.js";
import { ensureFcmTables, getFirebasePublicConfig, parseServiceAccount, dispatchFcmDue, ackFcmDose } from "../vendor/fcm-lib.js";

function createD1HttpClient({ accountId, apiToken, databaseId }) {
  const endpoint = `https://api.cloudflare.com/client/v4/accounts/${accountId}/d1/database/${databaseId}/query`;

  async function query(sql, params = []) {
    const res = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${apiToken}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({ sql, params })
    });
    const data = await res.json().catch(() => null);
    if (!res.ok || !data?.success) {
      const msg = data?.errors?.[0]?.message || `D1 HTTP ${res.status}`;
      throw new Error(msg);
    }
    const first = Array.isArray(data.result) ? data.result[0] : data.result;
    return first?.results || [];
  }

  return {
    prepare(sql) {
      let bound = [];
      const stmt = {
        bind(...args) {
          bound = args;
          return stmt;
        },
        async first() {
          const rows = await query(sql, bound);
          return rows[0] || null;
        },
        async all() {
          const results = await query(sql, bound);
          return { results };
        },
        async run() {
          await query(sql, bound);
          return { success: true };
        }
      };
      return stmt;
    }
  };
}

function getDb() {
  const accountId = process.env.CLOUDFLARE_ACCOUNT_ID;
  const apiToken = process.env.CLOUDFLARE_API_TOKEN;
  const databaseId = process.env.CLOUDFLARE_D1_DATABASE_ID;
  if (!accountId || !apiToken || !databaseId) return null;
  return createD1HttpClient({ accountId, apiToken, databaseId });
}

export default async function handler(req, res) {
  const db = getDb();
  if (!db) {
    return res.status(503).json({ error: "متغيرات Cloudflare D1 غير مضبوطة في Vercel" });
  }

  if (req.method === "GET") {
    const fcm = getFirebasePublicConfig(process.env);
    try {
      const keys = await getVapidKeys(db);
      return res.status(200).json({ publicKey: keys.publicKey, fcm });
    } catch {
      if (fcm.configured) return res.status(200).json({ publicKey: "", fcm });
      return res.status(500).json({ error: "تعذر تجهيز مفتاح التنبيهات" });
    }
  }

  if (req.method !== "POST") {
    return res.status(405).json({ error: "الطريقة غير مدعومة" });
  }

  const body = typeof req.body === "string" ? (() => { try { return JSON.parse(req.body); } catch { return null; } })() : (req.body || {});
  if (!body || typeof body !== "object") {
    return res.status(400).json({ error: "طلب غير صالح" });
  }

  const action = String(body.action || "");
  await ensurePushTables(db);
  await ensureFcmTables(db);

  if (action === "fcm_subscribe" || action === "fcm_sync") {
    const token = String(body.token || "").trim();
    if (!token || token.length < 20) {
      return res.status(400).json({ error: "رمز الجهاز (Device Token) غير صالح" });
    }
    const tz = String(body.tz || "UTC").slice(0, 64);
    const userId = String(body.userId || "").slice(0, 128);
    const schedule = Array.isArray(body.schedule) ? body.schedule : [];
    const scheduleJson = JSON.stringify(schedule.slice(0, 200));

    if (action === "fcm_subscribe") {
      await db.prepare(
        `INSERT INTO fcm_tokens (token, user_id, tz, schedule, updated_at)
         VALUES (?, ?, ?, ?, CURRENT_TIMESTAMP)
         ON CONFLICT(token) DO UPDATE SET
           user_id = excluded.user_id,
           tz = excluded.tz,
           schedule = excluded.schedule,
           updated_at = CURRENT_TIMESTAMP`
      ).bind(token, userId, tz, scheduleJson).run();
      return res.status(200).json({ ok: true });
    }

    await db.prepare(
      `UPDATE fcm_tokens SET user_id = ?, tz = ?, schedule = ?, updated_at = CURRENT_TIMESTAMP WHERE token = ?`
    ).bind(userId, tz, scheduleJson, token).run();
    return res.status(200).json({ ok: true });
  }

  if (action === "fcm_unsubscribe") {
    const token = String(body.token || "").trim();
    if (token) {
      await db.prepare("DELETE FROM fcm_tokens WHERE token = ?").bind(token).run();
    }
    return res.status(200).json({ ok: true });
  }

  if (action === "fcm_ack") {
    const token = String(body.token || "").trim();
    const key = String(body.key || "").trim();
    if (!token || !key) return res.status(400).json({ error: "token و key مطلوبين" });
    try {
      const result = await ackFcmDose(db, token, key);
      return res.status(200).json({ ok: true, ...result });
    } catch {
      return res.status(500).json({ error: "تعذر تأكيد الجرعة" });
    }
  }

  if (action === "subscribe" || action === "sync") {
    const sub = body.subscription || {};
    const endpoint = String(sub.endpoint || body.endpoint || "").trim();
    if (!endpoint || !isAllowedPushEndpoint(endpoint)) {
      return res.status(400).json({ error: "رابط الاشتراك غير صالح" });
    }
    const p256dh = String(sub.keys?.p256dh || "").trim();
    const auth = String(sub.keys?.auth || "").trim();
    const tz = String(body.tz || "UTC").slice(0, 64);
    const userId = String(body.userId || "").slice(0, 128);
    const schedule = Array.isArray(body.schedule) ? body.schedule : [];
    const scheduleJson = JSON.stringify(schedule.slice(0, 200));

    if (action === "subscribe") {
      if (!p256dh || !auth) return res.status(400).json({ error: "مفاتيح الاشتراك ناقصة" });
      await db.prepare(
        `INSERT INTO push_subs (endpoint, user_id, p256dh, auth, tz, schedule, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
         ON CONFLICT(endpoint) DO UPDATE SET
           user_id = excluded.user_id,
           p256dh = excluded.p256dh,
           auth = excluded.auth,
           tz = excluded.tz,
           schedule = excluded.schedule,
           updated_at = CURRENT_TIMESTAMP`
      ).bind(endpoint, userId, p256dh, auth, tz, scheduleJson).run();
      return res.status(200).json({ ok: true });
    }

    await db.prepare(
      `UPDATE push_subs SET user_id = ?, tz = ?, schedule = ?, updated_at = CURRENT_TIMESTAMP WHERE endpoint = ?`
    ).bind(userId, tz, scheduleJson, endpoint).run();
    return res.status(200).json({ ok: true });
  }

  if (action === "unsubscribe") {
    const endpoint = String(body.endpoint || "").trim();
    if (endpoint) {
      await db.prepare("DELETE FROM push_subs WHERE endpoint = ?").bind(endpoint).run();
    }
    return res.status(200).json({ ok: true });
  }

  if (action === "ack") {
    const endpoint = String(body.endpoint || "").trim();
    const key = String(body.key || "").trim();
    if (!endpoint || !key) return res.status(400).json({ error: "endpoint و key مطلوبين" });
    try {
      const result = await ackDose(db, endpoint, key);
      return res.status(200).json({ ok: true, ...result });
    } catch {
      return res.status(500).json({ error: "تعذر تأكيد الجرعة" });
    }
  }

  if (action === "dispatch") {
    const secret = process.env.PUSH_CRON_SECRET;
    if (!secret) {
      return res.status(503).json({ error: "الخدمة غير متاحة مؤقتًا" });
    }
    const authHeader = req.headers.authorization || "";
    const bearer = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
    const provided = req.headers["x-push-secret"] || bearer;
    if (provided !== secret) {
      return res.status(401).json({ error: "غير مصرح" });
    }
    const dryRun = Boolean(body.dryRun);
    const serviceAccount = parseServiceAccount(process.env);
    const fcm = serviceAccount ? await dispatchFcmDue(db, serviceAccount, { dryRun }) : { configured: false };
    const webpush = await dispatchDue(db, { dryRun });
    return res.status(200).json({ ok: true, fcm, webpush, ...webpush });
  }

  return res.status(400).json({ error: "عملية غير مدعومة" });
}
