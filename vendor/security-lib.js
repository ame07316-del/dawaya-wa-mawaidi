const buckets = new Map();
export function clientIp(headers) {
  const get = n => typeof headers?.get === "function" ? headers.get(n) : headers?.[n];
  return String(get("cf-connecting-ip") || get("x-real-ip") || String(get("x-forwarded-for") || "").split(",")[0] || "unknown").trim().slice(0, 64);
}
export function rateLimit(key, limit, windowMs) {
  const now = Date.now();
  let b = buckets.get(key);
  if (!b || b.reset <= now) b = { count: 0, reset: now + windowMs };
  b.count += 1; buckets.set(key, b);
  if (buckets.size > 5000) for (const [k, v] of buckets) if (v.reset <= now) buckets.delete(k);
  return { ok: b.count <= limit, retryAfter: Math.max(1, Math.ceil((b.reset - now) / 1000)) };
}
export function originOk(requestUrl, origin) {
  if (!origin) return true;
  try { return new URL(origin).host === new URL(requestUrl).host; } catch { return false; }
}
export const text = (v, max) => String(v ?? "").replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, max);
export function cleanSchedule(v) {
  if (!Array.isArray(v)) return [];
  return v.slice(0, 60).map(x => ({
    medId: text(x?.medId, 64), name: text(x?.name, 80), dose: text(x?.dose, 80),
    minutes: Math.max(0, Math.min(1439, Math.trunc(Number(x?.minutes) || 0))), label: text(x?.label, 24)
  })).filter(x => x.name);
}
export function cleanSnapshot(v) {
  const p = v && typeof v === "object" ? v : {};
  return {
    name: text(p.name, 80) || "والدك",
    weekly: Array.isArray(p.weekly) ? p.weekly.slice(0, 7).map(n => Math.max(0, Math.min(100, Math.round(Number(n) || 0)))) : [],
    meds: Array.isArray(p.meds) ? p.meds.slice(0, 30).map(m => ({
      id: text(m?.id, 40), name: text(m?.name, 80), dose: text(m?.dose, 80), type: text(m?.type, 24),
      repeat: text(m?.repeat, 40), alert: text(m?.alert, 40),
      qty: Math.max(0, Math.min(10000, Math.round(Number(m?.qty) || 0))),
      times: Array.isArray(m?.times) ? m.times.slice(0, 8).map(t => text(t, 24)) : [],
      rawTimes: Array.isArray(m?.rawTimes) ? m.rawTimes.slice(0, 8).map(t => ({ id: text(t?.id, 60), time: /^\d{2}:\d{2}$/.test(String(t?.time || "")) ? String(t.time) : "09:00", period: text(t?.period, 20) || "صباحًا" })) : [],
      takenTimes: m?.takenTimes && typeof m.takenTimes === "object" ? Object.fromEntries(Object.entries(m.takenTimes).slice(0, 40).map(([k, v]) => [text(k, 80), Boolean(v)])) : {},
      takenToday: Math.max(0, Math.min(8, Math.round(Number(m?.takenToday) || 0))),
      totalToday: Math.max(0, Math.min(8, Math.round(Number(m?.totalToday) || 0)))
    })).filter(m => m.name) : [],
    appts: Array.isArray(p.appts) ? p.appts.slice(0, 30).map(a => ({
      id: text(a?.id, 40), title: text(a?.title, 100), when: text(a?.when, 80), day: text(a?.day, 40),
      time: text(a?.time, 40), time24: /^\d{2}:\d{2}$/.test(String(a?.time24 || "")) ? String(a.time24) : "", place: text(a?.place, 100), date: text(a?.date, 20), status: text(a?.status, 40)
    })).filter(a => a.title) : [],
    updatedAt: Date.now()
  };
}
export function cleanMedications(v) {
  if (!Array.isArray(v)) return [];
  return v.slice(0, 30).map(m => ({
    name: text(m?.name, 100), dose: text(m?.dose, 120),
    time: /^([01]\d|2[0-3]):[0-5]\d$/.test(String(m?.time || "")) ? String(m.time) : "",
    frequencyHours: [4, 6, 8, 12, 24].includes(Number(m?.frequencyHours)) ? Number(m.frequencyHours) : 0,
    qty: Math.max(0, Math.min(10000, Math.round(Number(m?.qty) || 30)))
  })).filter(m => m.name);
}
export async function sha256(value) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(String(value)));
  return [...new Uint8Array(digest)].map(b => b.toString(16).padStart(2, "0")).join("");
}
export function randomSecret() {
  const b = crypto.getRandomValues(new Uint8Array(32));
  return [...b].map(x => x.toString(16).padStart(2, "0")).join("");
}
export async function secretMatches(provided, expectedHash) {
  if (!provided || !expectedHash) return false;
  const actual = await sha256(provided);
  let diff = actual.length ^ expectedHash.length;
  for (let i = 0; i < Math.min(actual.length, expectedHash.length); i++) diff |= actual.charCodeAt(i) ^ expectedHash.charCodeAt(i);
  return diff === 0;
}
export function allowedPushEndpoint(v) {
  try {
    const u = new URL(v);
    return u.protocol === "https:" && v.length <= 2048 && /(^|\.)(googleapis\.com|push\.services\.mozilla\.com|notify\.windows\.com|push\.apple\.com)$/.test(u.hostname);
  } catch { return false; }
}
