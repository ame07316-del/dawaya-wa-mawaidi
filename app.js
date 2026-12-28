"use strict";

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
  arrow: '<path d="M19 12H5M11 18l-6-6 6-6"/>'
};
const ic = (name, cls = "") => `<svg class="ic ${cls}" viewBox="0 0 24 24" aria-hidden="true">${I[name] || I.user}</svg>`;
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const clone = value => JSON.parse(JSON.stringify(value));

const seed = {
  meds: [
    { id: 1, name: "أماريل 2 مجم", dose: "قرص واحد قبل الأكل", time: "9:00 صباحًا", timeShort: "9:00 ص", qty: 12, taken: true, repeat: "كل يوم" },
    { id: 2, name: "فيتامين د 1000 وحدة", dose: "كبسولة واحدة", time: "2:00 ظهرًا", timeShort: "2:00 م", qty: 6, taken: true, repeat: "كل يوم" },
    { id: 3, name: "كونكور 5 مجم", dose: "قرص واحد بعد الأكل", time: "8:00 مساءً", timeShort: "8:00 م", qty: 18, taken: false, repeat: "كل يوم" }
  ],
  appts: [
    { id: 1, title: "دكتور القلب", when: "بكرة 6:00 مساءً", day: "بكرة", time: "6:00 م", place: "عيادة الدق", status: "القادم" },
    { id: 2, title: "تحليل سكر صايم", when: "السبت 9:00 صباحًا", day: "السبت", time: "9:00 ص", place: "معمل المختبر", status: "محجوز" },
    { id: 3, title: "مراجعة الضغط", when: "الأحد 11:30 صباحًا", day: "الأحد", time: "11:30 ص", place: "الوحدة الصحية", status: "محجوز" }
  ],
  weekly: [100, 93, 100, 71, 100, 86, 100],
  role: "elder"
};

let S;
try {
  const saved = JSON.parse(localStorage.getItem("dawaya"));
  S = saved ? { ...clone(seed), ...saved } : clone(seed);
} catch { S = clone(seed); }
S.meds = Array.isArray(S.meds) ? S.meds : clone(seed.meds);
S.appts = Array.isArray(S.appts) ? S.appts : clone(seed.appts);
S.weekly = Array.isArray(S.weekly) && S.weekly.length === 7 ? S.weekly : clone(seed.weekly);
if (!["elder", "son"].includes(S.role)) S.role = "elder";

const save = () => localStorage.setItem("dawaya", JSON.stringify(S));
let view = "roles";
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

const emptyMed = { id: 0, name: "مفيش أدوية محفوظة", dose: "ضيف دواء للبدء", time: "—", timeShort: "—", qty: 0, taken: false };
const next = () => S.meds.find(m => !m.taken) || S.meds[0] || emptyMed;
const shortTime = m => m.timeShort || String(m.time || "—").replace("صباحًا", "ص").replace("مساءً", "م").replace("ظهرًا", "م").replace(/\s+/g, " ").trim();
const unit = m => /كبسول/i.test(m.dose || "") ? "كبسولات" : "قرص";

function weekly() {
  const values = S.weekly.length === 7 ? S.weekly.map(Number) : clone(seed.weekly);
  const avg = Math.round(values.reduce((a, b) => a + b, 0) / values.length);
  return { values, avg, taken: 20, missed: 1 };
}
function filterAppts() {
  const list = S.appts || [];
  if (filter === "الشهر") return list;
  if (filter === "اليوم") return list.filter(a => a.scope === "اليوم" || /اليوم|الآن/.test(a.when || ""));
  return list;
}
function toast(text) {
  document.querySelector(".toast")?.remove();
  const d = document.createElement("div");
  d.className = "toast";
  d.textContent = text;
  document.body.append(d);
  setTimeout(() => d.remove(), 3200);
}
function speak(text) {
  try {
    const u = new SpeechSynthesisUtterance(text);
    u.lang = "ar-EG";
    u.rate = .9;
    speechSynthesis.cancel();
    speechSynthesis.speak(u);
  } catch { toast("التنبيه الصوتي مش متاح في المتصفح ده"); }
}
function badge(text, tone = "blue") { return `<span class="badge ${tone}">${text}</span>`; }
function hero(title, description, actions = "", extra = "") {
  return `<div class="split-copy"><h1 class="hero-title">${title}</h1><p class="hero-desc">${description}</p>${actions ? `<div class="actions">${actions}</div>` : ""}${extra}</div>`;
}
function split(copy, visual, cls = "") { return `<section class="view ${cls}"><div class="split">${copy}<div class="split-visual">${visual}</div></div></section>`; }

function nextCard(m, intro = false) {
  return `<article class="card next-card">
    <div class="next-card-top">${badge(`${ic("clock")} الجرعة القادمة`, "peach")}<strong class="time-strong">${esc(shortTime(m))}</strong></div>
    <h2 class="med-title">${esc(m.name)}</h2>
    <p class="med-dose">${esc(m.dose)}</p>
    <button class="btn primary take-btn" data-act="taken" ${m.taken ? "disabled" : ""}>${m.taken ? "✓ أخدته" : intro ? "✓ أخذت الجرعة" : "✓ أخدته"}</button>
    <p class="last-confirm">آخر جرعة اتأكدت إمبارح 9:12 م</p>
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

function vElder() {
  const m = next();
  const a = S.appts[0];
  const copy = hero(
    "جرعة واحدة واضحة،<br>من غير لخبطة.",
    "كل اللي تحتاجه قدامك بخط كبير، وزر واحد واضح لتأأكيد الجرعة.",
    `<button class="btn secondary" data-act="voice">${ic("vol")} اسمع اسم الدواء</button>`,
    a ? `<p class="upcoming">موعدك القادم: ${esc(a.title)} — ${esc(a.when)}</p>` : ""
  );
  return split(copy, nextCard(m), "elder-view");
}
function vHome() { return S.role === "son" ? vSon() : vElder(); }

function vRoles() {
  const roles = [
    { id: "elder", icon: "half", title: "الحاج الكبير", desc: "هتشوف جرعتك الجاية، تسمع اسمها، وتأكد إنها اتاخدت.", label: "ادخل كواجهة الحاج" },
    { id: "son", icon: "heart", title: "الابن المتابع", desc: "هتشوف التزام والدك، وتبعثله تذكير.", label: "ادخل كواجهة الابن" }
  ];
  return `<section class="view roles-view">
    <div class="roles-heading"><span class="eyebrow">خطوة واحدة بس</span><h1>ابدأ الآن</h1><p>اختار الواجهة اللي هتبقى داخله، وهنودّيك لها مباشرة.</p></div>
    <div class="roles">${roles.map(x => `<article class="card role-card ${x.id}">
      <div class="role-icon ${x.id === "son" ? "blue" : "peach"}">${ic(x.icon)}</div>
      <h2>${x.title}</h2><p>${x.desc}</p>
      <button class="btn ${S.role === x.id ? "primary" : "secondary"}" data-role="${x.id}">${x.label}</button>
    </article>`).join("")}</div>
    <p class="roles-help">بعد اختيارك، هتفتح الواجهة مباشرة. وتقدر تبدّلها من «تبديل الواجهة».</p>
    <div class="google-row"><div id="googleBtn" class="google-btn"><button class="btn secondary google-small" id="googleFallback" type="button"><span class="gmark">G</span> الدخول بحساب Google</button></div></div>
    ${googleUser ? `<p class="google-note">أهلًا ${esc(googleUser.name || "بيك")}، حساب Google جاهز.</p>` : ""}
  </section>`;
}

function medCard(m) {
  return `<article class="card med-card">
    <div class="med-avatar ${m.taken ? "blue" : "peach"}">${ic(m.taken ? "check" : "half")}</div>
    <div class="med-info"><h3>${esc(m.name)}</h3><p>${esc(m.dose)}</p></div>
    <div class="med-meta"><strong>${esc(shortTime(m))}</strong><span>باقي ${Number(m.qty) || 0} ${unit(m)}</span>${badge(m.taken ? "تم" : "القادم", m.taken ? "blue" : "peach")}</div>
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
  return split(copy, `<div class="med-list">${S.meds.map(medCard).join("") || `<div class="card empty-state">لسه مفيش أدوية. ضيف أول دواء.</div>`}</div>`, "meds-view");
}

function medForm(m = {}) {
  const selected = (value, current) => value === (current || "كل يوم") ? "selected" : "";
  return `<form id="medform" class="med-form">
    <label>اسم الدواء<input name="name" required value="${esc(m.name || "")}" placeholder="كونكور 5 مجم"></label>
    <label>الجرعة<input name="dose" required value="${esc(m.dose || "")}" placeholder="قرص واحد بعد الأكل"></label>
    <label>الميعاد<input name="time" required value="${esc(m.time || "")}" placeholder="8:00 مساءً"></label>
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
  const m = S.meds.find(x => x.id === editId) || S.meds.find(x => !x.taken) || seed.meds[2];
  const copy = hero(
    editId ? "عدّل الدواء<br> خطوة خطوة." : "ضيف دواعك<br> خطوة خطوة.",
    "اكتب التفاصيل، وشوف معاينة التنبيه قبل ما تحفظ.",
    "",
    medForm(m)
  );
  const preview = `<article class="card preview-card"><span class="badge blue">معاينة التنبيه</span><strong class="preview-time">${esc(shortTime(m))}</strong><h2 class="med-title">${esc(m.name || "اسم الدواء")}</h2><p class="med-dose">${esc(m.dose || "الجرعة")}</p><button class="btn secondary" data-act="voice">${ic("vol")} اسمع التنبيه</button><p class="preview-status"><span class="status-dot"></span> التنبيه الصوتي شغال</p></article>`;
  return split(copy, preview, "add-view");
}

function apptCard(a) {
  return `<article class="card appt-card">
    <div class="date-tile ${a.status === "القادم" ? "dark" : ""}"><strong>${esc(a.day || "موعد")}</strong></div>
    <div class="appt-info"><h3>${esc(a.title)}</h3><p>${esc(a.place)}</p>${badge(a.status || "محجوز", a.status === "القادم" ? "blue" : "peach")}</div>
    <div class="appt-meta"><strong>${esc(a.time || shortTime(a))}</strong><span>${esc(a.when || "")}</span></div>
    <button class="edit-icon" data-delappt="${esc(a.id)}" aria-label="حذف ${esc(a.title)}" title="حذف">${ic("trash")}</button>
  </article>`;
}
function vAppts() {
  const list = filterAppts();
  const copy = hero(
    "يومك مرتب،<br> وجرعاتك باينة.",
    "مواعيد الدكتور والتحاليل جنب جرعاتك، عشان ما يفوتكش حاجة.",
    `<button class="btn primary" id="addappt">${ic("plus")} ضيف موعد</button>`,
    `<div class="hero-badges">${badge("موعدان هذا الأسبوع", "peach")}</div><div class="tabs mini">${["اليوم", "الأسبوع", "الشهر"].map(f => `<button data-filter="${f}" class="${filter === f ? "on" : ""}">${f}</button>`).join("")}</div>`
  );
  return split(copy, `<div class="med-list">${list.map(apptCard).join("") || `<div class="card empty-state">لا توجد مواعيد في «${esc(filter)}».</div>`}</div><div id="apptform"></div>`, "appts-view");
}

function vCamera() {
  return `<section class="view camera-view">
    <div class="center-heading"><h1 class="hero-title">صوّر الروشتة،<br> واحنا نقرأها.</h1><p class="hero-desc">قرّب الكاميرا وخلّي الكلام واضح.</p></div>
    <article class="card camera-card">
      <div class="camera-frame" id="frame">
        ${photo ? `<img alt="صورة الروشتة" src="${esc(photo)}">` : `<div class="camera-placeholder"><span class="camera-label">روشتة</span><span class="placeholder-line peach-line"></span><span class="placeholder-line blue-line"></span><span class="placeholder-line short-line"></span></div>`}
      </div>
      <button class="capture-btn" id="shoot" aria-label="التقط الصورة"><span></span></button>
    </article>
    <div class="camera-actions">${badge("راجع قبل الحفظ دايمًا", "peach")}<div class="actions"><button class="btn primary" id="shootMain">${ic("cam")} التقط الصورة</button><button class="btn secondary" id="pick">${ic("plus")} اختر صورة من الهاتف</button>${photo ? '<button class="btn primary" id="read">اقرأ الروشتة</button>' : ""}</div></div>
  </section>`;
}
function vReading() {
  const copy = hero("بنقرا الروشتة<br> دلوتي.", "الكلمة غير الواضحة هنعلّمها للمراجعة، ومفيش حاجة هتتحفظ من غير تأأكيدك.", `<button class="btn secondary" data-go="camera">إلغاء</button>`);
  const visual = `<article class="card reading-card"><h2>بنقرا الروشتة دلوتي</h2><div class="progress-track"><span style="width:72%"></span></div><strong class="progress-number">72%</strong><div class="reading-steps"><div><span class="step-icon done">${ic("check")}</span><span>اتصورت الروشتة</span><small>تم</small></div><div><span class="step-icon">2</span><span>بنقرا أسماء الأدوية</span><small>دلوتي</small></div><div><span class="step-icon blue">3</span><span>مراجعتك قبل الحفظ</span><small>بعدها</small></div></div></article>`;
  return split(copy, visual, "reading-view");
}

function reviewCard(m, i) {
  const flagged = [m.name, m.dose, m.time].some(x => String(x || "").includes("?"));
  if (reviewEdit === i) return `<article class="card review-card editing"><form id="reviewEditForm" data-index="${i}" class="review-edit-form"><label>اسم الدواء<input name="name" value="${esc(m.name)}" required></label><label>الجرعة<input name="dose" value="${esc(m.dose)}" required></label><label>الميعاد<input name="time" value="${esc(m.time)}" required></label><div class="form-actions"><button class="btn primary small" type="submit">حفظ التعديل</button><button class="btn secondary small" type="button" data-review-cancel>إلغاء</button></div></form></article>`;
  return `<article class="card review-card"><div class="med-avatar ${flagged ? "peach" : "blue"}">${ic(flagged ? "alert" : "check")}</div><div class="med-info"><h3>${esc(m.name)}</h3><p>${esc(m.dose)} — ${esc(m.time)}</p>${flagged ? badge("كلمة محتاج مراجعة", "peach") : ""}</div><button class="btn secondary small" data-review-edit="${i}">تعديل</button></article>`;
}
function vReview() {
  if (!review) review = clone(S.meds);
  const list = review;
  const count = list.length;
  const copy = hero("راجع قبل الحفظ.", "اتأكد من كل دواء قبل ما نحفظ. راجع مع الصيدلي لو في كلمة مش واضحة.", `<button class="btn primary" data-act="savereview">حفظ الأدوية والمواعيد</button><button class="btn secondary" data-go="camera">إعادة التصوير</button>`, `<div class="hero-badges">${badge(`${count} أدوية للمراجعة`, "peach")}</div>`);
  return split(copy, `<div class="med-list review-list">${list.map(reviewCard).join("")}</div>`, "review-view");
}

function vSon() {
  const m = next();
  const w = weekly();
  const copy = hero("متابعة والدك،<br> وبالك مطمن.", "جرعتين تمت وواحدة قادمة. تقدر تبعث تذكير، وتعديل الأدوية بموافقة من والدك.", `<button class="btn primary" data-act="remind">${ic("bell")} إرسال تذكير</button><button class="text-link" data-go="analytics">شوف التحليلات</button>`);
  const visual = `<article class="card son-card"><div class="progress-ring" style="--progress:${w.avg * 3.6}deg"><div class="ring-inner"><strong>${w.avg}%</strong><span>الالتزام اليوم</span></div></div><div class="son-med"><span class="badge peach">الجرعة القادمة</span><h2 class="med-title">${esc(m.name)}</h2><p class="med-dose">${esc(shortTime(m))} — ${esc(m.dose)}</p><button class="btn secondary" data-go="meds">شوف جرعات اليوم</button></div></article>`;
  return split(copy, visual, "son-view");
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
function vAnalytics() {
  const w = weekly();
  const copy = hero("الالتزام الأسبوع<br> باين على طول.", "نسبة الالتزام 93%. جرعة واحدة فايت يوم الثلاثاء، وباقي الأسبوع منتظم.", `<button class="btn primary" data-act="summary">${ic("bell")} ابعت ملخص للابن</button><button class="btn secondary" data-go="${S.role === "son" ? "son" : "home"}">رجوع ${S.role === "son" ? "لوحة الابن" : "الرئيسية"}</button>`, `<div class="hero-badges">${badge("20 جرعة تمت", "blue")}${badge("جرعة واحدة فايت", "peach")}</div>`);
  return split(copy, `<article class="card chart-card"><h2>الالتزام من السبت للجمعة</h2>${chart()}</article>`, "analytics-view");
}

function vAlarm() {
  const m = next();
  return `<section class="view alarm-view"><div class="alarm-symbol">${ic("half")}</div><h1>ميعاد الدواء</h1><article class="card alarm-card"><h2 class="med-title">${esc(m.name)}</h2><p class="med-dose">${esc(m.dose)}</p><strong class="alarm-time">${esc(m.time)}</strong></article><div class="actions"><button class="btn secondary" data-act="voice">${ic("vol")} اسمع اسم الدواء</button><button class="btn primary" data-act="alarmtaken">أخذت الدواء الآن ✓</button></div></section>`;
}

const views = { intro: vIntro, home: vHome, elder: vElder, roles: vRoles, meds: vMeds, add: vAdd, appts: vAppts, camera: vCamera, reading: vReading, review: vReview, son: vSon, analytics: vAnalytics, alarm: vAlarm };
const titles = { roles: "ابدأ الآن", home: "الرئيسية", elder: "الرئيسية", son: "لوحة الابن", meds: "أدويتي", add: "إضافة دواء", appts: "مواعيدي", camera: "تصوير الروشتة", reading: "قراءة الروشتة", review: "مراجعة الأدوية", analytics: "التحليلات", alarm: "تنبيه الجرعة" };
const pageHints = {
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
  analytics: "شوف التزام الأسبوع أو ابعت ملخص للابن."
};

function homeForRole() { return S.role === "son" ? "son" : "home"; }
function syncRoleToView() {
  const role = view === "son" || view === "analytics" ? "son" : view === "elder" ? "elder" : null;
  if (role && role !== S.role) { S.role = role; save(); }
}
const navItems = [["home", "home", "الرئيسية"], ["meds", "pill", "أدويتي"], ["appts", "cal", "مواعيدي"], ["roles", "user", "حسابي"]];

function contextBar() {
  if (view === "intro" || view === "alarm" || view === "roles") return "";
  const isSon = S.role === "son";
  const roleLabel = isSon ? "واجهة الابن المتابع" : "واجهة الحاج الكبير";
  const roleIcon = isSon ? "heart" : "half";
  return `<div class="context-bar" aria-label="موقعك الحالي"><div class="context-place"><span class="context-role">${ic(roleIcon)} ${roleLabel}</span><span class="context-divider" aria-hidden="true">/</span><strong>${titles[view] || "دوايا ومواعيدي"}</strong></div><p class="context-hint">${pageHints[view] || "اختار من التنقل السفلي اللي تحبه."}</p><button class="context-switch" data-go="roles">تبديل الواجهة</button></div>`;
}
function renderHeader() {
  const brand = `<a class="brand" href="#roles">دوايا ومواعيدي</a>`;
  if (view === "intro") {
    topbar.innerHTML = `${brand}<nav class="topbar-links" aria-label="روابط التعارف"><button data-go="intro">الفكرة</button><button data-role="elder">للمريض</button><button data-role="son">للأسرة</button></nav><button class="start-btn" data-go="roles">ابدأ الآن</button>`;
  } else if (view === "alarm") {
    topbar.innerHTML = `${brand}<span class="alarm-label">${ic("bell")} تنبيه جرعة</span>`;
  } else {
    const action = view === "roles" ? "" : `<button class="start-btn" data-go="roles">تبديل الواجهة</button>`;
    topbar.innerHTML = `${brand}<div class="topbar-center">${titles[view] || "دوايا ومواعيدي"}</div>${action}`;
  }
}
function renderNav() {
  const hidden = view === "intro" || view === "alarm" || view === "roles";
  document.body.classList.toggle("no-nav", hidden);
  nav.style.display = hidden ? "none" : "flex";
  if (hidden) { nav.innerHTML = ""; return; }
  const hr = homeForRole();
  const active = view === "roles" ? "roles" : ["meds", "add", "camera", "reading", "review"].includes(view) ? "meds" : ["home", "elder", "son", "analytics"].includes(view) ? "home" : view;
  nav.innerHTML = navItems.map(([key, icon, label]) => {
    const target = key === "home" ? hr : key;
    const isActive = active === key;
    return `<button data-go="${target}" class="${isActive ? "on" : ""}" ${isActive ? 'aria-current="page"' : ""}>${ic(icon)}<span>${label}</span></button>`;
  }).join("");
}
function render() {
  stopCam();
  renderHeader();
  app.innerHTML = contextBar() + views[view]();
  renderNav();
  bind();
  if (view === "roles") initGoogle();
  window.scrollTo({ top: 0, behavior: "smooth" });
}
function go(v) {
  if (!views[v]) v = "home";
  const keepEdit = v === "add" && editId !== null;
  view = v;
  syncRoleToView();
  if (!keepEdit) editId = null;
  if (location.hash.slice(1) !== v) location.hash = v;
  render();
}
function stopCam() { stream?.getTracks().forEach(t => t.stop()); stream = null; }

async function shoot() {
  const frame = $("#frame");
  if (!frame) return;
  if (stream) {
    const video = frame.querySelector("video");
    if (!video || !video.videoWidth) { toast("استنى ثانية والكاميرا بتجهز"); return; }
    const c = document.createElement("canvas");
    const scale = Math.min(1, 1280 / video.videoWidth);
    c.width = video.videoWidth * scale;
    c.height = video.videoHeight * scale;
    c.getContext("2d").drawImage(video, 0, 0, c.width, c.height);
    photo = c.toDataURL("image/jpeg", .82);
    stopCam();
    render();
    return;
  }
  try {
    stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } });
    frame.innerHTML = '<video autoplay playsinline></video>';
    const vd = frame.querySelector("video");
    vd.srcObject = stream;
    toast("وجّه الكاميرا على الروشتة، وبعدين اضغط التقاط تاني");
  } catch { $("#file")?.click(); }
}
async function readPhoto() {
  if (!photo) { toast("اختار صورة للروشتة الأول"); return; }
  go("reading");
  let list = null, err = null;
  try {
    const r = await fetch("/api/prescription", { method: "POST", credentials: "same-origin", headers: { "content-type": "application/json" }, body: JSON.stringify({ image: photo }) });
    if (r.ok) {
      const j = await r.json();
      if (Array.isArray(j.medications) && j.medications.length) list = j.medications;
      else err = "لم يتم استخراج أدوية واضحة";
    } else err = "تعذر الاتصال بخدمة قراءة الروشتة";
  } catch { err = "تعذر الاتصال بخدمة قراءة الروشتة"; }
  review = (list || clone(S.meds)).map((m, i) => ({ ...m, id: m.id || `review-${i}`, qty: m.qty ?? 30, taken: false }));
  reviewEdit = null;
  setTimeout(() => { go("review"); if (err) toast(err + " — عرضنا قائمتك الحالية للمراجعة"); }, 900);
}
function saveReview() {
  if (!review?.length) { toast("مفيش أدوية للمراجعة"); return; }
  S.meds = review.map((m, i) => ({ ...m, id: m.id || Date.now() + i, name: String(m.name || "").trim() || "دواء", dose: String(m.dose || "").trim() || "الجرعة", time: String(m.time || "").trim() || "—", timeShort: m.timeShort || shortTime(m), qty: Number(m.qty) || 0, taken: false }));
  review = null;
  reviewEdit = null;
  save();
  go("meds");
  toast("اتحفظت الأدوية والمواعيد");
}

function bind() {
  document.querySelectorAll("[data-go]").forEach(b => b.onclick = () => go(b.dataset.go));
  document.querySelectorAll("[data-edit]").forEach(b => b.onclick = () => { editId = +b.dataset.edit; go("add"); });
  document.querySelectorAll("[data-filter]").forEach(b => b.onclick = () => { filter = b.dataset.filter; render(); });
  document.querySelectorAll("[data-delappt]").forEach(b => b.onclick = () => { S.appts = S.appts.filter(a => a.id != b.dataset.delappt); save(); render(); toast("اتحذف الموعد"); });
  document.querySelectorAll("[data-role]").forEach(b => b.onclick = async () => {
    S.role = b.dataset.role;
    save();
    if (googleCredential) {
      try { await fetch("/api/auth/google", { method: "POST", credentials: "same-origin", headers: { "content-type": "application/json" }, body: JSON.stringify({ credential: googleCredential, role: S.role }) }); } catch {}
    }
    go(S.role === "son" ? "son" : "elder");
  });
  document.querySelectorAll("[data-review-edit]").forEach(b => b.onclick = () => { reviewEdit = +b.dataset.reviewEdit; render(); });
  document.querySelectorAll("[data-review-cancel]").forEach(b => b.onclick = () => { reviewEdit = null; render(); });
  document.querySelectorAll("[data-act]").forEach(b => b.onclick = () => {
    const a = b.dataset.act, m = next();
    if (a === "taken" || a === "alarmtaken") {
      if (m.id) { m.taken = true; m.qty = Math.max(0, (Number(m.qty) || 0) - 1); save(); }
      toast("تمام، اتسجلت الجرعة");
      go(a === "alarmtaken" ? homeForRole() : view);
    }
    if (a === "voice") speak(`ميعاد دواء ${m.name}، ${m.dose}، الساعة ${m.time}`);
    if (a === "remind") toast("اتبعت تذكير لوالدك");
    if (a === "summary") toast("اتبعت ملخص الأسبوع للابن");
    if (a === "savereview") saveReview();
    if (a === "delmed") { S.meds = S.meds.filter(m => m.id !== editId); editId = null; save(); go("meds"); toast("اتحذف الدواء"); }
  });

  const mf = $("#medform");
  if (mf) mf.onsubmit = e => {
    e.preventDefault();
    const wasEditing = editId !== null;
    const d = new FormData(mf);
    const m = { id: editId || Date.now(), name: d.get("name"), dose: d.get("dose"), time: d.get("time"), timeShort: shortTime({ time: d.get("time") }), repeat: d.get("repeat") || "كل يوم", alert: d.get("alert") || "تنبيه صوتي", qty: +d.get("qty") || 0, taken: false };
    if (editId) S.meds = S.meds.map(x => x.id === editId ? { ...x, ...m, taken: x.taken } : x);
    else S.meds.push(m);
    editId = null;
    save();
    go("meds");
    toast(wasEditing ? "اتحفظ التعديل" : "اتحفظ الدواء");
  };
  const rf = $("#reviewEditForm");
  if (rf) rf.onsubmit = e => {
    e.preventDefault();
    const d = new FormData(rf), i = +rf.dataset.index;
    if (review?.[i]) review[i] = { ...review[i], name: d.get("name"), dose: d.get("dose"), time: d.get("time"), timeShort: shortTime({ time: d.get("time") }) };
    reviewEdit = null;
    render();
  };
  const sh = $("#shoot"); if (sh) sh.onclick = shoot;
  const shm = $("#shootMain"); if (shm) shm.onclick = shoot;
  const pk = $("#pick"); if (pk) pk.onclick = () => $("#file")?.click();
  const rd = $("#read"); if (rd) rd.onclick = readPhoto;
  const aa = $("#addappt");
  if (aa) aa.onclick = () => {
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
  if (!f) return;
  const img = new Image();
  img.onload = () => {
    const c = document.createElement("canvas"), scale = Math.min(1, 1280 / img.width);
    c.width = img.width * scale; c.height = img.height * scale;
    c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
    photo = c.toDataURL("image/jpeg", .82);
    URL.revokeObjectURL(img.src);
    render();
  };
  img.src = URL.createObjectURL(f);
};

addEventListener("hashchange", () => {
  const h = location.hash.slice(1);
  if (!h) { go("roles"); return; }
  if (!views[h]) { go("home"); return; }
  if (h !== view) go(h);
});
const h0 = location.hash.slice(1);
if (views[h0]) view = h0;
else if (h0) { view = "home"; location.hash = "home"; }
syncRoleToView();
render();
if ("serviceWorker" in navigator && location.protocol.startsWith("http")) navigator.serviceWorker.register("sw.js").catch(() => {});

async function initGoogle() {
  const box = document.querySelector("#googleBtn");
  if (!box) return;
  const fallback = document.querySelector("#googleFallback");
  if (fallback) fallback.onclick = () => toast("دخول Google هيشتغل بعد إضافة GOOGLE_CLIENT_ID في الخادم");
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
          toast("تمام، دخلت بحساب Google");
          go("roles");
        } catch { toast("تعذر تسجيل الدخول بـGoogle، جرّب تاني"); }
      } });
      googleInit = true;
    }
    box.innerHTML = "";
    google.accounts.id.renderButton(box, { type: "standard", theme: "outline", size: "medium", text: "signin_with", shape: "pill", width: 260, locale: "ar" });
  } catch {}
}
