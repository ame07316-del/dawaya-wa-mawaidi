"use strict"; window.addEventListener("error", e => { const d = document.createElement("div"); d.style.cssText = "position:fixed;inset:auto 12px 12px;z-index:9999;background:#fff;color:#900;padding:12px;border:2px solid #900"; d.textContent = "خطأ: " + (e.message || ""); document.body.appendChild(d); });

const $ = s => document.querySelector(s);
const app = $("#app");
const nav = $("#nav");
const topbar = $("#topbar");

const I = {
  home: '<path d="M3 11 12 3l9 8"/><path d="M5 10v11h14V10"/><path d="M10 21v-6h4v6"/>',
  pill: '<rect x="3" y="9" width="18" height="7" rx="3.5" transform="rotate(-45 12 12)"/><path d="m8.5 8.5 7 7"/>',
  cal: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c1.5-4 5-6 8-6s6.5 2 8 6"/>',
  cam: '<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  check: '<circle cx="12" cy="12" r="9"/><path d="m8.5 12.5 2.5 2.5 5-5.5"/>',
  bell: '<path d="M6 16v-5a6 6 0 0 1 12 0v5l1.5 3h-15z"/><path d="M10 21a2 2 0 0 0 4 0"/>',
  vol: '<path d="M4 10v4h4l5 4V6l-5 4z"/><path d="M16 9a4 4 0 0 1 0 6M18.5 6.5a8 8 0 0 1 0 11"/>',
  chart: '<path d="M4 4v16h16"/><path d="m7 15 4-5 3 3 5-7"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  back: '<path d="m9 5 7 7-7 7"/>',
  edit: '<path d="m4 16-.8 4.8L8 20l11-11-4-4z"/><path d="m13.5 6.5 4 4"/>',
  trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 14h10l1-14M10 11v6M14 11v6"/>',
  half: '<circle cx="12" cy="12" r="9"/><path d="M12 3a9 9 0 0 1 0 18z" fill="currentColor" stroke="none"/>',
  heart: '<path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8L12 21l8.8-8.6a5.5 5.5 0 0 0 0-7.8z"/>',
  alert: '<path d="M12 3 2.5 20h19z"/><path d="M12 9v5M12 17.5v.1"/>',
  lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
  play: '<path d="M7 4.5v15l13-7.5z"/>',
  arrow: '<path d="M19 12H5M11 18l-6-6 6-6"/>'
};
const ic = (name, cls = "") => `<svg class="ic ${cls}" viewBox="0 0 24 24" aria-hidden="true">${I[name] || I.user}</svg>`;
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const clone = value => JSON.parse(JSON.stringify(value));

// بيانات العرض التجريبي — بتظهر بعلامة واضحة في «الوضع التجريبي» فقط، ومش بتتحفظ لمستخدم جديد.
const demoData = {
  meds: [
    { id: 1, name: "أماريل 2 مجم", dose: "قرص واحد قبل الفطار", times: [{ id: "d1t1", time: "09:00", period: "صباحًا" }], qty: 12, repeat: "كل يوم" },
    { id: 2, name: "فيتامين د 1000 وحدة", dose: "كبسولة واحدة", times: [{ id: "d2t1", time: "14:00", period: "ظهرًا" }], qty: 6, repeat: "كل يوم", doneToday: true },
    { id: 3, name: "كونكور 5 مجم", dose: "قرص واحد بعد الأكل", times: [{ id: "d3t1", time: "20:00", period: "مساءً" }], qty: 18, repeat: "كل يوم" }
  ],
  appts: [
    { id: 1, title: "دكتور القلب", when: "بكرة 6:00 مساءً", day: "بكرة", time: "6:00 م", place: "عيادة الدق", status: "القادم" },
    { id: 2, title: "تحليل سكر صايم", when: "السبت 9:00 صباحًا", day: "السبت", time: "9:00 ص", place: "معمل المختبر", status: "محجوز" },
    { id: 3, title: "مراجعة الضغط", when: "الأحد 11:30 صباحًا", day: "الأحد", time: "11:30 ص", place: "الوحدة الصحية", status: "محجوز" }
  ],
  weekly: [100, 93, 100, 71, 100, 86, 100]
};

const STATE_VERSION = 3;
const blankState = () => ({
  v: STATE_VERSION,
  meds: [],
  appts: [],
  weekly: [0, 0, 0, 0, 0, 0, 0],
  role: "elder",
  demo: false,
  started: false,
  notified: {}
});

function todayKey(d = new Date()) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
// التاريخ يرجع فهرس أسبوع السبت → الجمعة زي الرسم اللي في التحليلات.
function dayIndexOf(date) {
  const d = new Date(date + "T00:00:00");
  return (d.getDay() + 1) % 7;
}
// تحويل كتابة الميعاد العربي ("9:00 صباحًا"، "2:00 ظهرًا"، "8:00 م") ل صيغة داخلية.
function parseTimeText(text) {
  const t = String(text || "").trim();
  const m = t.match(/(\d{1,2})(?::(\d{2}))?/);
  if (!m) return null;
  const hh = String(+m[1]).padStart(2, "0");
  const mm = m[2] || "00";
  let period = "صباحًا";
  if (t.includes("مساء") || t.trim().endsWith("م")) period = "مساءً";
  else if (t.includes("ظهر")) period = "ظهرًا";
  else if (t.includes("صباح") || t.trim().endsWith("ص")) period = "صباحًا";
  // لو كتب وقت 24 ساعة من غير كلمة (مثلاً 20:00)، نعتبره مساء.
  if (+m[1] >= 12 && period === "صباحًا" && !t.includes("صباح")) period = "مساءً";
  return { hh, mm, hhmm: `${hh}:${mm}`, period };
}
// تحويل الـ slot ل دقائق من فجر اليوم (عشان نقارن مع وقت النظام).
function slotMinutes(slot) {
  const parts = String(slot.time || "09:00").split(":").map(Number);
  let h = Number(parts[0]) || 0;
  const minutes = Number(parts[1]) || 0;
  if ((slot.period === "مساءً" || slot.period === "ظهرًا") && h < 12) h += 12;
  return h * 60 + minutes;
}
// عرض الـ slot بطريقة سهلة ("9:00 ص"، "2:00 م").
function fmtSlot(slot) {
  const mins = slotMinutes(slot);
  const h12 = Math.floor(mins / 60) % 12 || 12;
  return `${h12}:${String(mins % 60).padStart(2, "0")} ${slot.period === "صباحًا" ? "ص" : "م"}`;
}
const doseSlots = m => Array.isArray(m.times) ? m.times : [];
const takenKey = (date, slot) => `${date}|${slot.time}|${slot.period}`;
const isTaken = (m, slot, date) => Boolean(m.takenTimes && m.takenTimes[takenKey(date, slot)]);
const slotsTaken = (m, date) => doseSlots(m).filter(s => isTaken(m, s, date)).length;
// الجرعة الجاية للدواء: الميعاد الجاي اللي لسه متاخدش النهاردة، أو الأول لو فاته.
function nextDose(m, now = new Date()) {
  const slots = doseSlots(m);
  if (!slots.length) return null;
  const date = todayKey(now);
  const nowMin = now.getHours() * 60 + now.getMinutes();
  const sorted = [...slots].sort((a, b) => slotMinutes(a) - slotMinutes(b));
  const upcoming = sorted.filter(s => !isTaken(m, s, date) && slotMinutes(s) >= nowMin);
  const missedEarly = sorted.filter(s => !isTaken(m, s, date) && slotMinutes(s) < nowMin); if (missedEarly.length) return { slot: missedEarly[0], missed: true }; if (upcoming.length) return { slot: upcoming[0], missed: false };
  const missed = sorted.filter(s => !isTaken(m, s, date));
  if (missed.length) return { slot: missed[0], missed: true };
  return null; // كل جرعات النهاردة اتأكدت
}
// تحويل بيانات قديمة (v2) فيها وقت واحد لكل دواء ل الصيغة الجديدة اللي فيها مياعات متعددة.
function migrateState(data) {
  const s = { ...blankState(), ...data };
  if (!Array.isArray(s.meds)) s.meds = [];
  s.meds = s.meds.map(m => {
    if (Array.isArray(m.times) && m.times.length) {
      return { ...m, times: m.times.map((t, i) => ({ id: t.id || `${m.id}-t${i}`, time: String(t.time || "").slice(0, 5), period: t.period || "صباحًا" })), takenTimes: m.takenTimes || {} };
    }
    const parsed = parseTimeText(m.time);
    return { ...m, times: parsed ? [{ id: `${m.id}-t1`, time: parsed.hhmm, period: parsed.period }] : [], takenTimes: {} };
  });
  return s;
}

let S;
try {
  const saved = JSON.parse(localStorage.getItem("dawaya"));
  // أي بيانات قديمة (v1) كانت بيانات عرض، فبنا نبدأ بحساب نضيف بدل ما نعرض أدوية مش بتاعة المستخدم.
  S = saved && saved.v === STATE_VERSION ? { ...blankState(), ...saved } : saved && saved.v === 2 ? migrateState(saved) : blankState();
} catch { S = blankState(); }
S.meds = Array.isArray(S.meds) ? S.meds : [];
S.appts = Array.isArray(S.appts) ? S.appts : [];
S.weekly = Array.isArray(S.weekly) && S.weekly.length === 7 ? S.weekly : blankState().weekly;
S.demo = Boolean(S.demo);
S.started = Boolean(S.started);
S.notified = S.notified && typeof S.notified === "object" ? S.notified : {};
if (!["elder", "son"].includes(S.role)) S.role = "elder";

const save = () => {
  localStorage.setItem("dawaya", JSON.stringify(S)); try { syncLink(); } catch {};
  if (typeof syncPushSubscription === "function") {
    clearTimeout(pushSyncTimer);
    pushSyncTimer = setTimeout(() => syncPushSubscription(), 1200);
  }
};
let view = "welcome";
let googleUser = null;
let googleCredential = null;
let editId = null;
let filter = "الأسبوع";
let photo = null;
let stream = null;
let review = null;
let reviewEdit = null;
let googleInit = false;
let googleCfg = null;
let googleSessionChecked = false;
let adminAuthenticated = false;
let adminData = null;
let adminLoading = false;
let adminSessionChecked = false;
let adminCheckStarted = false;
let adminError = "";
let deleteLoading = false;
let deleteError = "";
let readLoading = false;
let readError = "";
let readErrorHint = "";
let ocrCheck = null;
let camError = "";
let camBusy = false;

const emptyMed = { id: 0, name: "مفيش أدوية محفوظة", dose: "ضيف دواء للبدء", times: [], time: "—", timeShort: "—", qty: 0, takenTimes: {} };
const hasMeds = () => Array.isArray(S.meds) && S.meds.length > 0;
// الدواء اللي جيته الجرعة الجاية الأقرب (بيتعامل مع مياعات متعددة).
const next = () => {
  if (!hasMeds()) return emptyMed;
  const withDose = S.meds.map(m => ({ m, d: nextDose(m) })).filter(x => x.d);
  if (!withDose.length) return S.meds[0];
  const soonest = withDose.sort((a, b) => slotMinutes(a.d.slot) - slotMinutes(b.d.slot))[0];
  return soonest.m;
};
const shortTime = m => {
  const slots = doseSlots(m);
  if (slots.length) return slots.slice().sort((a, b) => slotMinutes(a) - slotMinutes(b)).map(fmtSlot).join(" · ");
  return String(m.time || "—").replace("صباحًا", "ص").replace("مساءً", "م").replace("ظهرًا", "م").replace(/\s+/g, " ").trim();
};
const unit = m => { const t = `${m.type || ""} ${m.dose || ""} ${m.name || ""}`; if (/حقن|injection|insulin/i.test(t)) return "حقنة"; if (/قطرة|قطرات|drops?/i.test(t)) return "قطرة"; if (/ملعقة|شراب|syrup/i.test(t)) return "ملعقة"; if (/كبسول/i.test(t)) return "كبسولة"; return "قرص"; };

function enterDemo() { if (!S.demo) { try { localStorage.setItem("dawaya_real_backup", localStorage.getItem("dawaya") || JSON.stringify(S)); } catch {} }
  S.demo = true;
  S.started = true;
  S.meds = clone(demoData.meds);
  S.appts = clone(demoData.appts);
  S.weekly = clone(demoData.weekly);
  const date = todayKey();
  S.meds.forEach(m => {
    m.takenTimes = {};
    if (m.doneToday) doseSlots(m).forEach(s => { m.takenTimes[takenKey(date, s)] = true; });
    delete m.doneToday;
  });
  updateTodayAdherence();
  save();
  go("home");
  toast("الوضع التجريبي شغال — البيانات دي للعرض بس");
}

function exitDemo() {
  let _b = null; try { _b = localStorage.getItem("dawaya_real_backup"); } catch {} if (_b) { try { S = { ...blankState(), ...JSON.parse(_b), demo: false, started: true }; localStorage.removeItem("dawaya_real_backup"); } catch { S = { ...blankState(), role: S.role, started: true }; } } else S = { ...blankState(), role: S.role, started: true };
  save();
  review = null;
  photo = null;
  editId = null;
  readError = "";
  go("welcome");
  toast("اتقفل الوضع التجريبي واتمسحت بيانات العرض");
}

function weekly() {
  const values = S.weekly.length === 7 ? S.weekly.map(Number) : blankState().weekly;
  const elapsed = values.slice(0, dayIndexOf(todayKey()) + 1); const avg = elapsed.length ? Math.round(elapsed.reduce((a, b) => a + b, 0) / elapsed.length) : 0;
  const date = todayKey();
  const total = S.meds.reduce((n, m) => n + doseSlots(m).length, 0);
  const taken = S.meds.reduce((n, m) => n + slotsTaken(m, date), 0);
  return { values, avg, taken, missed: Math.max(0, total - taken) };
}
// تحفظ نسبة التزام النهاردة في الـ weekly بعد كل تأكيد جرعة.
function updateTodayAdherence() {
  const date = todayKey();
  const total = S.meds.reduce((n, m) => n + doseSlots(m).length, 0);
  if (!total) return;
  const taken = S.meds.reduce((n, m) => n + slotsTaken(m, date), 0);
  S.weekly[dayIndexOf(date)] = Math.round((taken / total) * 100);
  save();
}
function filterAppts() {
  const list = S.appts || [];
  const start = new Date(); start.setHours(0, 0, 0, 0);
  const days = filter === "اليوم" ? 1 : filter === "الأسبوع" ? 7 : 31;
  const end = new Date(start.getTime() + days * 864e5);
  return list.filter(a => {
    if (!a.date) return filter !== "اليوم" && a.status !== "منتهي";
    const d = new Date(a.date + "T00:00:00");
    return d >= start && d < end;
  });
}
function toast(text) {
  document.querySelector(".toast")?.remove();
  const d = document.createElement("div");
  d.className = "toast";
  d.textContent = text;
  document.body.append(d);
  setTimeout(() => d.remove(), 3200);
}
let voiceAudio = null;
let voiceRequestId = 0;
let alarmLoop = null;
let alarmWakeLock = null;
const voiceCache = new Map();
function speakFallback(text, onEnd) {
  try {
    const u = new SpeechSynthesisUtterance(text);
    u.lang = "ar-EG"; u.rate = .88; u.pitch = 1.05; u.volume = 1;
    const voices = speechSynthesis.getVoices();
    u.voice = voices.find(v => /^ar[-_]EG/i.test(v.lang)) || voices.find(v => /^ar/i.test(v.lang)) || null;
    u.onend = () => onEnd?.(); u.onerror = () => onEnd?.();
    speechSynthesis.cancel(); speechSynthesis.speak(u);
  } catch { onEnd?.(); }
}
async function speak(text, onEnd) {
  const requestId = ++voiceRequestId;
  voiceAudio?.pause(); try { speechSynthesis.cancel(); } catch {}
  try {
    let url = voiceCache.get(`v3:${text}`);
    if (!url) {
      const r = await fetch("/api/voice", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text }) });
      if (!r.ok) throw new Error("voice");
      url = URL.createObjectURL(await r.blob()); voiceCache.set(`v3:${text}`, url);
    }
    if (requestId !== voiceRequestId) return;
    voiceAudio?.pause(); voiceAudio = new Audio(url); voiceAudio.volume = 1;
    voiceAudio.onended = () => onEnd?.(); voiceAudio.onerror = () => speakFallback(text, onEnd);
    await voiceAudio.play();
  } catch { if (requestId === voiceRequestId) speakFallback(text, onEnd); }
}
function alarmChime() {
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    [880, 1174.66, 880].forEach((freq, i) => {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = "sine"; o.frequency.value = freq;
      g.gain.setValueAtTime(.0001, ctx.currentTime + i * .28);
      g.gain.exponentialRampToValueAtTime(.35, ctx.currentTime + i * .28 + .04);
      g.gain.exponentialRampToValueAtTime(.0001, ctx.currentTime + i * .28 + .25);
      o.connect(g).connect(ctx.destination); o.start(ctx.currentTime + i * .28); o.stop(ctx.currentTime + i * .28 + .27);
    });
    setTimeout(() => ctx.close().catch(() => {}), 1200);
  } catch {}
}
function stopAlarmLoop() {
  if (alarmLoop) clearTimeout(alarmLoop); alarmLoop = null;
  voiceAudio?.pause(); try { speechSynthesis.cancel(); } catch {}
  navigator.vibrate?.(0); alarmWakeLock?.release?.().catch(() => {}); alarmWakeLock = null;
}
function startAlarmLoop(text) {
  stopAlarmLoop();
  navigator.wakeLock?.request("screen").then(lock => { alarmWakeLock = lock; }).catch(() => {});
  const repeat = () => {
    if (!reminder) return;
    navigator.vibrate?.([500, 200, 500, 200, 800]); alarmChime();
    alarmLoop = setTimeout(() => speak(text, () => { if (reminder) alarmLoop = setTimeout(repeat, 2500); }), 950);
  };
  repeat();
}

// ===== التنبيهات حسب ميعاد الجرعة اللي كتبته =====
let reminder = null;
let reminderTimer = null;
let pushSyncTimer = null;

function urlBase64ToUint8Array(base64String) {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const raw = atob(base64);
  const out = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

function buildPushSchedule() {
  const out = [];
  if (!Array.isArray(S?.meds)) return out;
  for (const m of S.meds) {
    for (const slot of doseSlots(m)) {
      out.push({
        medId: String(m.id ?? ""),
        name: String(m.name || "").trim(),
        dose: String(m.dose || "").trim(),
        minutes: slotMinutes(slot),
        label: fmtSlot(slot)
      });
    }
  }
  return out;
}

const FCM_TOKEN_KEY = "dawaya_fcm_token";
const PUSH_SECRET_KEY = "dawaya_push_device_secret";
const FCM_SECRET_KEY = "dawaya_fcm_device_secret";
const getDeviceSecret = k => { try { return localStorage.getItem(k) || ""; } catch { return ""; } };
const setDeviceSecret = (k, v) => { try { if (v) localStorage.setItem(k, v); } catch {} };
let fcmMessagingInstance = null;

function getStoredFcmToken() {
  try { return localStorage.getItem(FCM_TOKEN_KEY) || ""; } catch { return ""; }
}
function setStoredFcmToken(token) {
  try {
    if (token) localStorage.setItem(FCM_TOKEN_KEY, token);
    else localStorage.removeItem(FCM_TOKEN_KEY);
  } catch { /* ignore */ }
}
function isIosDevice() {
  const ua = navigator.userAgent || "";
  return /iPhone|iPad|iPod/i.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
}
function isStandalonePwa() {
  return Boolean(window.navigator.standalone || window.matchMedia?.("(display-mode: standalone)").matches);
}

async function subscribeFcm(force = false) {
  if (!location.protocol.startsWith("http")) return false;
  if (!("serviceWorker" in navigator) || !("Notification" in window)) return false;
  if (Notification.permission !== "granted") return false;
  if (typeof window.firebase === "undefined" || !window.firebase?.messaging) return false;
  try {
    const cfg = await fetch("/api/push", { credentials: "same-origin" }).then(r => r.json());
    const fcm = cfg?.fcm;
    if (!fcm?.configured || !fcm?.config || !fcm?.vapidKey) return false;

    if (!window.firebase.apps.length) {
      window.firebase.initializeApp(fcm.config);
    }
    if (!fcmMessagingInstance) {
      fcmMessagingInstance = window.firebase.messaging();
      fcmMessagingInstance.onMessage(payload => {
        const title = payload?.notification?.title || payload?.data?.title || "دوايا ومواعيدي";
        const body = payload?.notification?.body || payload?.data?.body || "حان وقت جرعتك";
        toast(`${title} — ${body}`);
        speak(`${title}. ${body}`);
      });
    }

    const qs = new URLSearchParams(fcm.config).toString();
    const swReg = await navigator.serviceWorker.register(`/firebase-messaging-sw.js?${qs}`, {
      scope: "/firebase-cloud-messaging-push-scope"
    });
    const token = await fcmMessagingInstance.getToken({
      vapidKey: fcm.vapidKey,
      serviceWorkerRegistration: swReg
    });
    if (!token) return false;

    const prevToken = getStoredFcmToken();
    setStoredFcmToken(token);
    if (prevToken === token && !force) {
      return await syncFcmToken(token);
    }
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
    const res = await fetch("/api/push", {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "fcm_subscribe",
        token,
        deviceSecret: getDeviceSecret(FCM_SECRET_KEY),
        tz,
        userId: googleUser?.id || "",
        schedule: buildPushSchedule()
      })
    });
    const data = await res.json().catch(() => ({})); setDeviceSecret(FCM_SECRET_KEY, data.deviceSecret);
    return res.ok;
  } catch {
    return false;
  }
}

async function syncFcmToken(existingToken = null) {
  if (!location.protocol.startsWith("http")) return false;
  const token = existingToken || getStoredFcmToken();
  if (!token) return false;
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
    const res = await fetch("/api/push", {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "fcm_sync",
        token,
        deviceSecret: getDeviceSecret(FCM_SECRET_KEY),
        tz,
        userId: googleUser?.id || "",
        schedule: buildPushSchedule()
      })
    });
    if (res.status === 403) return await subscribeFcm(true);
    const data = await res.json().catch(() => ({})); setDeviceSecret(FCM_SECRET_KEY, data.deviceSecret);
    return res.ok;
  } catch {
    return false;
  }
}

async function enableMedicationAlarm() {
  if (isIosDevice() && !isStandalonePwa()) {
    toast("على الآيفون: أضف الموقع للشاشة الرئيسية من Safari الأول");
    return false;
  }
  if (!("Notification" in window)) {
    toast("المتصفح ده لا يدعم التنبيهات");
    return false;
  }
  if (Notification.permission === "denied") {
    toast("التنبيهات مرفوضة في المتصفح — فعّلها من إعدادات الموقع");
    render();
    return false;
  }
  try {
    const p = Notification.permission === "granted" ? "granted" : await Notification.requestPermission();
    if (p !== "granted") {
      toast("لم يتم تفعيل التنبيهات — تقدر تفعّلها في أي وقت");
      render();
      return false;
    }
    const fcmOk = await subscribeFcm(true);
    if (!fcmOk) await subscribePush(true);
    toast("تم تفعيل منبه الأدوية — هتوصلك التنبيهات في ميعاد كل جرعة");
    render();
    return true;
  } catch {
    toast("تعذر تفعيل التنبيهات في المتصفح ده");
    return false;
  }
}

async function subscribePush(force = false) {
  if (!location.protocol.startsWith("http")) return false;
  if (!("serviceWorker" in navigator) || !("PushManager" in window)) return false;
  if (!("Notification" in window) || Notification.permission !== "granted") return false;
  try {
    const reg = await navigator.serviceWorker.ready;
    let sub = await reg.pushManager.getSubscription();
    if (!sub) {
      const cfg = await fetch("/api/push", { credentials: "same-origin" }).then(r => r.json());
      if (!cfg?.publicKey) return false;
      sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(cfg.publicKey)
      });
    } else if (!force) {
      return await syncPushSubscription(sub);
    }
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
    const res = await fetch("/api/push", {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "subscribe",
        subscription: sub.toJSON(),
        deviceSecret: getDeviceSecret(PUSH_SECRET_KEY),
        tz,
        userId: googleUser?.id || "",
        schedule: buildPushSchedule()
      })
    });
    const data = await res.json().catch(() => ({})); setDeviceSecret(PUSH_SECRET_KEY, data.deviceSecret);
    return res.ok;
  } catch {
    return false;
  }
}

async function syncPushSubscription(existingSub = null) {
  await syncFcmToken();
  if (!location.protocol.startsWith("http")) return false;
  if (!("serviceWorker" in navigator) || !("PushManager" in window)) return false;
  try {
    const reg = await navigator.serviceWorker.ready;
    const sub = existingSub || await reg.pushManager.getSubscription();
    if (!sub) return false;
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
    const res = await fetch("/api/push", {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "sync",
        endpoint: sub.endpoint,
        subscription: sub.toJSON(),
        deviceSecret: getDeviceSecret(PUSH_SECRET_KEY),
        tz,
        userId: googleUser?.id || "",
        schedule: buildPushSchedule()
      })
    });
    if (res.status === 403) return await subscribePush(true);
    const data = await res.json().catch(() => ({})); setDeviceSecret(PUSH_SECRET_KEY, data.deviceSecret);
    return res.ok;
  } catch {
    return false;
  }
}

async function unsubscribePush() {
  if (!("serviceWorker" in navigator) || !("PushManager" in window)) return;
  try {
    const reg = await navigator.serviceWorker.ready;
    const sub = await reg.pushManager.getSubscription();
    if (!sub) return;
    await fetch("/api/push", {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "unsubscribe", endpoint: sub.endpoint, deviceSecret: getDeviceSecret(PUSH_SECRET_KEY) })
    });
    await sub.unsubscribe();
  } catch { /* ignore */ }
}

async function ensureNotifyPermission() {
  try {
    if (!("Notification" in window)) return;
    if (Notification.permission === "default") {
      const p = await Notification.requestPermission();
      if (p === "granted") toast("التنبيهات اتعملت — هتوصلك في ميعاد كل جرعة حتى لو الصفحة مقفولة");
    }
    if (Notification.permission === "granted") {
      const fcmOk = await subscribeFcm();
      if (!fcmOk) await subscribePush();
    }
  } catch { /* notifications غير متاحة في المتصفح ده */ }
}

// تأكيد جرعة للسيرفر: لما المستخدم يأكد الجرعة، بنعلم السيرفر عشان مايبعت تاني.
async function ackPushDose(medId, slot) {
  const date = todayKey();
  const key = `${date}|${slotMinutes(slot)}|${medId}`;
  const fcmToken = getStoredFcmToken();
  if (fcmToken) {
    fetch("/api/push", {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "fcm_ack", token: fcmToken, key, deviceSecret: getDeviceSecret(FCM_SECRET_KEY) })
    }).catch(() => {});
  }
  try {
    const reg = await navigator.serviceWorker.ready;
    const sub = await reg.pushManager.getSubscription();
    if (!sub) return;
    await fetch("/api/push", {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "ack", endpoint: sub.endpoint, key, deviceSecret: getDeviceSecret(PUSH_SECRET_KEY) })
    });
  } catch { /* تجاهل أخطاء التأكيد — الواجهة بتشتغل عادي */ }
}
async function sendNotify(title, body) {
  try {
    const icon = `${location.origin}/icon-192.png`;
    if ("Notification" in window && Notification.permission === "granted") {
      new Notification(title, { body, icon, tag: "dawaya-reminder", requireInteraction: true, renotify: true, vibrate: [500, 200, 500] });
      return true;
    }
    const reg = await navigator.serviceWorker?.getRegistration();
    if (reg) { await reg.showNotification(title, { body, icon, tag: "dawaya-reminder", requireInteraction: true, renotify: true, vibrate: [500, 200, 500] }); return true; }
  } catch { /* تجاهل أخطاء التنبيه — الواجهة بتشتغل عادي */ }
  return false;
}
async function testNotify(m) {
  await ensureNotifyPermission();
  if (!("Notification" in window) || Notification.permission !== "granted") { toast("اقبل التنبيهات في المتصفح عشان توصلك"); return; }
  const d = nextDose(m);
  sendNotify(`تنبيه دواء ${m.name || ""}`.trim(), `${d ? fmtSlot(d.slot) : shortTime(m)} — ${m.dose || ""}`);
  toast("التنبيه وصل — هيتعمل تلقائي في ميعاد كل جرعة");
}
// الفحص الدوري: كل 30 ثانية بنشوف لو فيه ميعاد جرعة قريب (في دقيقتين) ومتاخدش.
function checkReminders(now = new Date()) {
  if (reminder) { const rm = S.meds.find(x => x.id === reminder.medId); if (!rm || !reminder.slot || isTaken(rm, reminder.slot, todayKey(now))) { reminder = null; stopAlarmLoop(); if (!document.querySelector("#medform,#af")) render(); } }
  if (!hasMeds()) return;
  const date = todayKey(now);
  const nowMin = now.getHours() * 60 + now.getMinutes();
  for (const m of S.meds) {
    for (const slot of doseSlots(m)) {
      const key = `${m.id}|${takenKey(date, slot)}`;
      if (isTaken(m, slot, date)) continue;
      if (slotMinutes(slot) <= nowMin) {
        if (reminder?.key === key) return;
        sendNotify(`وقت دواء ${m.name}`, `${fmtSlot(slot)} — ${m.dose}`);
        reminder = { key, medId: m.id, slot, name: m.name, dose: m.dose, time: fmtSlot(slot) };
        startAlarmLoop(`يا حاج، وقت دواء ${m.name}. ${m.dose}. الساعة ${fmtSlot(slot)}. من فضلك خد الدواء وبعدين دوس أخدته.`);
        // الكاميرا مفتوحة؟ ما نبصلش render عشان ما نوقفش التصوير.
        if (view !== "camera" && !document.querySelector("#medform,#af")) render();
      }
    }
  }
}
function startReminderLoop() {
  if (reminderTimer) return;
  checkReminders();
  reminderTimer = setInterval(() => checkReminders(), 10000);
}
function reminderBanner() {
  if (!reminder) return "";
  return `<div class="reminder-banner" role="alert"><div class="reminder-icon">${ic("bell")}</div><div><strong>تذكير بوقت الدواء</strong><p>${esc(reminder.name)} — ${esc(reminder.time)}</p></div><button class="btn primary small" data-act="reminder-taken">✓ أخدته</button><span>المنبه هيكمل لحد ما تدوس أخدته</span></div>`;
}

// ===== نموذج اختيار الوقت الجاهز (flatpickr) =====
// بنستخدمه بدل <input type="time> اللي بيفتح تطبيق الساعة في التلفون وبيحصل تداخل.
// الإدخال نوع text (فلا picker أصلي)، وflatpickr بيعززه — واللي يكتب الوقت يدويًا بيتحفّظ كمان.
// بنحفظ النماذج في Map (الـ build الجايّ مش بيعرض flatpickr.getInstance).
const timePickerInstances = new Map();
function initTimePickers() {
  if (!window.flatpickr) return;
  document.querySelectorAll(".fp-time").forEach(input => {
    if (timePickerInstances.has(input)) return;
    try {
      const inst = flatpickr(input, {
        noCalendar: true,
        enableTime: true,
        time_24hr: true,
        allowInput: true,
        locale: "ar",
        defaultDate: String(input.value || "").trim() || undefined,
        onChange: dateStr => {
          const i = +input.dataset.idx;
          if (doseTimes[i]) doseTimes[i].time = String(dateStr).slice(0, 5);
        }
      });
      timePickerInstances.set(input, inst);
    } catch {
      // لو flatpickr تعطل، الإدخال لسه قابل للكتابة (type text) فالمستخدم يقدر يكتب الوقت بنفسه.
    }
    input.addEventListener("input", () => {
      const i = +input.dataset.idx;
      if (doseTimes[i]) doseTimes[i].time = String(input.value || "").slice(0, 5);
    });
  });
}
function destroyTimePickers() {
  timePickerInstances.forEach(inst => {
    try { inst.destroy(); } catch { /* تجاهل أخطاء الهدم */ }
  });
  timePickerInstances.clear();
}
function badge(text, tone = "blue") { return `<span class="badge ${tone}">${text}</span>`; }
function hero(title, description, actions = "", extra = "") {
  return `<div class="split-copy"><h1 class="hero-title">${title}</h1><p class="hero-desc">${description}</p>${actions ? `<div class="actions">${actions}</div>` : ""}${extra}</div>`;
}
function split(copy, visual, cls = "") { return `<section class="view ${cls}"><div class="split">${copy}<div class="split-visual">${visual}</div></div></section>`; }

function nextCard(m, intro = false) {
  const d = nextDose(m);
  const slot = d?.slot;
  return `<article class="card next-card">
    <div class="next-card-top">${badge(`${ic("clock")} ${d?.missed ? "جرعة متخطية" : "الجرعة القادمة"}`, d?.missed ? "blue" : "peach")}<strong class="time-strong">${slot ? esc(fmtSlot(slot)) : esc(shortTime(m))}</strong></div>
    <h2 class="med-title">${esc(m.name)}</h2>
    <p class="med-dose">${esc(m.dose)}</p>
    <button class="btn primary take-btn" data-act="taken" ${d ? "" : "disabled"}>${d ? (d.missed ? "✓ أخدته متأخر" : "✓ أخدته") : "✓ اتاخدت كل الجرعات"}</button>
    <p class="last-confirm">${(() => { const v = S.meds.flatMap(m => Object.values(m.takenTimes || {})).filter(x => typeof x === "number"); if (!v.length) return "لسه مفيش جرعة اتأكدت"; const d = new Date(Math.max(...v)); const lbl = d.toDateString() === new Date().toDateString() ? "النهارده" : d.toLocaleDateString("ar-EG"); return `آخر جرعة اتأكدت ${lbl} ${d.toLocaleTimeString("ar-EG", { hour: "numeric", minute: "2-digit" })}`; })()}</p>
  </article>`;
}

function vIntro() {
  const m = next();
  const copy = hero(
    "دواؤك في ميعاده،<br>وبالك دايمًا مطمن.",
    "تذكير عربي واضح بصوت هادي، وتأأكيد بضغطة واحدة. يريح قلبك ويطمن أولادك.",
    `<button class="btn primary" data-go="roles">اعرف دواك القادم ${ic("arrow")}</button><button class="text-link" data-role="son">دخول حساب الابن</button>`
  );
  return split(copy, nextCard(m, true), "intro-view");
}

function vWelcome() {
  const roles = [
    { id: "elder", icon: "half", tone: "peach", title: "أنا اللي باخد الدوا", desc: "جرعتك الجاية بخط كبير، تسمع اسمها، وتأكد بضغطة واحدة." },
    { id: "son", icon: "heart", tone: "blue", title: "أنا الابن المتابع", desc: "تشوف التزام والدك وتبعتله تذكير." }
  ];
  return `<section class="view welcome-view">
    <div class="welcome-head">
      <div class="login-brand-mark">${ic("heart")}</div>
      <span class="eyebrow">أهلًا بيك في دوايا ومواعيدي</span>
      <h1>مين اللي هيستخدم التطبيق؟</h1>
      <p class="hero-desc">اختار مرة واحدة، وبعدها كل حاجة هتبقى بزر واحد واضح وخط كبير.</p>
    </div>
    <div class="roles welcome-roles">${roles.map(x => `<article class="card role-card ${x.id}">
      <div class="role-icon ${x.tone}">${ic(x.icon)}</div>
      <h2>${x.title}</h2><p>${x.desc}</p>
      <button class="btn ${S.role === x.id ? "primary" : "secondary"} big" data-role="${x.id}">ابدأ</button>
    </article>`).join("")}</div>
    <div class="welcome-foot">
      <button class="text-link" data-act="demo">جرّب وضع تجريبي ببيانات جاهزة</button>
      <button class="text-link" data-go="login">${ic("lock")} تسجيل الدخول بـ Google (اختياري)</button>
    </div>
  </section>`;
}

function vStart() {
  return `<section class="view start-view">
    <div class="welcome-head">
      <span class="eyebrow">أول خطوة</span>
      <h1>نبدأ بإيه؟</h1>
      <p class="hero-desc">أسهل طريقة إنك تصوّر الروشتة واحنا نكتب الأدوية بدالك، وبعدها تراجعها قبل الحفظ.</p>
    </div>
    <div class="start-choices">
      <article class="card start-choice">
        <div class="role-icon peach">${ic("cam")}</div>
        <h2>صوّر الروشتة</h2>
        <p>ضغطة واحدة على الكاميرا، ونقرا الأدوية، وإنت تراجعها قبل الحفظ.</p>
        <button class="btn primary big" data-go="camera">افتح الكاميرا</button>
      </article>
      <article class="card start-choice">
        <div class="role-icon blue">${ic("plus")}</div>
        <h2>هكتب الدوا بنفسي</h2>
        <p>اكتب اسم الدواء والميعاد خطوة خطوة، من غير كاميرا.</p>
        <button class="btn secondary big" data-go="add">ضيف دواء</button>
      </article>
    </div>
    <div class="welcome-foot">
      <button class="text-link" data-act="demo">أو جرّب وضع تجريبي ببيانات جاهزة</button>
      <button class="text-link" data-go="home">تخطّي دلوقتي</button>
    </div>
  </section>`;
}

function vEmptyHome() {
  const copy = hero(
    "لسه مفيش أدوية<br> عندك.",
    "أول حاجة نعملها: صوّر الروشتة أو اكتب الدوا بنفسك. عمرنا ما هنحفظ حاجة من غير ما تراجعها.",
    `<button class="btn primary big" data-go="camera">${ic("cam")} صوّر الروشتة</button><button class="btn secondary" data-go="add">${ic("plus")} ضيف دواء بنفسي</button>`,
    `<p class="upcoming">عايز تشوف التطبيق شغال ببيانات جاهزة؟ اضغط «جرّب وضع تجريبي» تحت.</p>`
  );
  const visual = `<article class="card empty-hero">
    <div class="empty-hero-icon">${ic("pill")}</div>
    <h2>مفيش أدوية لسه</h2>
    <p>لما تضيف أول دواء، هنا هيظهر «الدواء القادم» بزر كبير «✓ أخدته».</p>
    <button class="btn secondary" data-act="demo">جرّب وضع تجريبي</button>
  </article>`;
  return split(copy, visual, "empty-home-view");
}

function allDoneCard() {
  return `<article class="card next-card all-done">
    <div class="empty-hero-icon">${ic("check")}</div>
    <h2 class="med-title">خلصت جرعات النهاردة</h2>
    <p class="med-dose">كل الأدوية اتأكدت. هنفكرك بالجرعة الجديدة في ميعادها.</p>
    <button class="btn secondary take-btn" data-go="meds">شوف أدويتك كلها</button>
  </article>`;
}

function alarmBanner() {
  if (isIosDevice() && !isStandalonePwa()) {
    return `<div class="card alarm-banner ios-banner" role="region" aria-label="تنبيه خاص بهواتف الآيفون">
      <div class="alarm-banner-body">
        <strong>${ic("bell")} لتفعيل منبه الأدوية على الآيفون (iOS)</strong>
        <p>افتح الموقع من متصفح <b>Safari</b> ← اضغط على زر <b>المشاركة</b> (⬆️) ← اختر <b>«إضافة إلى الشاشة الرئيسية»</b> (Add to Home Screen)، ثم افتح التطبيق من الأيقونة الجديدة واضغط تفعيل المنبه.</p>
      </div>
    </div>`;
  }
  if (!("Notification" in window)) return "";
  if (Notification.permission === "granted") {
    return `<div class="alarm-status-pill" role="status">${ic("bell")} منبه الأدوية مفعّل ✓</div>`;
  }
  if (Notification.permission === "denied") {
    return `<div class="card alarm-banner denied-banner" role="region" aria-label="التنبيهات مرفوضة">
      <div class="alarm-banner-body">
        <strong>${ic("bell")} منبه الأدوية متوقف في المتصفح</strong>
        <p>اسمح بالإشعارات من إعدادات الموقع في المتصفح عشان توصلك تنبيهات الجرعات في ميعادها.</p>
      </div>
    </div>`;
  }
  return `<div class="card alarm-banner" role="region" aria-label="تفعيل منبه الأدوية">
    <div class="alarm-banner-body">
      <strong>عايز التنبيهات توصلك حتى لو الصفحة مقفولة؟</strong>
      <p>اضغط على الزر لتفعيل منبه الأدوية في ميعاد كل جرعة.</p>
    </div>
    <button class="btn primary alarm-enable-btn" type="button" data-act="enable-alarm">${ic("bell")} تفعيل منبه الأدوية</button>
  </div>`;
}

function vElder() {
  const m = next();
  const a = S.appts[0];
  const date = todayKey();
  const allTaken = S.meds.length > 0 && S.meds.every(x => {
    const slots = doseSlots(x);
    return !slots.length || slots.every(s => isTaken(x, s, date));
  });
  const banner = alarmBanner();
  if (allTaken) {
    const doneCopy = hero(
      "خلصت جرعات النهاردة،<br>برافو عليك.",
      "كل الأدوية اتأكدت. مش محتاج تعمل حاجة تانية دلوقتي.",
      `<button class="btn secondary" data-go="meds">${ic("pill")} شوف أدويتك</button>`,
      (a ? `<p class="upcoming">موعدك القادم: ${esc(a.title)} — ${esc(a.when)}</p>` : "") + banner
    );
    return split(doneCopy, allDoneCard(), "elder-view");
  }
  const copy = hero(
    "جرعة واحدة واضحة،<br>من غير لخبطة.",
    "كل اللي تحتاجه قدامك بخط كبير، وزر واحد واضح لتأكيد الجرعة.",
    `<button class="btn secondary" data-act="voice">${ic("vol")} اسمع اسم الدواء</button>`,
    (a ? `<p class="upcoming">موعدك القادم: ${esc(a.title)} — ${esc(a.when)}</p>` : "") + banner
  );
  return split(copy, nextCard(m), "elder-view");
}
function vHome() {
  if (S.role === "son") return vSon();
  if (!hasMeds()) return vEmptyHome();
  return vElder();
}

function vLogin() {
  return `<section class="view login-view">
    <div class="login-card card">
      <div class="login-brand-mark">${ic("heart")}</div>
      <span class="eyebrow">خطوة اختيارية</span>
      <h1>سجّل الدخول بـ Google</h1>
      <p>مش لازم تسجّل عشان تستخدم التطبيق. الدخول بيفيدك لو عايز ترجع لبياناتك على جهاز تاني، أو تحذف حسابك بأمان.</p>
      <div class="google-row login-google-row"><div id="googleBtn" class="google-btn"><button class="btn secondary google-small" id="googleFallback" type="button"><span class="gmark">G</span> الدخول بحساب Google</button></div></div>
      <p class="login-note">${ic("lock")} دخولك آمن، ومش هنشارك بياناتك.</p>
      <button class="text-link" data-go="welcome">${ic("back")} كمّل من غير حساب</button>
    </div>
    <div class="login-steps" aria-label="خطوات البداية"><span>1 اختيار الواجهة</span><span>2 صوّر الروشتة</span><span>3 راجع واحفظ</span></div>
  </section>`;
}

function vRoles() {
  const roles = [
    { id: "elder", icon: "half", title: "الحاج الكبير", desc: "هتشوف جرعتك الجاية، تسمع اسمها، وتأكد إنها اتاخدت.", label: "ادخل كواجهة الحاج" },
    { id: "son", icon: "heart", title: "الابن المتابع", desc: "هتشوف التزام والدك، وتبعثله تذكير.", label: "ادخل كواجهة الابن" }
  ];
  return `<section class="view roles-view">
    <div class="roles-heading"><span class="eyebrow">الواجهة الحالية: ${S.role === "son" ? "الابن المتابع" : "الحاج الكبير"}</span><h1>تبديل الواجهة</h1><p>اختار الواجهة اللي هتستخدمها، وهنرجعك للرئيسية على طول.</p></div>
    <div class="roles">${roles.map(x => `<article class="card role-card ${x.id}">
      <div class="role-icon ${x.id === "son" ? "blue" : "peach"}">${ic(x.icon)}</div>
      <h2>${x.title}</h2><p>${x.desc}</p>
      <button class="btn ${S.role === x.id ? "primary" : "secondary"}" data-role="${x.id}">${S.role === x.id ? "الواجهة الحالية" : x.label}</button>
    </article>`).join("")}</div>
    <p class="roles-help">بعد اختيارك، هتفتح الرئيسية وتكمّل من أزرار السابق والتالي.</p>
    ${googleUser ? `<p class="google-note">أهلًا ${esc(googleUser.name || "بيك")}، حساب Google جاهز.</p>` : `<div class="roles-login-note"><button class="btn secondary" data-go="login">سجّل الدخول بـ Google (اختياري)</button></div>`}
  </section>`;
}

function medCard(m) {
  const slots = doseSlots(m).slice().sort((a, b) => slotMinutes(a) - slotMinutes(b));
  const date = todayKey();
  const allTaken = slots.length > 0 && slots.every(s => isTaken(m, s, date));
  return `<article class="card med-card">
    <div class="med-avatar ${allTaken ? "blue" : "peach"}">${ic(allTaken ? "check" : "half")}</div>
    <div class="med-info"><h3>${esc(m.name)}</h3><p>${esc(m.dose)}</p>${slots.map(s => badge(esc(fmtSlot(s)), allTaken ? "blue" : "peach")).join("")}</div>
    <div class="med-meta"><strong>${esc(shortTime(m))}</strong><span>باقي ${Number(m.qty) || 0} ${unit(m)}</span>${badge(allTaken ? "تم" : "القادم", allTaken ? "blue" : "peach")}</div>
    <button class="edit-icon" data-edit="${esc(m.id)}" aria-label="تعديل ${esc(m.name)}" title="تعديل">${ic("edit")}</button>
  </article>`;
}
function vMeds() {
  const copy = hero(
    "كل دوا في مكانه،<br> وميعاده واضح.",
    "قائمة هادية بكل أدويتك وميعادها، من غير جداول مزدحمة.",
    `<button class="btn primary" data-go="add">${ic("plus")} ضيف دواء</button>`,
    `<div class="hero-badges">${badge(`${S.meds.length} أدوية نشطة`, "blue")}${badge("المخزون كافية", "peach")}</div>`
  );
  return split(copy, `<div class="med-list">${S.meds.map(medCard).join("") || `<div class="card empty-state"><p>لسه مفيش أدوية مضافة.</p><button class="btn primary" data-go="camera">${ic("cam")} صوّر الروشتة</button><button class="btn secondary" data-go="add">${ic("plus")} ضيف دواء بنفسي</button></div>`}</div>`, "meds-view");
}

let doseTimes = null;
let medDraft = null;
const emptyDose = { time: "09:00", period: "صباحًا" };
const PERIOD_OPTIONS = ["صباحًا", "ظهرًا", "مساءً"];
function medTimesForForm(m = {}) {
  const slots = doseSlots(m);
  if (slots.length) return slots.map(s => ({ time: s.time, period: s.period }));
  const parsed = parseTimeText(m.time);
  return [parsed ? { time: parsed.hhmm, period: parsed.period } : { ...emptyDose }];
}
function medForm(m = {}) {
  if (!doseTimes) doseTimes = medTimesForForm(m);
  const selected = (value, current) => value === (current || "كل يوم") ? "selected" : "";
  return `<form id="medform" class="med-form" novalidate>
    <label>اسم الدواء<input name="name" required value="${esc(m.name || "")}" placeholder="كونكور 5 مجم"></label>
    <label>الجرعة<input name="dose" required value="${esc(m.dose || "")}" placeholder="قرص واحد بعد الأكل"></label><label>نوع الدواء<select name="type">${["قرص", "كبسولة", "حقنة", "قطرة", "ملعقة"].map(o => `<option ${selected(o, m.type || "قرص")}>${o}</option>`).join("")}</select></label>
    <div class="times-block">
      <div class="times-head"><label>مواعيد الجرعة</label><button type="button" class="text-link" data-act="add-time">+ ضيف ميعاد تاني</button></div>
      <div class="time-rows">${doseTimes.map((d, i) => `
        <div class="time-row" data-idx="${i}">
          <label class="time-label">الميعاد<input type="text" class="fp-time" data-idx="${i}" name="time${i}" value="${esc(d.time)}" aria-label="اختر ميعاد الجرعة" placeholder="09:00"></label>
          <div class="period-toggle" role="group" aria-label="فترة الجرعة">${PERIOD_OPTIONS.map(p => `<button type="button" data-period-idx="${i}" data-period="${p}" class="${d.period === p ? "on" : ""}">${p}</button>`).join("")}</div>
          <button type="button" class="del-time" data-act="del-time" data-idx="${i}" aria-label="حذف الميعاد" title="حذف الميعاد" ${doseTimes.length > 1 ? "" : "disabled"}>${ic("trash")}</button>
        </div>`).join("")}</div>
      <p class="times-hint">اختر الميعاد وحدد صباحًا أو ظهرًا أو مساءً. تقدر تضيف أكتر من ميعاد للدواء الواحد، والتنبيه هيجِي في كل ميعاد.</p>
    </div>
    <div class="form-row">
      <label>الأيام<select name="repeat">${["كل يوم", "يوم ويوم", "مرة في الأسبوع"].map(o => `<option ${selected(o, m.repeat)}>${o}</option>`).join("")}</select></label>
      <label>الكمية الباقية<input name="qty" type="number" min="0" value="${esc(m.qty ?? 30)}"></label>
    </div>
    <label>نوع التنبيه<select name="alert"><option>تنبيه صوتي</option><option ${m.alert === "تنبيه صوتي واهتزاز" ? "selected" : ""}>تنبيه صوتي واهتزاز</option></select></label>
    <div class="form-actions"><button class="btn primary" type="submit">${editId ? "حفظ التعديل" : "حفظ الدواء"}</button><button class="btn secondary" type="button" data-go="camera">${ic("cam")} صوّر الروشتة</button></div>
    ${editId ? '<button class="text-link danger-link" type="button" data-act="delmed">حذف الدواء</button>' : ""}
  </form>`;
}
function vAdd() {
  const m = medDraft || S.meds.find(x => x.id === editId) || S.meds.find(x => nextDose(x)) || {};
  const copy = hero(
    editId ? "عدّل الدواء<br> خطوة خطوة." : "ضيف دواءك<br> خطوة خطوة.",
    "اكتب التفاصيل، وشوف معاينة التنبيه قبل ما تحفظ.",
    "",
    medForm(m)
  );
  const preview = `<article class="card preview-card"><span class="badge blue">معاينة التنبيه</span><strong id="previewTime" class="preview-time">${esc(shortTime(m))}</strong><h2 id="previewName" class="med-title">${esc(m.name || "اسم الدواء")}</h2><p id="previewDose" class="med-dose">${esc(m.dose || "الجرعة")}</p>${doseTimes && doseTimes.length ? `<div class="preview-times">${doseTimes.map(d => badge(fmtSlot({ time: d.time, period: d.period }), "peach")).join("")}</div>` : ""}<button class="btn secondary" data-act="voice">${ic("vol")} اسمع التنبيه</button><button class="btn secondary" data-act="testnotify">${ic("bell")} جرّب التنبيه</button><p class="preview-status"><span class="status-dot"></span> التنبيه بيجي أوتوماتيك في ميعاد كل جرعة</p></article>`;
  return split(copy, preview, "add-view");
}

function apptCard(a) {
  return `<article class="card appt-card">
    <div class="date-tile ${a.status === "القادم" ? "dark" : ""}"><strong>${esc(a.day || "موعد")}</strong></div>
    <div class="appt-info"><h3>${esc(a.title)}</h3><p>${esc(a.place)}</p>${badge(a.status || "محجوز", a.status === "القادم" ? "blue" : "peach")}</div>
    <div class="appt-meta"><strong>${esc(a.time || shortTime(a))}</strong><span>${esc(a.when || "")}</span></div>
    <button class="edit-icon" data-editappt="${esc(a.id)}" aria-label="تعديل ${esc(a.title)}" title="تعديل">${ic("edit")}</button><button class="edit-icon" data-delappt="${esc(a.id)}" aria-label="حذف ${esc(a.title)}" title="حذف">${ic("trash")}</button>
  </article>`;
}
function vAppts() {
  const list = filterAppts();
  const copy = hero(
    "يومك مرتب،<br> وجرعاتك باينة.",
    "مواعيد الدكتور والتحاليل جنب جرعاتك، عشان ما يفوتكش حاجة.",
    `<button class="btn primary" id="addappt">${ic("plus")} ضيف موعد</button>`,
    `<div class="hero-badges">${badge(`${S.appts.filter(a => { if (!a.date) return a.status !== "منتهي"; const d = new Date(a.date + "T00:00:00"); const n = new Date(); n.setHours(0,0,0,0); return d >= n && d < new Date(n.getTime() + 7 * 864e5); }).length} موعد هذا الأسبوع`, "peach")}</div><div class="tabs mini">${["اليوم", "الأسبوع", "الشهر"].map(f => `<button data-filter="${f}" class="${filter === f ? "on" : ""}">${f}</button>`).join("")}</div>`
  );
  return split(copy, `<div class="med-list">${list.map(apptCard).join("") || `<div class="card empty-state">لا توجد مواعيد في «${esc(filter)}».</div>`}</div><div id="apptform"></div>`, "appts-view");
}

function vCamera() {
  const reading = readLoading;
  return `<section class="view camera-view">
    <div class="center-heading"><h1 class="hero-title">صوّر الروشتة،<br> واحنا نقرأها.</h1><p class="hero-desc">حطّ الورقة على ترابيزة والنور عليها واضح، وقرّب الكاميرا ٢٠ سم.</p></div>
    ${readError ? `<div class="card read-error" role="alert"><div class="read-error-icon">${ic("alert")}</div><p><strong>مش قادرين نقرا الروشتة.</strong> ${esc(readError)}</p><div class="actions"><button class="btn primary" data-act="retryread">${ic("cam")} حاول تاني</button><button class="btn secondary" data-go="add">اكتب الدوا بنفسي</button></div><p class="read-error-help">لو الصورة مش واضحة، صوّرها تاني في نور أحسن. ولو الخدمة واقفة، الإدخال اليدوي بيشتغل عادي.</p>${readErrorHint ? `<p class="read-error-hint">${ic("lock")} إعداد للسيرفر: ${esc(readErrorHint)}</p>` : ""}</div>` : ""}
    <article class="card camera-card">
      <div class="camera-frame" id="frame">
        ${photo ? `<img alt="صورة الروشتة" src="${esc(photo)}">` : `<div class="camera-placeholder"><span class="camera-label">روشتة</span><span class="placeholder-line peach-line"></span><span class="placeholder-line blue-line"></span><span class="placeholder-line short-line"></span></div>`}
      </div>
      <p class="camera-hint" id="cam-error" ${camError ? "" : "hidden"}>${esc(camError)}</p>
      <button class="capture-btn" id="shootMain" aria-label="التقط الصورة واقرأها" ${reading ? "disabled" : ""}><span></span></button>
      <p class="capture-label">${reading ? "بنقرا الروشتة…" : photo ? "دوس الزرار عشان نقرا الصورة" : "دوس الزرار مرة واحدة: بنصوّر ونقرا"}</p>
    </article>
    <div class="camera-actions">${badge("راجع قبل الحفظ دايمًا", "peach")}<div class="actions">
      <button class="btn primary big" id="shoot" ${reading ? "disabled" : ""}>${ic("cam")} ${reading ? "بنقرا…" : photo ? "اقرأ الصورة" : "صوّر واقرأ"}</button>
      <button class="btn secondary" id="pick">${ic("plus")} اختر صورة من الهاتف</button>
      ${photo ? `<button class="btn secondary" data-act="retake">صورة تانية</button>` : ""}
      <button class="text-link" data-go="add">اكتب الدوا بنفسي بدل التصوير</button>
    </div></div>
  </section>`;
}
function vReading() {
  const copy = hero("بنقرا الروشتة<br> دلوقتي.", "الكلمة غير الواضحة هنعلّمها للمراجعة، ومفيش حاجة هتتحفظ من غير تأكيدك.", `<button class="btn secondary" data-go="camera">إلغاء</button>`);
  const visual = `<article class="card reading-card"><h2>بنقرا الروشتة دلوقتي</h2><div class="progress-track"><span></span></div><strong class="progress-number">جاري القراءة…</strong><div class="reading-steps"><div><span class="step-icon done">${ic("check")}</span><span>اتصورت الروشتة</span><small>تم</small></div><div><span class="step-icon">2</span><span>بنقرا أسماء الأدوية</span><small>دلوقتي</small></div><div><span class="step-icon blue">3</span><span>مراجعتك قبل الحفظ</span><small>بعدها</small></div></div></article>`;
  return split(copy, visual, "reading-view");
}

function frequencyHours(m = {}) { const raw = `${m.frequencyHours || ""} ${m.frequency || ""} ${m.dose || ""} ${m.time || ""}`.replace(/[٠-٩]/g, d => "٠١٢٣٤٥٦٧٨٩".indexOf(d)); const n = raw.match(/(?:كل|every)\s*(\d{1,2})\s*(?:ساعة|ساعات|h|hour)/i) || raw.match(/^(\d{1,2})\s*(?:ساعة|ساعات|h)$/i); const h = n ? +n[1] : 0; return [4, 6, 8, 12, 24].includes(h) ? h : 0; }
function slotsFromFrequency(hours, base = new Date()) { if (!hours) return []; const count = Math.max(1, Math.round(24 / hours)); return Array.from({ length: count }, (_, i) => { const d = new Date(base.getTime() + i * hours * 36e5); const hh = d.getHours(); return { id: `freq-${i}`, time: `${String(hh).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`, period: hh < 12 ? "صباحًا" : hh < 17 ? "ظهرًا" : "مساءً" }; }); }
function reviewCard(m, i) {
  const flagged = [m.name, m.dose, m.time].some(x => String(x || "").includes("?")); const needsTime = !(Array.isArray(m.times) && m.times.length) && !parseTimeText(m.time);
  if (reviewEdit === i) return `<article class="card review-card editing"><form id="reviewEditForm" data-index="${i}" class="review-edit-form"><label>اسم الدواء<input name="name" value="${esc(m.name)}" required></label><label>الجرعة<input name="dose" value="${esc(m.dose)}" required></label><label>الميعاد<input name="time" value="${esc(m.time)}" placeholder="مثال: 9:00 مساءً" required></label><div class="form-actions"><button class="btn primary small" type="submit">حفظ التعديل</button><button class="btn secondary small" type="button" data-review-cancel>إلغاء</button></div></form></article>`;
  return `<article class="card review-card"><div class="med-avatar ${flagged ? "peach" : "blue"}">${ic(flagged ? "alert" : "check")}</div><div class="med-info"><h3>${esc(m.name)}</h3><p>${esc(m.dose)} — ${esc(m.time || "لسه مفيش معاد")}</p>${needsTime ? badge("ياريت حدد معاد", "peach") : ""}${flagged ? badge("كلمة محتاج مراجعة", "peach") : ""}</div><button class="btn secondary small" data-review-edit="${i}">تعديل</button></article>`;
}
function vReview() {
  if (!review) review = [];
  const list = review;
  const count = list.length;
  const copy = hero("راجع قبل الحفظ.", "اتأكد من كل دواء قبل ما نحفظ. راجع مع الصيدلي لو في كلمة مش واضحة.", `<button class="btn primary" data-act="savereview">حفظ الأدوية والمواعيد</button><button class="btn secondary" data-go="camera">إعادة التصوير</button>`, `<div class="hero-badges">${badge(`${count} أدوية للمراجعة`, "peach")}</div>`);
  return split(copy, `<div class="med-list review-list">${list.length ? list.map(reviewCard).join("") : "<article class=\"card empty-hero\"><h2>لسه مفيش نتيجة قراءة</h2><p>صوّر الروشتة أو ضيف الدواء يدويًا.</p></article>"}</div>`, "review-view");
}

function vSon() { if (S.linkedSnapshot) return vLinkedSon();
  const m = next();
  const w = weekly();
  if (!hasMeds()) {
    const copy = hero("متابعة والدك،<br> وبالك مطمن.", "لسه مفيش أدوية محفوظة على الجهاز ده. خلي والدك يضيف أدويته، أو جرّب الوضع التجريبي عشان تشوف الشكل النهائي.", `<button class="btn primary" data-go="roles">${ic("half")} افتح واجهة الحاج</button><button class="btn secondary" data-act="demo">جرّب وضع تجريبي</button>`);
    const visual = `<article class="card empty-hero"><div class="empty-hero-icon">${ic("heart")}</div><h2>مفيش بيانات لسه</h2><p>أول ما تتضاف أدوية، هنا هيظهر التزام والدك ونسبة الأسبوع.</p></article>`;
    return split(copy, linkJoinCard() + visual, "son-view");
  }
  const copy = hero("متابعة والدك،<br> وبالك مطمن.", `${w.taken} جرعة اتأكدت النهارده و${w.missed} لسه. تقدر تبعث تذكير، وتعديل الأدوية بموافقة من والدك.`, `<button class="btn primary" data-act="remind">${ic("bell")} إرسال تذكير</button><button class="text-link" data-go="analytics">شوف التحليلات</button>`);
  const visual = `<article class="card son-card"><div class="progress-ring" style="--progress:${(w.values[(new Date().getDay() + 1) % 7] || 0) * 3.6}deg"><div class="ring-inner"><strong>${w.values[(new Date().getDay() + 1) % 7] || 0}%</strong><span>الالتزام اليوم</span></div></div><div class="son-med"><span class="badge peach">الجرعة القادمة</span><h2 class="med-title">${esc(m.name)}</h2><p class="med-dose">${esc(shortTime(m))} — ${esc(m.dose)}</p><button class="btn secondary" data-go="meds">شوف جرعات اليوم</button></div></article>`;
  return split(copy, linkJoinCard() + visual, "son-view");
}

function chart() {
  const w = weekly();
  const days = ["السبت", "الأحد", "الاثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة"];
  const W = 600, H = 360, left = 54, right = 24, top = 42, bottom = 58;
  const x = i => W - right - i * (W - left - right) / 6;
  const y = n => top + (100 - n) * (H - top - bottom) / 100;
  const pts = w.values.map((n, i) => `${x(i)},${y(n)}`).join(" ");
  return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="رسم التزام الأسبوع">
    ${[0, 25, 50, 75, 100].map(n => `<line x1="${left}" x2="${W - right}" y1="${y(n)}" y2="${y(n)}" class="chart-grid"/><text x="${left - 8}" y="${y(n) + 5}" text-anchor="end" class="chart-axis">${n}%</text>`).join("")}
    <line x1="${left}" x2="${W - right}" y1="${y(w.avg)}" y2="${y(w.avg)}" class="chart-average"/><text x="${W / 2}" y="${y(w.avg) - 12}" text-anchor="middle" class="chart-average-label">المتوسط ${w.avg}%</text>
    <polyline points="${pts}" class="chart-line"/>
    ${w.values.map((n, i) => `<circle cx="${x(i)}" cy="${y(n)}" r="7" class="chart-point"/><text x="${x(i)}" y="${y(n) - 17}" text-anchor="middle" class="chart-value">${n}%</text><text x="${x(i)}" y="${H - 18}" text-anchor="middle" class="chart-day">${days[i]}</text>`).join("")}
  </svg><p class="chart-caption">السبت ← الجمعة</p>`;
}
async function adminRequest(method = "GET", body) {
  const options = { method, credentials: "same-origin", headers: { "Cache-Control": "no-cache" } };
  if (body) {
    options.headers["Content-Type"] = "application/json";
    options.body = JSON.stringify(body);
  }
  const response = await fetch("/api/admin", options);
  let data = {};
  try { data = await response.json(); } catch { /* the status below handles non-JSON responses */ }
  if (!response.ok) {
    const error = new Error(data.error || "تعذر الاتصال بالخادم");
    error.status = response.status;
    throw error;
  }
  return data;
}

async function checkAdminSession() {
  if (adminSessionChecked || adminCheckStarted || adminAuthenticated) return;
  adminCheckStarted = true;
  adminLoading = true;
  adminError = "";
  render();
  try {
    adminData = await adminRequest();
    adminAuthenticated = true;
  } catch (error) {
    adminAuthenticated = false;
    // A missing session simply shows the login form; configuration/network errors are shown too.
    if (error.status !== 401) adminError = error.message;
  } finally {
    adminLoading = false;
    adminSessionChecked = true;
    adminCheckStarted = false;
    render();
  }
}

async function adminLogin(token) {
  if (adminLoading) return;
  if (!token) { adminError = "اكتب رمز الأدمن الأول"; render(); return; }
  adminLoading = true;
  adminError = "";
  render();
  try {
    adminData = await adminRequest("POST", { token });
    adminAuthenticated = true;
    adminSessionChecked = true;
  } catch (error) {
    adminAuthenticated = false;
    adminError = error.message;
  } finally {
    adminLoading = false;
    render();
  }
}

async function adminLogout() {
  try {
    await adminRequest("DELETE");
  } catch {
    toast("تعذر تأكيد الخروج من الخادم، حاول مرة تانية");
    return;
  }
  adminAuthenticated = false;
  adminData = null;
  adminSessionChecked = true;
  adminCheckStarted = false;
  adminError = "";
  go("analytics");
  toast("تم خروج الأدمن");
}

async function checkOcr() {
  if (ocrCheck?.loading) return;
  ocrCheck = { loading: true };
  render();
  try {
    const r = await fetch("/api/prescription", { credentials: "same-origin", cache: "no-store" });
    const j = await r.json().catch(() => ({}));
    ocrCheck = r.ok
      ? { configured: Boolean(j.configured), env: j.env || "", platform: j.platform || "", error: j.configured ? "" : "مفيش متغير بيئة بالمفتاح المطلوب على السيرفر ده." }
      : { configured: false, error: j.error || `السيرفر رد بـ ${r.status}` };
  } catch {
    ocrCheck = { configured: false, error: "مفيش اتصال بالسيرفر." };
  }
  render();
  toast(ocrCheck.configured ? "خدمة قراءة الروشتة شغالة" : "خدمة قراءة الروشتة مش مفعّلة");
}

function vAdmin() {
  if (adminLoading && !adminAuthenticated) {
    return `<section class="view admin-view"><div class="card admin-login"><div class="admin-lock">${ic("lock")}</div><h1>جاري التحقق…</h1><p class="muted" role="status">بنأكد دخول الأدمن على الخادم.</p></div></section>`;
  }
  if (!adminAuthenticated) {
    return `<section class="view admin-view"><div class="card admin-login">
      <div class="admin-lock">${ic("lock")}</div><span class="eyebrow">دخول خاص</span>
      <h1>لوحة الأدمن</h1><p class="muted">ادخل رمز الأدمن عشان تفتح الواجهة الخاصة.</p>
      <form id="adminLoginForm" class="admin-form">
        <label for="admin-token">رمز الأدمن</label>
        <input id="admin-token" name="token" type="password" dir="ltr" autocomplete="current-password" required placeholder="رمز الأدمن" />
        ${adminError ? `<p class="form-error" role="alert">${esc(adminError)}</p>` : ""}
        <button class="btn primary" type="submit">دخول</button>
      </form>
      <button class="text-link admin-back" data-go="analytics">رجوع للتحليلات</button>
    </div></section>`;
  }
  const w = weekly();
  return `<section class="view admin-view">
    <div class="admin-heading"><div><span class="eyebrow">دخول خاص</span><h1>لوحة الأدمن</h1><p class="hero-desc">واجهة خاصة، بعيدة عن اختيار الواجهات العادية.</p></div><button class="btn ghost small" data-act="admin-logout">خروج</button></div>
    <div class="admin-grid">
      <article class="card admin-overview"><div class="admin-overview-icon">${ic("chart")}</div><h2>ملخص هذا الجهاز</h2><p class="muted">ملخص الالتزام والمواعيد المحفوظة في المتصفح الحالي.</p>
        <div class="admin-kpis"><div><strong>${w.avg}%</strong><span>متوسط الأسبوع</span></div><div><strong>${S.meds.length}</strong><span>أدوية</span></div><div><strong>${S.appts.length}</strong><span>مواعيد</span></div></div>
        <button class="btn secondary" data-go="analytics">فتح التحليلات</button>
      </article>
      <article class="card admin-note"><div class="admin-lock small">${ic("cam")}</div><h2>فحص قراءة الروشتة</h2><p class="muted">اتأكد إن مفتاح Gemini واصل للسيرفر اللي شغال عليه الموقع (${esc(location.hostname)}).</p><button class="btn secondary" data-act="checkocr" ${ocrCheck?.loading ? "disabled" : ""}>${ocrCheck?.loading ? "بنفحص…" : "افحص الخدمة"}</button>${ocrCheck && !ocrCheck.loading ? `<p class="${ocrCheck.configured ? "check-ok" : "form-error"}" role="status">${ocrCheck.configured ? `شغالة تمام — المفتاح واصل${ocrCheck.env ? ` باسم ${esc(ocrCheck.env)}` : ""}${ocrCheck.platform ? ` (${esc(ocrCheck.platform)})` : ""}.` : `مش مفعّلة: ${esc(ocrCheck.error || "المفتاح مش واصل")}`}</p>` : ""}</article>
      <article class="card admin-note"><div class="admin-lock small">${ic("lock")}</div><h2>دخول مؤمّن</h2><p class="muted">تم التحقق من رمز الأدمن على الخادم. الجلسة الخاصة بهذا المتصفح سارية لمدة 8 ساعات.</p><button class="text-link" data-go="roles">الرجوع لاختيار الواجهة</button></article>
    </div>
  </section>`;
}

function vAccount() {
  const canDelete = Boolean(googleUser);
  return `<section class="view account-view">
    <div class="account-heading"><div class="account-avatar">${ic("user")}</div><div><span class="eyebrow">الخطوة الأخيرة</span><h1>حسابك</h1><p class="hero-desc">راجع بياناتك، أو احذف حسابك نهائيًا إذا اخترت ذلك.</p></div></div>
    <div class="account-grid"><article class="card account-summary"><h2>ربط ابنك بتحليلك</h2><p class="muted">ولّد كودًا وابعته لابنك، يدخّله في حساب الابن فيظهر له التزامك وجرعاتك ومواعيدك الفعلية ويتحدث تلقائيًا.</p>${S.linkCode ? `<div class="link-code-box" dir="ltr">${esc(String(S.linkCode).replace(/(.{4})/g, "$1 ").trim())}</div><div class="link-actions"><button class="btn primary" data-act="copycode">نسخ الكود</button><button class="btn secondary" data-act="genlink">توليد كود جديد</button><button class="btn ghost" data-act="revokelink">إلغاء الربط</button></div>` : `<div class="link-actions"><button class="btn primary" data-act="genlink">توليد كود ربط</button></div>`}<p><a href="/privacy.html">سياسة الخصوصية</a></p></article>
      <article class="card account-summary"><div class="account-summary-icon">${ic("check")}</div><h2>ملخص بياناتك</h2><p class="muted">${esc(googleUser?.name || "حساب Google")}</p><div class="admin-kpis"><div><strong>${S.meds.length}</strong><span>أدوية</span></div><div><strong>${S.appts.length}</strong><span>مواعيد</span></div><div><strong>${weekly().avg}%</strong><span>الالتزام</span></div></div><p class="account-note">البيانات دي محفوظة حاليًا في المتصفح الحالي.</p></article>
      <article class="card danger-zone"><div class="danger-zone-icon">${ic("trash")}</div><span class="eyebrow">منطقة حساسة</span><h2>حذف الحساب نهائيًا</h2><p>هيتم مسح حسابك من دوايا والبيانات المرتبطة به من الداتابيس. <strong>مش هينفع ترجع بعد الحذف.</strong> حساب Google نفسه مش هيتشال.</p><ul class="delete-list"><li>الأدوية والمواعيد</li><li>التزام الجرعات والتنبيهات</li><li>روابط الحسابات</li></ul><button class="btn delete-account-btn" data-act="delete-account" ${canDelete ? "" : "disabled"}>${ic("trash")} حذف الحساب نهائيًا</button>${canDelete ? "" : `<button class="text-link" data-go="login">سجّل الدخول بـ Google تاني عشان الحذف</button>`}</article>
    </div>
  </section>`;
}

function vDeleteConfirm() {
  if (deleteLoading) {
    return `<section class="view delete-confirm-view"><div class="card delete-confirm-card"><div class="delete-warning-icon">${ic("lock")}</div><h1>بنحذف الحساب…</h1><p class="muted" role="status">بنأكد الحذف على الخادم. سيّب الصفحة مفتوحة لحظة.</p></div></section>`;
  }
  if (!googleUser) {
    return `<section class="view delete-confirm-view"><div class="card delete-confirm-card"><div class="delete-warning-icon">${ic("lock")}</div><h1>سجّل الدخول أولًا</h1><p class="muted">لأمان حسابك، نحتاج التحقق من Google مرة تانية قبل الحذف.</p><button class="btn primary" data-go="login">سجّل الدخول بـ Google</button><button class="text-link" data-go="account">رجوع للحساب</button></div></section>`;
  }
  return `<section class="view delete-confirm-view"><div class="card delete-confirm-card">
    <div class="delete-warning-icon">${ic("alert")}</div><span class="eyebrow">تأكيد أخير</span><h1>متأكد إنك عايز تحذف حسابك؟</h1>
    <p class="delete-confirm-lead">الحذف نهائي ومش هينفع نرجع البيانات بعديه.</p>
    <div class="delete-warning-list"><span>${ic("trash")} بيانات حسابك في دوايا</span><span>${ic("pill")} الأدوية والمواعيد</span><span>${ic("chart")} الالتزام والتنبيهات والروابط</span></div>
    <form id="deleteAccountForm" class="delete-confirm-form">
      <label for="deleteConfirmation">اكتب <strong>حذف</strong> عشان تؤكد</label>
      <input id="deleteConfirmation" name="confirmation" type="text" dir="rtl" autocomplete="off" required placeholder="حذف" />
      ${deleteError ? `<p class="form-error" role="alert">${esc(deleteError)}</p>` : ""}
      <button class="btn delete-account-btn" type="submit" disabled>${ic("trash")} حذف الحساب نهائيًا</button>
    </form>
    <button class="text-link" data-go="account">إلغاء والرجوع للحساب</button>
  </div></section>`;
}

async function deleteAccount(confirmation) {
  if (confirmation !== "حذف") { deleteError = "اكتب «حذف» بالضبط عشان تؤكد"; render(); return; }
  if (!googleUser) { toast("سجّل الدخول بـ Google مرة تانية قبل الحذف"); go("login"); return; }
  deleteLoading = true;
  deleteError = "";
  render();
  try {
    const response = await fetch("/api/account/delete", { method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ credential: googleCredential || "", confirmation }) });
    let data = {};
    try { data = await response.json(); } catch { /* handled by the status below */ }
    if (!response.ok) throw new Error(data.error || "تعذر حذف الحساب من الخادم");
    localStorage.removeItem("dawaya");
    S = blankState();
    save();
    googleUser = null;
    googleCredential = null;
    googleInit = false;
    googleSessionChecked = true;
    review = null;
    photo = null;
    editId = null;
    deleteLoading = false;
    go("welcome");
    toast("تم حذف الحساب والبيانات نهائيًا");
  } catch (error) {
    deleteLoading = false;
    deleteError = error.message;
    render();
  }
}

function vAnalytics() {
  const w = weekly();
  const done = w.taken;
  const left = w.missed;
  const copy = hero("الالتزام الأسبوع<br> باين على طول.", hasMeds() ? `متوسط الأسبوع ${w.avg}%، وفيه ${done} جرعة متأكدة و${left} لسه.` : "لسه مفيش أدوية محفوظة، فأول ما تضيفها هتبان نسبة الالتزام هنا.", `<button class="btn primary" data-act="summary">${ic("bell")} ابعت ملخص للابن</button><button class="btn secondary" data-go="${S.role === "son" ? "son" : "home"}">رجوع ${S.role === "son" ? "لوحة الابن" : "الرئيسية"}</button>`, `<div class="hero-badges">${badge(`${done} جرعة تمت`, "blue")}${badge(`${left} جرعة لسه`, "peach")}</div>`);
  return split(copy, `<article class="card chart-card"><h2>الالتزام من السبت للجمعة</h2>${chart()}</article>`, "analytics-view");
}

function vAlarm() {
  const m = next();
  return `<section class="view alarm-view"><div class="alarm-symbol">${ic("half")}</div><h1>ميعاد الدواء</h1><article class="card alarm-card"><h2 class="med-title">${esc(m.name)}</h2><p class="med-dose">${esc(m.dose)}</p><strong class="alarm-time">${esc(shortTime(m))}</strong></article><div class="actions"><button class="btn secondary" data-act="voice">${ic("vol")} اسمع اسم الدواء</button><button class="btn primary" data-act="alarmtaken">أخذت الدواء الآن ✓</button></div></section>`;
}

const views = { welcome: vWelcome, start: vStart, login: vLogin, intro: vIntro, home: vHome, elder: vElder, roles: vRoles, meds: vMeds, add: vAdd, appts: vAppts, camera: vCamera, reading: vReading, review: vReview, son: vSon, admin: vAdmin, analytics: vAnalytics, account: vAccount, deleteConfirm: vDeleteConfirm, alarm: vAlarm };
const titles = { welcome: "أهلًا بيك", start: "أول خطوة", login: "تسجيل الدخول", roles: "تبديل الواجهة", home: "الرئيسية", elder: "الرئيسية", son: "لوحة الابن", admin: "لوحة الأدمن", meds: "أدويتي", add: "إضافة دواء", appts: "مواعيدي", camera: "تصوير الروشتة", reading: "قراءة الروشتة", review: "مراجعة الأدوية", analytics: "التحليلات", account: "حسابك", deleteConfirm: "تأكيد حذف الحساب", alarm: "تنبيه الجرعة" };
const pageHints = {
  welcome: "اختار مين اللي هيستخدم التطبيق، وبعدها كل حاجة بزر واحد كبير.",
  start: "أول خطوة: صوّر الروشتة أو اكتب الدوا بنفسك.",
  login: "تسجيل الدخول اختياري — تقدر تكمّل من غيره.",
  roles: "اختار «الحاج الكبير» أو «الابن المتابع» وابدأ.",
  home: "هنا تشوف الجرعة الجاية، تسمع اسمها، أو تأكد إنها اتاخدت.",
  elder: "هنا تشوف الجرعة الجاية، تسمع اسمها، أو تأكد إنها اتاخدت.",
  son: "هنا تشوف التزام والدك، وتبعثله تذكير.",
  meds: "هنا تشوف أدويتك وميعادها، أو تضيف دواء جديد.",
  add: "اكتب تفاصيل الدواء، وبعدين اضغط «حفظ الدواء».",
  appts: "هنا تشوف مواعيدك، أو تضيف موعد جديد.",
  camera: "صوّر الروشتة أو اختار صورة من الهاتف.",
  reading: "استنى قراءة الروشتة، وبعدين راجع الأدوية.",
  review: "راجع كل دواء وعدّله قبل «حفظ الأدوية».",
  analytics: "شوف التزام الأسبوع أو ابعت ملخص للابن.",
  admin: "دخول خاص لصاحب التطبيق بعد التحقق من رمز الأدمن.",
  account: "راجع بياناتك أو اطلب حذف الحساب نهائيًا.",
  deleteConfirm: "اكتب «حذف» بعد مراجعة التحذير لتأكيد الحذف."
};

function homeForRole() { return S.role === "son" ? "son" : "home"; }
function syncRoleToView() {
  const role = view === "son" ? "son" : view === "elder" ? "elder" : null;
  if (role && role !== S.role) { S.role = role; save(); }
}
const flowViews = ["home", "meds", "appts"];
const flowLabel = item => item === "home" && S.role === "son" ? "متابعة الابن" : { home: "الجرعة الجاية", meds: "الأدوية", appts: "المواعيد" }[item];

// «son» هو نفس الرئيسية لكن بواجهة الابن، فبنعتبره أول خطوة.
const flowCurrent = () => view === "son" ? "home" : view;

function moreLinks() {
  const items = [
    ["analytics", "التحليلات", "chart"],
    ["account", "حسابك", "user"],
    ["roles", "تبديل الواجهة", "half"]
  ];
  return `<div class="more-links" aria-label="روابط إضافية"><span class="more-label">المزيد</span>${items.map(([target, label, icon]) => `<button class="more-link" data-go="${target}">${ic(icon)} ${label}</button>`).join("")}${S.demo ? `<button class="more-link demo-off" data-act="exitdemo">${ic("alert")} خروج من الوضع التجريبي</button>` : `<button class="more-link" data-act="demo">${ic("play")} الوضع التجريبي</button>`}</div>`;
}

function flowControls() {
  const current = flowCurrent();
  const index = flowViews.indexOf(current);
  if (index >= 0) {
    return `<div class="flow-footer"><div class="flow-progress"><span>الخطوة ${index + 1} من ${flowViews.length} · ${flowLabel(current)}</span><div class="flow-dots">${flowViews.map((item, i) => `<span class="${i === index ? "on" : i < index ? "done" : ""}" title="${flowLabel(item)}"></span>`).join("")}</div></div><div class="flow-actions"><button class="btn secondary" data-flow="prev" ${index === 0 ? "disabled" : ""}>${ic("back")} السابق</button>${index < flowViews.length - 1 ? `<button class="btn primary" data-flow="next">التالي ${ic("arrow")}</button>` : `<span class="flow-end">آخر خطوة</span>`}</div></div>${moreLinks()}`;
  }
  const parents = { add: hasMeds() ? "meds" : "home", camera: hasMeds() ? "meds" : "home", reading: "camera", review: "camera", admin: "analytics", alarm: "home", start: "welcome" };
  if (parents[view]) return `<div class="flow-footer flow-footer-single"><button class="text-link" data-go="${parents[view]}">${ic("back")} رجوع</button></div>${view === "admin" || view === "analytics" || view === "account" ? moreLinks() : ""}`;
  return "";
}
function flowGo(direction) {
  const index = flowViews.indexOf(flowCurrent());
  if (index < 0) return;
  const target = direction === "next" ? flowViews[index + 1] : flowViews[index - 1];
  if (target) go(target);
}

function contextBar() {
  if (["intro", "alarm", "roles", "login", "welcome", "start", "camera", "reading"].includes(view)) return "";
  const isAdmin = view === "admin";
  const isSon = !isAdmin && S.role === "son";
  const roleLabel = isAdmin ? "واجهة الأدمن" : isSon ? "واجهة الابن المتابع" : "واجهة الحاج الكبير";
  const roleIcon = isAdmin ? "lock" : isSon ? "heart" : "half";
  return `<div class="context-bar" aria-label="موقعك الحالي"><div class="context-place"><span class="context-role">${ic(roleIcon)} ${roleLabel}</span><span class="context-divider" aria-hidden="true">/</span><strong>${titles[view] || "دوايا ومواعيدي"}</strong></div><p class="context-hint">${pageHints[view] || "استخدم أزرار السابق والتالي لمتابعة الخطوات."}</p></div>`;
}
function renderHeader() {
  const brand = `<a class="brand" href="#${S.started ? homeForRole() : "welcome"}">دوايا ومواعيدي</a>`;
  if (view === "welcome") {
    topbar.innerHTML = `${brand}<div class="topbar-center">أهلًا بيك</div>`;
  } else if (view === "intro") {
    topbar.innerHTML = `${brand}<nav class="topbar-links" aria-label="روابط التعارف"><button data-go="intro">الفكرة</button><button data-role="elder">للمريض</button><button data-role="son">للأسرة</button></nav><button class="start-btn" data-go="roles">ابدأ الآن</button>`;
  } else if (view === "alarm") {
    topbar.innerHTML = `${brand}<span class="alarm-label">${ic("bell")} تنبيه جرعة</span>`;
  } else if (view === "login") {
    topbar.innerHTML = `${brand}<div class="topbar-center">تسجيل الدخول</div>`;
  } else {
    topbar.innerHTML = `${brand}<div class="topbar-center">${titles[view] || "دوايا ومواعيدي"}</div>`;
  }
}
function renderNav() {
  // The guided flow uses Previous/Next controls instead of the bottom navigation.
  document.body.classList.add("no-nav");
  nav.style.display = "none";
  nav.innerHTML = "";
}
// ===== تثبيت التطبيق (PWA Install Prompt) =====
let deferredInstallPrompt = null;
const INSTALL_DISMISSED_KEY = "dawaya_install_dismissed";
const isStandalone = () =>
  (window.matchMedia && window.matchMedia("(display-mode: standalone)").matches) ||
  window.navigator.standalone === true;
const isIOS = () => /iPad|iPhone|iPod/.test(navigator.userAgent) && !window.MSStream;
function installBanner() {
  if (isStandalone()) return "";
  try { if (localStorage.getItem(INSTALL_DISMISSED_KEY) === "1") return ""; } catch {}
  if (deferredInstallPrompt) {
    return `<div class="install-banner" role="region" aria-label="تثبيت التطبيق"><div class="install-icon">${ic("pill")}</div><div class="install-text"><strong>حمّل دوايا ومواعيدي كتطبيق</strong><p>عشان يفتح بسرعة وتوصلك التنبيهات في ميعادها حتى لو قفلت المتصفح.</p></div><button class="btn primary small" data-act="install-app">حمّل التطبيق</button><button class="text-link" data-act="dismiss-install" aria-label="إغلاق">بعدين</button></div>`;
  }
  if (isIOS()) {
    return `<div class="install-banner" role="region" aria-label="تثبيت التطبيق"><div class="install-icon">${ic("pill")}</div><div class="install-text"><strong>ثبّت التطبيق على الآيفون</strong><p>اضغط زر المشاركة ثم <strong>إضافة إلى الشاشة الرئيسية</strong>.</p></div><button class="text-link" data-act="dismiss-install" aria-label="إغلاق">تمام</button></div>`;
  }
  return "";
}
addEventListener("beforeinstallprompt", e => {
  e.preventDefault();
  deferredInstallPrompt = e;
  if (view !== "camera" && !document.querySelector("#medform,#af")) render();
});
addEventListener("appinstalled", () => {
  deferredInstallPrompt = null;
  try { localStorage.setItem(INSTALL_DISMISSED_KEY, "1"); } catch {}
  toast("تمام، التطبيق اتثبت على جهازك");
  if (view !== "camera" && !document.querySelector("#medform,#af")) render();
});

function render() {
  if (view !== "camera") stopCam();
  destroyTimePickers(); // هدم الـ picker القديم قبل إعادة بناء الواجهة عشان مايبقاش فيه نماذج فضية
  renderHeader();
  app.innerHTML = installBanner() + demoBanner() + reminderBanner() + contextBar() + views[view]() + flowControls();
  renderNav();
  bind();
  if (view === "login") initGoogle();
  if (view === "camera") startCamera();
  window.scrollTo(0, 0);
}

function demoBanner() {
  if (!S.demo) return "";
  return `<div class="demo-banner" role="status">${ic("alert")}<span><strong>وضع تجريبي.</strong> البيانات اللي بتشوفها جاهزة للعرض بس ومش بيانات حقيقية.</span><button class="btn ghost small" data-act="exitdemo">خروج</button></div>`;
}

function go(v) {
  if (!views[v]) v = S.started ? homeForRole() : "welcome";
  const keepEdit = v === "add" && editId !== null;
  if (v !== "camera") { readError = ""; readErrorHint = ""; camError = ""; }
  if (v !== "camera" && v !== "reading") photo = null;
  view = v;
  if (v === "deleteConfirm") deleteError = "";
  if (v === "admin") {
    // Re-check the cookie whenever the private area is opened.
    adminAuthenticated = false;
    adminData = null;
    adminSessionChecked = false;
    adminCheckStarted = false;
    adminError = "";
  }
  syncRoleToView();
  if (!keepEdit) { editId = null; doseTimes = null; medDraft = null; }
  if (location.hash.slice(1) !== v) location.hash = v;
  render();
  if (v === "admin") checkAdminSession();
}
function stopCam() { stream?.getTracks().forEach(t => t.stop()); stream = null; }

// ===== الكاميرا: ضغطة واحدة = تصوير + قراءة =====
function attachVideo() {
  const frame = $("#frame");
  if (!frame || !stream) return;
  if (frame.querySelector("video")) return;
  frame.innerHTML = '<video autoplay playsinline muted></video>';
  const video = frame.querySelector("video");
  video.srcObject = stream;
  video.play?.().catch(() => {});
}

async function startCamera() {
  if (view !== "camera" || photo || readLoading) return;
  if (stream) { attachVideo(); return; }
  if (camBusy) return;
  camBusy = true;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" }, width: { ideal: 1920 }, height: { ideal: 1440 } }, audio: false });
    camError = "";
    attachVideo();
  } catch {
    camError = "مش قادرين نفتح الكاميرا. اسمح للمتصفح باستخدام الكاميرا، أو اختار صورة من الهاتف بالزرار اللي تحت.";
    const box = $("#cam-error");
    if (box) { box.hidden = false; box.textContent = camError; }
  } finally { camBusy = false; }
}

function compressFromVideo(video) {
  const maxSide = 1600;
  const scale = Math.min(1, maxSide / Math.max(video.videoWidth, video.videoHeight));
  const c = document.createElement("canvas");
  c.width = Math.round(video.videoWidth * scale);
  c.height = Math.round(video.videoHeight * scale);
  c.getContext("2d").drawImage(video, 0, 0, c.width, c.height);
  return c.toDataURL("image/jpeg", .82);
}

async function shoot() {
  if (readLoading) return;
  if (!photo) {
    if (!stream) {
      await startCamera();
      if (!stream) { $("#file")?.click(); return; }
    }
    const video = $("#frame video");
    if (!video || !video.videoWidth) {
      toast("استنى ثانية والكاميرا بتجهز، وبعدين اضغط تاني");
      return;
    }
    photo = compressFromVideo(video);
    stopCam();
  }
  readPhoto();
}

function keySetupHint() {
  const host = location.hostname;
  const where = /\.pages\.dev$/i.test(host)
    ? "الموقع شغال على Cloudflare Pages: Settings ← Variables and Secrets ← ضيف Secret اسمه GEMINI_API_KEY ← وبعدها Retry deployment."
    : /\.vercel\.app$/i.test(host)
      ? "الموقع شغال على Vercel: Project ← Settings ← Environment Variables ← ضيف GEMINI_API_KEY على Production ← وبعدها Redeploy."
      : `الموقع على ${host}: ضيف متغير بيئة اسمه GEMINI_API_KEY في الاستضافة اللي شغالة عليه.`;
  return `${where} ولو المفتاح متضاف خلاص، اتأكد إنك عملت نشر جديد بعده.`;
}

async function readPhoto() {
  if (!photo) { toast("صوّر الروشتة الأول"); return; }
  if (readLoading) return;
  readError = "";
  readErrorHint = "";
  camError = "";
  readLoading = true;
  go("reading");
  let list = null, failure = "";
  try {
    const r = await fetch("/api/prescription", {
      method: "POST",
      credentials: "same-origin",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ image: photo })
    });
    let j = {};
    try { j = await r.json(); } catch { /* non-JSON response */ }
    if (r.ok && Array.isArray(j.medications) && j.medications.length) list = j.medications;     else if (typeof j.error === "string" && j.error.trim()) { failure = j.error.trim() + (j.code ? " (" + j.code + ")" : ""); if (r.status === 503) readErrorHint = keySetupHint(); }
    else if (r.status === 503) { failure = "خدمة قراءة الروشتة مش مفعّلة على الخادم (مفتاح Gemini مش واصل للسيرفر اللي شغال عليه الموقع)."; readErrorHint = keySetupHint(); }
    else if (r.status === 400) failure = "الصورة كبيرة أوي أو مش مقروءة. جرّب صورة أقرب وأوضح.";
    else if (r.status === 401 || r.status === 403) failure = "خدمة القراءة رافضة الطلب. جرّب تاني بعد شوية.";
    else failure = j.error || "السيرفر مردّش بأدوية واضحة من الصورة دي.";
  } catch {
    failure = "مفيش اتصال بالسيرفر. اتأكد من الإنترنت وجرّب تاني.";
  }
  readLoading = false;
  if (!list) {
    review = null; reviewEdit = null; readError = failure;
    if (view === "camera" || view === "reading") go("camera");
    toast("مش قادرين نقرا الروشتة — جرّب صورة تانية");
    return;
  }
  review = list.map((m, i) => {
    const explicit = parseTimeText(m.time);
    const hours = explicit ? 0 : frequencyHours(m);
    const times = explicit ? [{ id: `review-${i}-t1`, time: explicit.hhmm, period: explicit.period }] : slotsFromFrequency(hours);
    return {
      id: m.id || `review-${i}`,
      name: String(m.name || "").trim() || "دواء غير واضح ؟",
      dose: String(m.dose || "").trim() || "الجرعة ؟",
      frequencyHours: hours || "",
      times,
      time: explicit ? String(m.time).trim() : times.length ? times.map(t => fmtSlot(t)).join(" و") : "",
      timeShort: explicit ? (m.timeShort || "") : times.length ? fmtSlot(times[0]) : "",
      qty: Number(m.qty) || 30,
      taken: false
    };
  });
  reviewEdit = null;
  photo = null;
  if (view === "camera" || view === "reading") go("review"); else toast("نتيجة قراءة الروشتة جاهزة للمراجعة");
  toast(`لقينا ${review.length} ${review.length === 1 ? "دواء" : "أدوية"} — راجعها قبل الحفظ`);
}
function saveReview() {
  if (!review?.length) { toast("مفيش أدوية للمراجعة"); return; }
  const missing = review.findIndex(m => !(Array.isArray(m.times) && m.times.length) && !parseTimeText(m.time));
  if (missing >= 0) { reviewEdit = missing; render(); toast("ياريت حدد معاد للدواء قبل الحفظ"); return; }
  S.meds = review.map((m, i) => {
    const parsed = parseTimeText(m.time);
    return {
      ...m,
      id: m.id || Date.now() + i,
      name: String(m.name || "").trim() || "دواء",
      dose: String(m.dose || "").trim() || "الجرعة",
      time: String(m.time || "").trim(),
      times: Array.isArray(m.times) && m.times.length ? m.times : [{ id: `rv-${i}-t1`, time: parsed.hhmm, period: parsed.period }],
      timeShort: m.timeShort || shortTime(m),
      qty: Number(m.qty) || 0,
      takenTimes: {}
    };
  });
  review = null;
  reviewEdit = null;
  save();
  go("meds");
  toast("اتحفظت الأدوية والمواعيد");
}

function snapshotMed(m) { return { id: String(m.id || ""), name: m.name, dose: m.dose, type: m.type || "", repeat: m.repeat || "كل يوم", alert: m.alert || "تنبيه صوتي", qty: m.qty, times: doseSlots(m).map(s => fmtSlot(s)), rawTimes: (m.times || []).map(t => ({ id: String(t.id || ""), time: String(t.time || "09:00").slice(0, 5), period: t.period || "صباحًا" })), takenTimes: m.takenTimes || {}, takenToday: doseSlots(m).filter(s => isTaken(m, s, todayKey())).length, totalToday: doseSlots(m).length }; }
function linkSnapshot() { return { name: googleUser?.name || "والدك", weekly: S.weekly, meds: S.meds.map(snapshotMed), appts: S.appts.map(a => ({ id: String(a.id || ""), title: a.title, when: a.when, day: a.day, time: a.time, time24: a.time24 || "", place: a.place, date: a.date || "", status: a.status })), updatedAt: Date.now() }; }
function mergeLinkedSnapshot(p) {
  if (!p || S.demo) return false;
  let changed = false;
  for (const m of (p.meds || [])) {
    if (!m.rawTimes?.length) continue;
    const key = String(m.id || `${m.name}|${m.dose}|${m.rawTimes.map(t => t.time + t.period).join(",")}`);
    const existing = S.meds.find(x => String(x.id) === String(m.id) || `${x.name}|${x.dose}|${(x.times || []).map(t => t.time + t.period).join(",")}` === key);
    const item = { id: existing?.id || (Number(m.id) || Date.now() + Math.floor(Math.random() * 1000)), name: m.name, dose: m.dose, type: m.type || "قرص", repeat: m.repeat || "كل يوم", alert: m.alert || "تنبيه صوتي", qty: Number(m.qty) || 0, times: m.rawTimes, takenTimes: existing?.takenTimes || m.takenTimes || {} };
    if (!existing) { S.meds.push(item); changed = true; }
    else if (JSON.stringify({ ...existing, takenTimes: {} }) !== JSON.stringify({ ...item, takenTimes: {} })) { Object.assign(existing, item); changed = true; }
  }
  for (const a of (p.appts || [])) {
    const existing = S.appts.find(x => String(x.id) === String(a.id) || (x.title === a.title && x.date === a.date && x.time === a.time));
    if (!existing && a.title) { S.appts.push({ ...a, id: Number(a.id) || Date.now() + Math.floor(Math.random() * 1000) }); changed = true; }
  }
  if (changed) { localStorage.setItem("dawaya", JSON.stringify(S)); if (typeof render === "function") render(); }
  return changed;
}
async function pullLinkUpdates() {
  if (!S.linkCode || !S.linkOwner || S.demo) return;
  try {
    const r = await fetch("/api/link", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "owner-fetch", code: S.linkCode, ownerToken: S.linkOwner }) });
    const j = await r.json(); if (j.ok) mergeLinkedSnapshot(j.snapshot);
  } catch {}
}
let _linkSyncT = null;
function syncLink() {
  if (S.demo) return;
  clearTimeout(_linkSyncT);
  _linkSyncT = setTimeout(async () => {
    try {
      if (S.linkCode && S.linkOwner) {
        await pullLinkUpdates();
        await fetch("/api/link", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "update", code: S.linkCode, ownerToken: S.linkOwner, snapshot: linkSnapshot() }) });
      } else if (S.linkCodeSon && S.linkedSnapshot) {
        S.linkedSnapshot.updatedAt = Date.now();
        await fetch("/api/link", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "son-update", code: S.linkCodeSon, snapshot: S.linkedSnapshot }) });
      }
    } catch {}
  }, 800);
}
setTimeout(() => { pullLinkUpdates(); setInterval(pullLinkUpdates, 15000); }, 1000);
function linkJoinCard() { return `<article class="card account-summary"><h2>ربط حساب والدك</h2><p class="muted">ادخل كود الربط اللي والدك ولّده من حسابه عشان يظهر لك تحليله الفعلي.</p><form id="linkform" novalidate><label>كود الربط<textarea name="linkcode" autocomplete="off" rows="3" placeholder="الصق كود الربط هنا"></textarea></label><button class="btn primary">ربط وعرض التحليل</button></form></article>`; }
function vLinkedSon() { const p = S.linkedSnapshot; const vals = Array.isArray(p.weekly) ? p.weekly : []; const today = vals[(new Date().getDay() + 1) % 7] || 0; const avg = vals.length ? Math.round(vals.reduce((a, b) => a + (+b || 0), 0) / vals.length) : 0; return `<section class="view son-view"><div class="account-heading"><div><span class="eyebrow">حساب الابن</span><h1>تحليل ${esc(p.name || "والدك")}</h1><p class="hero-desc">آخر تحديث: ${p.updatedAt ? new Date(p.updatedAt).toLocaleString("ar-EG") : "—"}</p></div></div><div class="account-grid"><article class="card account-summary"><h2>الالتزام</h2><div class="admin-kpis"><div><strong>${today}%</strong><span>النهارده</span></div><div><strong>${avg}%</strong><span>متوسط الأسبوع</span></div><div><strong>${(p.meds || []).length}</strong><span>أدوية</span></div><div><strong>${(p.appts || []).length}</strong><span>مواعيد</span></div></div><button class="btn secondary" data-act="refreshlink">تحديث التحليل</button> <button class="btn secondary" data-act="unlinkson">فك الربط</button></article><article class="card"><h2>الأدوية والجرعات</h2>${(p.meds || []).length ? p.meds.map(m => `<p><strong>${esc(m.name)}</strong> — ${esc(m.dose || "")} · ${(m.times || []).map(esc).join("، ")} · اتأكد ${m.takenToday || 0} من ${m.totalToday || 0} النهارده · المخزون ${esc(m.qty ?? "—")} ${esc(unit(m))}</p>`).join("") : "<p class=\"muted\">مفيش أدوية مسجلة.</p>"}</article><article class="card"><h2>المواعيد</h2>${(p.appts || []).length ? p.appts.map(a => `<p><strong>${esc(a.title)}</strong> — ${esc(a.when || a.day || "")} ${esc(a.time || "")} · ${esc(a.place || "")}</p>`).join("") : "<p class=\"muted\">مفيش مواعيد مسجلة.</p>"}</article></div></section>`; }
function showApptForm(a = null) { const today = new Date(); const iso = today.toISOString().slice(0, 10); const parsedTime = String(a?.time || "").match(/(\d{1,2})[:٫](\d{2})/); let hh = parsedTime ? +parsedTime[1] : today.getHours(); if (/م|مساء/.test(a?.time || "") && hh < 12) hh += 12; const t24 = a?.time24 || `${String(hh).padStart(2, "0")}:${parsedTime ? parsedTime[2] : String(today.getMinutes()).padStart(2, "0")}`; const dateValue = a?.date || iso; $("#apptform").innerHTML = `<article class="card appt-form-card"><form id="af" novalidate><label>الموعد<input name="title" value="${esc(a?.title || "")}" placeholder="دكتور القلب"></label><div class="form-row"><label>التاريخ<input name="date" type="date" value="${esc(dateValue)}"></label><label>الوقت<input name="time" type="time" value="${esc(t24)}"></label></div><label>المكان<input name="place" value="${esc(a?.place || "")}" placeholder="المكان"></label><button class="btn primary">${a ? "حفظ التعديل" : "حفظ الموعد"}</button></form></article>`; $("#af").onsubmit = e => { e.preventDefault(); const d = new FormData(e.target); const title = String(d.get("title") || "").trim(), date = String(d.get("date") || ""), time = String(d.get("time") || ""); if (!title || !date || !time) { toast("من فضلك املا اسم الموعد والتاريخ والوقت"); return; } const dt = new Date(`${date}T${time}:00`); const item = { ...(a || {}), id: a?.id || Date.now(), title, date, time24: time, when: dt.toLocaleDateString("ar-EG", { weekday: "long", day: "numeric", month: "long" }), day: dt.toLocaleDateString("ar-EG", { weekday: "long" }), time: dt.toLocaleTimeString("ar-EG", { hour: "numeric", minute: "2-digit" }), place: String(d.get("place") || "").trim() || "المكان", status: dt < new Date() ? "منتهي" : "القادم" }; if (a) S.appts = S.appts.map(x => x.id == a.id ? item : x); else S.appts.push(item); save(); render(); toast(a ? "اتحفظ تعديل الموعد" : "اتحفظ الموعد"); }; $("#apptform").scrollIntoView({ behavior: "smooth" }); }
function askConfirm(message, onYes) { document.querySelector(".confirm-overlay")?.remove(); const o = document.createElement("div"); o.className = "confirm-overlay"; o.innerHTML = `<article class="card confirm-card" role="alertdialog" aria-modal="true"><h2>${esc(message)}</h2><div class="actions"><button class="btn primary" data-confirm-yes>أيوه، احذف</button><button class="btn secondary" data-confirm-no>إلغاء</button></div></article>`; document.body.append(o); o.querySelector("[data-confirm-no]").onclick = () => o.remove(); o.querySelector("[data-confirm-yes]").onclick = () => { o.remove(); onYes(); }; }
function captureMedDraft() { const mf = $("#medform"); if (!mf) return; const d = new FormData(mf); medDraft = { ...(S.meds.find(x => x.id === editId) || {}), name: String(d.get("name") || ""), dose: String(d.get("dose") || ""), type: String(d.get("type") || "قرص"), repeat: String(d.get("repeat") || "كل يوم"), qty: d.get("qty"), alert: String(d.get("alert") || "تنبيه صوتي") }; doseTimes = (doseTimes || []).map((t, i) => ({ ...t, time: String(mf.querySelector(`input[name="time${i}"]`)?.value || t.time || "09:00").slice(0, 5) })); }
function bind() {
  document.querySelectorAll("[data-go]").forEach(b => b.onclick = () => go(b.dataset.go));
  document.querySelectorAll("[data-flow]").forEach(b => b.onclick = () => flowGo(b.dataset.flow));
  document.querySelectorAll("[data-edit]").forEach(b => b.onclick = () => { editId = +b.dataset.edit; doseTimes = null; medDraft = null; go("add"); });
  document.querySelectorAll("[data-filter]").forEach(b => b.onclick = () => { filter = b.dataset.filter; render(); });
  document.querySelectorAll("[data-editappt]").forEach(b => b.onclick = () => showApptForm(S.appts.find(a => a.id == b.dataset.editappt))); document.querySelectorAll("[data-delappt]").forEach(b => b.onclick = () => askConfirm("متأكد إنك عايز تحذف الموعد ده؟", () => { S.appts = S.appts.filter(a => a.id != b.dataset.delappt); save(); render(); toast("اتحذف الموعد"); }));
  document.querySelectorAll("[data-role]").forEach(b => b.onclick = async () => {
    S.role = b.dataset.role;
    S.started = true;
    save();
    if (googleCredential) {
      try {
        const response = await fetch("/api/auth/google", { method: "POST", credentials: "same-origin", headers: { "content-type": "application/json" }, body: JSON.stringify({ credential: googleCredential, role: S.role }) });
        if (response.ok) googleUser = { ...googleUser, role: S.role };
      } catch { /* the interface choice is still saved locally */ }
    }
    // المريض اللي لسه مفيش عنده أدوية يبدأ من «صوّر الروشتة» بدل رئيسية فاضية.
    if (S.role === "elder" && !hasMeds()) go(S.demo ? "home" : "start");
    else go(homeForRole());
  });
  document.querySelectorAll("[data-review-edit]").forEach(b => b.onclick = () => { reviewEdit = +b.dataset.reviewEdit; render(); });
  document.querySelectorAll("[data-review-cancel]").forEach(b => b.onclick = () => { reviewEdit = null; render(); });
  document.querySelectorAll("[data-act]").forEach(b => b.onclick = async () => {
    const a = b.dataset.act, m = next();
    if (a === "taken" || a === "alarmtaken") { const _nd = nextDose(m); const _now = new Date(); if (a === "taken" && _nd && !_nd.missed && slotMinutes(_nd.slot) > _now.getHours() * 60 + _now.getMinutes()) { toast("لسه ميعاد الجرعة دي مجاش"); return; }
      const d = nextDose(m);
      if (m.id && d?.slot) {
        m.takenTimes = m.takenTimes || {};
        m.takenTimes[takenKey(todayKey(), d.slot)] = Date.now();
        if ((Number(m.qty) || 0) > 0) m.qty = Math.max(0, (Number(m.qty) || 0) - 1);
        save();
        updateTodayAdherence();
        reminder = null; stopAlarmLoop();
        // نعلم السيرفر إن الجرعة دي اتأكدت (عشان مايبعت تنبيه تاني).
        ackPushDose(m.id, d.slot);
        toast("تمام، اتسجلت الجرعة");
        if (a === "alarmtaken") go(homeForRole()); else render();
      } else if (m.id) {
        toast(doseSlots(m).length ? "كل جرعات الدواء ده اتأكدت" : "مفيش ميعاد محفوظ للدواء ده — عدّل الميعاد");
      }
    }
    if (a === "voice") { const mf = $("#medform"); const d = mf ? new FormData(mf) : null; const name = d ? String(d.get("name") || "").trim() || m.name : m.name; const dose = d ? String(d.get("dose") || "").trim() || m.dose : m.dose; const slot = doseTimes?.[0] || nextDose(m)?.slot || { time: "09:00", period: "صباحًا" }; speak(`ميعاد دواء ${name}، ${dose}، الساعة ${fmtSlot(slot)}`); }
    if (a === "remind") toast("الإرسال للابن لسه مش مفعّل في النسخة دي");
    if (a === "copycode") { navigator.clipboard?.writeText(S.linkCode || "").then(() => toast("اتنسخ كود الربط")).catch(() => toast("انسخ الكود يدويًا")); } if (a === "genlink") { toast("جاري توليد الكود…"); fetch("/api/link", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "create", snapshot: linkSnapshot() }) }).then(r => r.json()).then(j => { if (!j.ok) throw new Error(j.error || "link_failed"); S.linkCode = j.code; S.linkOwner = j.ownerToken; save(); render(); toast("اتولّد كود الربط، ابعته لابنك"); }).catch(() => toast("معرفناش نولّد كود ربط آمن دلوقتي، جرّب تاني")); } if (a === "revokelink") { fetch("/api/link", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "revoke", code: S.linkCode, ownerToken: S.linkOwner }) }).catch(() => {}); S.linkCode = ""; S.linkOwner = ""; save(); render(); toast("اتلغى الربط"); } if (a === "unlinkson") { S.linkedSnapshot = null; S.linkCodeSon = ""; save(); render(); toast("اتفك الربط"); } if (a === "refreshlink") { fetch("/api/link", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "join", code: S.linkCodeSon }) }).then(r => r.json()).then(j => { if (!j.ok) throw 0; S.linkedSnapshot = j.snapshot; save(); render(); toast("اتحدث التحليل"); }).catch(() => toast("معرفناش نحدّث التحليل")); } if (a === "summary") { if (S.linkCode) { syncLink(); toast("التحليل بيتبعت تلقائيًا لابنك المرتبط"); } else toast("ولّد كود ربط من حسابك الأول عشان ابنك يشوف التحليل"); }
    if (a === "savereview") saveReview();
    if (a === "admin-logout") adminLogout();
    if (a === "demo") enterDemo();
    if (a === "checkocr") checkOcr();
    if (a === "exitdemo") exitDemo();
    if (a === "retryread") { if (photo) readPhoto(); else startCamera(); }
    if (a === "retake") { photo = null; readError = ""; render(); }
    if (a === "testnotify") await testNotify(m);
    if (a === "enable-alarm") await enableMedicationAlarm();
    if (a === "install-app") {
      if (deferredInstallPrompt) {
        deferredInstallPrompt.prompt();
        const choice = await deferredInstallPrompt.userChoice.catch(() => null);
        if (choice?.outcome === "accepted") {
          toast("تمام، بنثبّت التطبيق دلوقتي");
        }
        deferredInstallPrompt = null;
        render();
      }
    }
    if (a === "dismiss-install") {
      try { localStorage.setItem(INSTALL_DISMISSED_KEY, "1"); } catch {}
      render();
    }
    if (a === "reminder-taken") {
      const rm = S.meds.find(x => x.id === reminder?.medId);
      if (rm) {
        const slot = reminder?.slot || nextDose(rm)?.slot;
        if (slot && !isTaken(rm, slot, todayKey())) { rm.takenTimes = rm.takenTimes || {}; rm.takenTimes[takenKey(todayKey(), slot)] = Date.now(); if ((Number(rm.qty) || 0) > 0) rm.qty = Math.max(0, Number(rm.qty) - 1); save(); updateTodayAdherence(); }
      }
      const ackSlot = reminder?.slot; reminder = null; stopAlarmLoop(); if (rm && ackSlot) ackPushDose(rm.id, ackSlot);
      render();
      toast("تمام، اتسجلت الجرعة");
    }
    if (a === "delete-account") {
      if (!googleUser) { toast("سجّل الدخول بـ Google أولًا"); go("login"); }
      else go("deleteConfirm");
    }
    if (a === "delmed") { askConfirm("متأكد إنك عايز تحذف الدواء ده؟", () => { S.meds = S.meds.filter(m => m.id !== editId); editId = null; doseTimes = null; save(); go("meds"); toast("اتحذف الدواء"); }); }
  });

  const adminForm = $("#adminLoginForm");
  if (adminForm) adminForm.onsubmit = e => {
    e.preventDefault();
    const data = new FormData(adminForm);
    adminLogin(String(data.get("token") || ""));
  };

  const deleteForm = $("#deleteAccountForm");
  if (deleteForm) {
    const input = $("#deleteConfirmation");
    const submit = deleteForm.querySelector('button[type="submit"]');
    const syncDeleteButton = () => { submit.disabled = input.value.trim() !== "حذف" || deleteLoading; };
    input.oninput = syncDeleteButton;
    syncDeleteButton();
    deleteForm.onsubmit = e => {
      e.preventDefault();
      deleteAccount(input.value.trim());
    };
  }

  const mf = $("#medform"); if (mf) mf.oninput = () => { const d = new FormData(mf); const pn = $("#previewName"), pd = $("#previewDose"), pt = $("#previewTime"); if (pn) pn.textContent = String(d.get("name") || "").trim() || "اسم الدواء"; if (pd) pd.textContent = String(d.get("dose") || "").trim() || "الجرعة"; if (pt) pt.textContent = String(d.get("time0") || "").trim() || pt.textContent; };
  if (mf) mf.onsubmit = async e => {
    e.preventDefault();
    const d = new FormData(mf);
    const name = String(d.get("name") || "").trim();
    const dose = String(d.get("dose") || "").trim();
    if (!name) { toast("اكتب اسم الدواء"); return; }
    if (!dose) { toast("اكتب الجرعة"); return; }
    // بنقرأ المواعيد من الـ inputs نفسها (يعمل مع اختيار flatpickr والكتابة اليدوية).
    const times = [];
    for (let i = 0; i < 12; i++) {
      const inp = mf.querySelector(`input[name="time${i}"]`);
      if (!inp) break;
      const v = String(inp.value || "").trim();
      if (v) { let [hh, mm] = v.slice(0, 5).split(":").map(Number); let period = doseTimes[i]?.period || "صباحًا"; if (hh >= 12) { period = hh < 17 ? "ظهرًا" : "مساءً"; hh = hh % 12 || 12; } times.push({ id: `${Date.now()}-t${i}`, time: `${String(hh).padStart(2, "0")}:${String(mm || 0).padStart(2, "0")}`, period }); }
    }
    if (!times.length) { toast("اختار ميعاد واحد للدواء عشان يوصله التنبيه"); return; }
    const wasEditing = editId !== null;
    const m = { id: editId || Date.now(), name, dose, type: String(d.get("type") || "قرص"), times, repeat: d.get("repeat") || "كل يوم", alert: d.get("alert") || "تنبيه صوتي", qty: +d.get("qty") || 0, takenTimes: {} };
    if (wasEditing) {
      m.takenTimes = { ...(S.meds.find(x => x.id === editId)?.takenTimes || {}) };
      S.meds = S.meds.map(x => x.id === editId ? { ...x, ...m } : x);
    } else S.meds.push(m);
    editId = null;
    doseTimes = null;
    medDraft = null;
    if (S.role === "son" && S.linkCodeSon && S.linkedSnapshot) {
      const entry = snapshotMed(m);
      const idx = (S.linkedSnapshot.meds || []).findIndex(x => String(x.id) === String(entry.id) || (x.name === entry.name && x.dose === entry.dose));
      S.linkedSnapshot.meds = S.linkedSnapshot.meds || [];
      if (idx >= 0) S.linkedSnapshot.meds[idx] = entry; else S.linkedSnapshot.meds.push(entry);
    }
    save();
    await ensureNotifyPermission();
    updateTodayAdherence();
    go("meds");
    toast(wasEditing ? "اتحفظ التعديل" : "اتحفظ الدواء — التنبيهات هتوصلك في الميعاد");
  };
  document.querySelectorAll('[data-act="add-time"]').forEach(b => b.onclick = () => { captureMedDraft(); doseTimes.push({ ...emptyDose }); render(); });
  document.querySelectorAll('[data-act="del-time"]').forEach(b => b.onclick = () => { captureMedDraft(); doseTimes.splice(+b.dataset.idx, 1); render(); });
  document.querySelectorAll("[data-period-idx]").forEach(b => b.onclick = () => { captureMedDraft(); const i = +b.dataset.periodIdx; doseTimes[i] = { ...doseTimes[i], period: b.dataset.period }; render(); });
  initTimePickers();
  const rf = $("#reviewEditForm");
  if (rf) rf.onsubmit = e => {
    e.preventDefault();
    const d = new FormData(rf), i = +rf.dataset.index;
    const parsedReviewTime = parseTimeText(d.get("time"));
    if (!parsedReviewTime) { toast("ياريت حدد معاد صحيح للدواء"); return; }
    if (review?.[i]) review[i] = { ...review[i], name: d.get("name"), dose: d.get("dose"), time: d.get("time"), times: [{ id: `review-${i}-t1`, time: parsedReviewTime.hhmm, period: parsedReviewTime.period }], timeShort: shortTime({ time: d.get("time") }) };
    reviewEdit = null;
    render();
  };
  const sh = $("#shoot"); if (sh) sh.onclick = shoot;
  const shm = $("#shootMain"); if (shm) shm.onclick = shoot;
  const pk = $("#pick"); if (pk) pk.onclick = () => $("#file")?.click();
  const rd = $("#read"); if (rd) rd.onclick = readPhoto;
  const lf = $("#linkform"); if (lf) lf.onsubmit = e => { e.preventDefault(); const code = String(new FormData(lf).get("linkcode") || "").replace(/[^A-Za-z0-9]/g, "").replace(/^DW/i, "").toUpperCase(); if (!code) { toast("من فضلك ادخل كود الربط"); return; } toast("جاري الربط…"); fetch("/api/link", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "join", code }) }).then(r => r.json()).then(j => { if (!j.ok) throw 0; S.linkCodeSon = code; S.linkedSnapshot = j.snapshot; save(); render(); toast("اتربط الحساب وظهر التحليل"); }).catch(() => toast("الكود مش صحيح أو انتهت صلاحيته")); }; const aa = $("#addappt");
  if (aa) aa.onclick = () => showApptForm(); if (false) {
    $("#apptform").innerHTML = `<article class="card appt-form-card"><form id="af"><label>الموعد<input name="title" required placeholder="دكتور القلب"></label><div class="form-row"><label>إمتى<input name="when" required placeholder="بكرة 6:00 مساءً"></label><label>المكان<input name="place" placeholder="عيادة الدكتور"></label></div><div class="form-row"><label>اليوم<input name="day" placeholder="بكرة"></label><label>الميعاد<input name="time" placeholder="6:00 م"></label></div><button class="btn primary" type="submit">حفظ الموعد</button></form></article>`;
    $("#af").onsubmit = e => {
      e.preventDefault();
      const d = new FormData(e.target);
      S.appts.push({ id: Date.now(), title: d.get("title"), when: d.get("when"), day: d.get("day") || "موعد", time: d.get("time") || d.get("when"), place: d.get("place") || "المكان", status: "محجوز" });
      save(); render(); toast("اتحفظ الموعد");
    };
  };
}

$("#file").onchange = e => {
  const f = e.target.files[0];
  e.target.value = "";
  if (!f) return;
  const img = new Image();
  img.onload = () => {
    const maxSide = 1600;
    const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
    const c = document.createElement("canvas");
    c.width = Math.round(img.width * scale);
    c.height = Math.round(img.height * scale);
    c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
    photo = c.toDataURL("image/jpeg", .82);
    URL.revokeObjectURL(img.src);
    stopCam();
    // الصورة المختارة بتتقرا على طول، من غير خطوة زيادة.
    if (view === "camera") readPhoto();
    else { go("camera"); readPhoto(); }
  };
  img.onerror = () => toast("الصورة دي مش مقروءة، جرّب صورة تانية");
  img.src = URL.createObjectURL(f);
};

const defaultView = () => S.started ? homeForRole() : "welcome";

addEventListener("hashchange", () => {
  const h = location.hash.slice(1);
  if (!h) { go(defaultView()); return; }
  if (!views[h]) { go(defaultView()); return; }
  if (h !== view) go(h);
});
const h0 = location.hash.slice(1);
if (views[h0]) view = h0;
else { view = defaultView(); if (h0) location.hash = view; }
syncRoleToView();
render();
if (view === "admin") checkAdminSession();
else restoreGoogleSession();
startReminderLoop();
if ("serviceWorker" in navigator && location.protocol.startsWith("http")) {
  navigator.serviceWorker.register("sw.js").then(async () => {
    // لو الإذن ممنوح مسبقًا، بنتأكد من إن في اشتراك Push فعلاً (حتى لو اتعمل في زيارة سابقة).
    if (("Notification" in window) && Notification.permission === "granted") {
      const fcmOk = await subscribeFcm();
      if (!fcmOk) await subscribePush();
    }
  }).catch(() => {});
}

async function restoreGoogleSession() {
  if (googleSessionChecked) return;
  googleSessionChecked = true;
  try {
    const response = await fetch("/api/auth/session", { credentials: "same-origin" });
    if (!response.ok) return;
    const data = await response.json();
    if (!data.user?.id) return;
    googleUser = data.user;
    if (view === "login") go(S.role === "elder" && !hasMeds() ? "start" : homeForRole());
    else render();
  } catch { /* no saved session; continue to the Google sign-in button */ }
}

async function initGoogle() {
  const box = document.querySelector("#googleBtn");
  if (!box) return;
  const fallback = document.querySelector("#googleFallback");
  if (fallback) fallback.onclick = () => toast("دخول Google هيشتغل بعد إضافة GOOGLE_CLIENT_ID في الخادم");
  await restoreGoogleSession();
  if (!document.querySelector("#googleBtn")) return;
  if (!location.protocol.startsWith("http")) return;
  try {
    if (!googleCfg) {
      googleCfg = await (await fetch("/api/auth/config", { credentials: "same-origin" }).catch(() => ({ json: async () => ({}) }))).json().catch(() => ({}));
      googleCfg.googleClientId = googleCfg.googleClientId || "1092523800802-2ccbs5cq9qandqcmr0t4tnn4tfcmtthn.apps.googleusercontent.com";
    }
    if (!window.google?.accounts?.id) {
      await new Promise((res, rej) => { const sc = document.createElement("script"); sc.src = "https://accounts.google.com/gsi/client"; sc.onload = res; sc.onerror = rej; document.head.append(sc); });
    }
    if (!googleInit) {
      google.accounts.id.initialize({ client_id: googleCfg.googleClientId, callback: async r => {
        googleCredential = r.credential;
        try {
          const res = await fetch("/api/auth/google", { method: "POST", credentials: "same-origin", headers: { "content-type": "application/json" }, body: JSON.stringify({ credential: r.credential, role: S.role || "elder" }) });
          const j = await res.json();
          if (!res.ok) throw Error(j.error);
          googleUser = j.user;
          googleSessionChecked = true;
          toast("تمام، دخلت بحساب Google");
          go(S.role === "elder" && !hasMeds() ? "start" : homeForRole());
        } catch { toast("تعذر تسجيل الدخول بـGoogle، جرّب تاني"); }
      } });
      googleInit = true;
    }
    box.innerHTML = "";
    google.accounts.id.renderButton(box, { type: "standard", theme: "outline", size: "medium", text: "signin_with", shape: "pill", width: 260, locale: "ar" });
  } catch {}
}
