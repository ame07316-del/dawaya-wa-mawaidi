// مكتبة Firebase Cloud Messaging (FCM HTTP v1) المشتركة بين Vercel و Cloudflare Pages.
// تعمل بـ Web Crypto API بدون أي مكتبات خارجية (متوافقة مع Node 18+ و Cloudflare Workers).
import { bytesToB64u, dueDoses } from "./push-lib.js";

const te = new TextEncoder();
const MAX_CATCHUP_MS = 30 * 60 * 1000;
const OAUTH_TOKEN_URL = "https://oauth2.googleapis.com/token";
const FCM_SCOPE = "https://www.googleapis.com/auth/firebase.messaging";

let cachedAccessToken = null;
let cachedAccessTokenExp = 0;

// ===== قراءة إعدادات Firebase من متغيرات البيئة =====
export function getFirebasePublicConfig(env = {}) {
  const apiKey = String(env.FIREBASE_API_KEY || "").trim();
  const authDomain = String(env.FIREBASE_AUTH_DOMAIN || "").trim();
  const projectId = String(env.FIREBASE_PROJECT_ID || "").trim();
  const messagingSenderId = String(env.FIREBASE_MESSAGING_SENDER_ID || "").trim();
  const appId = String(env.FIREBASE_APP_ID || "").trim();
  const vapidKey = String(env.FIREBASE_VAPID_KEY || "").trim();
  const configured = Boolean(apiKey && projectId && messagingSenderId && appId && vapidKey);
  return {
    configured,
    config: configured ? {
      apiKey,
      authDomain: authDomain || `${projectId}.firebaseapp.com`,
      projectId,
      messagingSenderId,
      appId
    } : null,
    vapidKey: configured ? vapidKey : ""
  };
}

export function parseServiceAccount(env = {}) {
  const raw = String(env.FIREBASE_SERVICE_ACCOUNT || "").trim();
  if (raw) {
    try {
      const jsonStr = raw.startsWith("{") ? raw : atob(raw);
      const parsed = JSON.parse(jsonStr);
      if (parsed.project_id && parsed.client_email && parsed.private_key) {
        return {
          projectId: String(parsed.project_id).trim(),
          clientEmail: String(parsed.client_email).trim(),
          privateKey: String(parsed.private_key).replace(/\\n/g, "\n")
        };
      }
    } catch { /* fallback to individual env vars */ }
  }
  const projectId = String(env.FIREBASE_PROJECT_ID || "").trim();
  const clientEmail = String(env.FIREBASE_CLIENT_EMAIL || "").trim();
  const privateKey = String(env.FIREBASE_PRIVATE_KEY || "").replace(/\\n/g, "\n").trim();
  if (projectId && clientEmail && privateKey) {
    return { projectId, clientEmail, privateKey };
  }
  return null;
}

// ===== استيراد المفتاح الخاص PEM (PKCS#8) وتوقيع RS256 JWT =====
function pemToDer(pem) {
  const b64 = String(pem || "")
    .replace(/-----BEGIN [^-]+-----/g, "")
    .replace(/-----END [^-]+-----/g, "")
    .replace(/\s+/g, "");
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

export async function signGoogleJwt(serviceAccount, nowSec = Math.floor(Date.now() / 1000)) {
  const header = bytesToB64u(te.encode(JSON.stringify({ alg: "RS256", typ: "JWT" })));
  const payload = bytesToB64u(te.encode(JSON.stringify({
    iss: serviceAccount.clientEmail,
    scope: FCM_SCOPE,
    aud: OAUTH_TOKEN_URL,
    iat: nowSec,
    exp: nowSec + 3600
  })));
  const input = `${header}.${payload}`;
  const key = await crypto.subtle.importKey(
    "pkcs8",
    pemToDer(serviceAccount.privateKey),
    { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const sig = new Uint8Array(await crypto.subtle.sign("RSASSA-PKCS1-v1_5", key, te.encode(input)));
  return `${input}.${bytesToB64u(sig)}`;
}

export async function createGoogleAccessToken(serviceAccount, fetchImpl = fetch) {
  const now = Math.floor(Date.now() / 1000);
  if (cachedAccessToken && cachedAccessTokenExp > now + 120) {
    return cachedAccessToken;
  }
  const assertion = await signGoogleJwt(serviceAccount, now);
  const body = new URLSearchParams({
    grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
    assertion
  });
  const res = await fetchImpl(OAUTH_TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: body.toString()
  });
  const data = await res.json().catch(() => null);
  if (!res.ok || !data?.access_token) {
    throw new Error(data?.error_description || data?.error || `OAuth HTTP ${res.status}`);
  }
  cachedAccessToken = data.access_token;
  cachedAccessTokenExp = now + Number(data.expires_in || 3600);
  return cachedAccessToken;
}

// ===== إرسال إشعار واحد عبر FCM HTTP v1 =====
export async function sendFcmMessage({ projectId, accessToken, token, title, body, url = "/" }, fetchImpl = fetch) {
  const endpoint = `https://fcm.googleapis.com/v1/projects/${encodeURIComponent(projectId)}/messages:send`;
  const res = await fetchImpl(endpoint, {
    method: "POST",
    headers: {
      "Authorization": `Bearer ${accessToken}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      message: {
        token,
        notification: { title, body },
        data: { title, body, url },
        webpush: {
          headers: { Urgency: "high", TTL: "3600" },
          notification: {
            title,
            body,
            icon: "/icon-192.png",
            badge: "/icon-192.png",
            tag: "dawaya-reminder",
            renotify: true,
            dir: "rtl",
            lang: "ar"
          },
          fcm_options: { link: url }
        }
      }
    })
  });
  if (res.ok) return { ok: true, dead: false };
  const errData = await res.json().catch(() => null);
  const errCode = errData?.error?.details?.find(d => d.errorCode)?.errorCode || errData?.error?.status || "";
  const dead = res.status === 404 || errCode === "UNREGISTERED" || errCode === "INVALID_ARGUMENT";
  return { ok: false, dead, status: res.status, error: errCode || `FCM HTTP ${res.status}` };
}

// ===== جداول قاعدة البيانات =====
export async function ensureFcmTables(db) {
  await db.prepare(
    `CREATE TABLE IF NOT EXISTS fcm_tokens (
      token TEXT PRIMARY KEY,
      user_id TEXT NOT NULL DEFAULT '',
      tz TEXT NOT NULL DEFAULT 'UTC',
      schedule TEXT NOT NULL DEFAULT '[]',
      sent TEXT NOT NULL DEFAULT '{}',
      created_at TEXT DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT DEFAULT CURRENT_TIMESTAMP
    )`
  ).run();
  await db.prepare("CREATE TABLE IF NOT EXISTS push_meta (key TEXT PRIMARY KEY, value TEXT NOT NULL)").run();
}

export async function ackFcmDose(db, token, key) {
  await ensureFcmTables(db);
  const row = await db.prepare("SELECT sent FROM fcm_tokens WHERE token = ?").bind(token).first();
  if (!row) return { ok: false, reason: "no_token" };
  const sentMap = {};
  try { Object.assign(sentMap, JSON.parse(row.sent || "{}")); } catch { /* ignore */ }
  sentMap[key] = 1;
  await db.prepare("UPDATE fcm_tokens SET sent = ?, updated_at = CURRENT_TIMESTAMP WHERE token = ?")
    .bind(JSON.stringify(sentMap), token).run();
  return { ok: true };
}

// ===== أدوات الوقت المحلي =====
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

// ===== إرسال التنبيهات المستحقة عبر FCM =====
export async function dispatchFcmDue(db, serviceAccount, { dryRun = false, fetchImpl = fetch } = {}) {
  await ensureFcmTables(db);
  const now = Date.now();
  const meta = await db.prepare("SELECT value FROM push_meta WHERE key = 'fcm_last_run'").first();
  let lastRun = meta?.value ? Number(meta.value) : NaN;
  if (!Number.isFinite(lastRun)) lastRun = now - 5 * 60 * 1000;
  lastRun = Math.max(lastRun, now - MAX_CATCHUP_MS);

  const rows = (await db.prepare("SELECT token, user_id, tz, schedule, sent FROM fcm_tokens").all()).results || [];
  const summary = { tokens: rows.length, due: 0, sent: 0, failed: 0, pruned: 0, dryRun };

  let accessToken = null;
  if (!dryRun && rows.length > 0 && serviceAccount) {
    accessToken = await createGoogleAccessToken(serviceAccount, fetchImpl);
  }

  for (const row of rows) {
    let schedule = [];
    try { schedule = JSON.parse(row.schedule || "[]"); } catch { schedule = []; }
    if (!Array.isArray(schedule) || !schedule.length) continue;

    const start = localParts(lastRun, row.tz);
    const end = localParts(now, row.tz);
    const days = daysBetween(start.date, end.date);
    const sentMap = {};
    try { Object.assign(sentMap, JSON.parse(row.sent || "{}")); } catch { /* ignore */ }

    const due = dueDoses(schedule, start, end, sentMap);
    if (!due.length) continue;
    summary.due += due.length;
    if (dryRun || !accessToken) continue;

    let dead = false;
    for (const item of due) {
      const title = `وقت دواء ${item.dose.name || ""}`.trim();
      const body = `${item.dose.label || ""} — ${item.dose.dose || ""}`.replace(/\s+[-—]\s*$/, "").trim();
      try {
        const res = await sendFcmMessage({
          projectId: serviceAccount.projectId,
          accessToken,
          token: row.token,
          title,
          body,
          url: "/"
        }, fetchImpl);
        if (res.ok) {
          sentMap[item.key] = 1;
          summary.sent++;
        } else {
          summary.failed++;
          if (res.dead) { dead = true; break; }
        }
      } catch {
        summary.failed++;
      }
    }

    const cutoff = days[Math.max(0, days.length - 4)];
    const pruned = {};
    for (const [k, v] of Object.entries(sentMap)) {
      const day = k.split("|")[0];
      if (!cutoff || day >= cutoff) pruned[k] = v;
    }
    summary.pruned += Object.keys(sentMap).length - Object.keys(pruned).length;

    if (dead) {
      await db.prepare("DELETE FROM fcm_tokens WHERE token = ?").bind(row.token).run();
    } else {
      await db.prepare("UPDATE fcm_tokens SET sent = ?, updated_at = CURRENT_TIMESTAMP WHERE token = ?")
        .bind(JSON.stringify(pruned), row.token).run();
    }
  }

  if (!dryRun) {
    await db.prepare(
      "INSERT INTO push_meta (key, value) VALUES ('fcm_last_run', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value"
    ).bind(String(now)).run();
  }

  return summary;
}
