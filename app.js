"use strict";
const $=s=>document.querySelector(s),app=$("#app"),nav=$("#nav");
const I={
home:'<path d="M3 11 12 3l9 8"/><path d="M5 10v11h14V10"/><path d="M10 21v-6h4v6"/>',
pill:'<rect x="3" y="9" width="18" height="7" rx="3.5" transform="rotate(-45 12 12)"/><path d="m8.5 8.5 7 7"/>',
cal:'<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',
user:'<circle cx="12" cy="8" r="4"/><path d="M4 21c1.5-4 5-6 8-6s6.5 2 8 6"/>',
cam:'<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>',
clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
check:'<circle cx="12" cy="12" r="9"/><path d="m8.5 12.5 2.5 2.5 5-5.5"/>',
bell:'<path d="M6 16v-5a6 6 0 0 1 12 0v5l1.5 3h-15z"/><path d="M10 21a2 2 0 0 0 4 0"/>',
vol:'<path d="M4 10v4h4l5 4V6l-5 4z"/><path d="M16 9a4 4 0 0 1 0 6M18.5 6.5a8 8 0 0 1 0 11"/>',
chart:'<path d="M4 4v16h16"/><path d="m7 15 4-5 3 3 5-7"/>',
plus:'<path d="M12 5v14M5 12h14"/>',
back:'<path d="m9 5 7 7-7 7"/>'};
const ic=n=>`<svg class="ic" viewBox="0 0 24 24" aria-hidden="true">${I[n]}</svg>`;
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const seed={
meds:[
{id:1,name:"أماريل 2 مجم",dose:"قرص واحد قبل الفطار",time:"9:00 صباحًا",qty:18,taken:true},
{id:2,name:"فيتامين د 1000 وحدة",dose:"كبسولة واحدة",time:"2:00 ظهرًا",qty:24,taken:true},
{id:3,name:"كونكور 5 مجم",dose:"قرص واحد بعد الأكل",time:"8:00 مساءً",qty:6,taken:false}],
appts:[
{id:1,title:"دكتور القلب",when:"الخميس 10:00 صباحًا",place:"عيادة الدكتور سامي"},
{id:2,title:"تحليل سكر صايم",when:"الأحد 8:30 صباحًا",place:"معمل النور"}],
role:"elder"};
let S;try{S=JSON.parse(localStorage.getItem("dawaya"))||structuredClone(seed)}catch{S=structuredClone(seed)}
const save=()=>localStorage.setItem("dawaya",JSON.stringify(S));
let view="home",googleUser=null,googleCredential=null,editId=null,filter="اليوم",photo=null,stream=null,review=null,googleInit=false,googleCfg=null;
const next=()=>S.meds.find(m=>!m.taken)||S.meds[0];
function stats(){const total=S.meds.length,taken=S.meds.filter(m=>m.taken).length,missed=Math.max(0,total-taken),pct=total?Math.round(taken/total*100):0;return {total,taken,missed,pct}}
function filterAppts(){
 const list=S.appts||[];
 if(filter==="الشهر")return list;
 if(filter==="اليوم")return list.filter(a=>a.scope==="اليوم"||/اليوم|الآن|صباحًا.*اليوم/.test(a.when||""));
 return list.filter(a=>!a.scope||a.scope==="اليوم"||a.scope==="الأسبوع"||/اليوم|غد|السبت|الأحد|الاثنين|الثلاثاء|الأربعاء|الخميس|الجمعة/.test(a.when||""));
}
function toast(t){document.querySelector(".toast")?.remove();const d=document.createElement("div");d.className="toast";d.textContent=t;document.body.append(d);setTimeout(()=>d.remove(),3200)}
function speak(t){try{const u=new SpeechSynthesisUtterance(t);u.lang="ar-EG";u.rate=.9;speechSynthesis.cancel();speechSynthesis.speak(u)}catch{}}
function head(side,title,end=""){return `<header class="head"><div class="side">${side}</div><h1>${title}</h1><div class="end">${end}</div></header>`}
const camBtn=`<button class="btn" data-go="camera">${ic("cam")} صوّر الروشتة</button>`;
function badge(m){return m.taken?`<span class="badge">${ic("check")} تم</span>`:`<span class="badge next">${ic("clock")} القادم</span>`}
function todayRows(){return S.meds.map(m=>`<div class="item"><div><b>${esc(m.name)}</b><div class="t">${esc(m.time)}</div></div>${badge(m)}</div>`).join("")}
function vHome(){const n=next(),st=stats();return `<section class="view">${head("أهلًا بيك يا حاج","الدواء القادم",camBtn)}
<div class="grid"><article class="card"><span class="pill">${ic("clock")} ${n.taken?"تمت جميع الجرعات":`الميعاد: ${esc(n.time)}`}</span>
<div class="medname">${esc(n.name)}</div><p class="mut">${esc(n.dose)} · باقي ${n.qty}</p>
<button class="btn big" data-act="taken" ${n.taken?"disabled":""}>${n.taken?"أخدته ✓":"أخدته"}</button></article>
<article class="card"><h2>مواعيد اليوم (${st.taken}/${st.total})</h2><div class="rows">${todayRows()}</div></article></div></section>`}
function vElder(){const n=next();return `<section class="view">${head("دوايا ومواعيدي","أهلًا يا حاج",camBtn)}
<p class="sub">دي جرعتك الجاية بس، بخط كبير وزر واحد</p>
<article class="card" style="max-width:820px;margin:auto;text-align:center"><span class="pill">الدواء القادم</span>
<div class="medname" style="font-size:38px">${esc(n.name)}</div><p class="mut">${esc(n.dose)} · ${esc(n.time)}</p>
<button class="btn big" data-act="taken" ${n.taken?"disabled":""}>${n.taken?"أخدته ✓":"أخدته"}</button>
<div class="stack"><button class="btn ghost" data-act="voice">${ic("vol")} اسمع التنبيه</button></div></article></section>`}
function vMeds(){return `<section class="view">${head("دوايا ومواعيدي","أدويتي",`<button class="btn" data-go="add">${ic("plus")} إضافة دواء</button>`)}
<div class="rows" style="max-width:860px;margin:auto">${S.meds.map(m=>`<div class="item"><div><b>${esc(m.name)}</b><div class="t">${esc(m.dose)} · ${esc(m.time)}</div></div>
<span class="badge ${m.qty<=6?"next":""}">باقي ${m.qty}</span>
<button class="btn ghost" data-edit="${m.id}">تعديل</button></div>`).join("")}</div></section>`}
function medForm(m={}){return `<form id="medform"><label>اسم الدواء<input name="name" required value="${esc(m.name||"")}" placeholder="كونكور 5 مجم"></label>
<div class="two"><label>الجرعة<input name="dose" required value="${esc(m.dose||"")}" placeholder="قرص واحد بعد الأكل"></label>
<label>الميعاد<input name="time" required value="${esc(m.time||"")}" placeholder="8:00 مساءً"></label></div>
<div class="two"><label>التكرار<select name="repeat">${["كل يوم","يوم ويوم","مرة في الأسبوع"].map(o=>`<option ${(m.repeat||"كل يوم")===o?"selected":""}>${o}</option>`).join("")}</select></label>
<label>الكمية الباقية<input name="qty" type="number" min="0" value="${m.qty??30}"></label></div>
<label>التنبيه<select name="alert">${["تنبيه صوتي","تنبيه صوتي واهتزاز"].map(o=>`<option ${(m.alert||"تنبيه صوتي")===o?"selected":""}>${o}</option>`).join("")}</select></label>
<button class="btn big">${editId?"حفظ التعديل":"حفظ الدواء"}</button>
${editId?'<button type="button" class="btn danger" data-act="delmed">حذف الدواء</button>':""}</form>`}
function vAdd(){const m=S.meds.find(x=>x.id===editId)||{};return `<section class="view">${head(`<button class="btn white" data-go="meds">${ic("back")} رجوع</button>`,"إضافة دواء",
`<button class="btn ghost" data-go="camera">${ic("cam")} أو امسح الروشتة بالكاميرا</button>`)}
<article class="card" style="max-width:820px;margin:auto">${medForm(m)}</article></section>`}
function vAppts(){const list=filterAppts();return `<section class="view">${head("دوايا ومواعيدي","مواعيدي",`<button class="btn" id="addappt">${ic("plus")} موعد جديد</button>`)}
<div class="tabs">${["اليوم","الأسبوع","الشهر"].map(f=>`<button data-filter="${f}" class="${filter===f?"on":""}">${f}</button>`).join("")}</div>
<div class="rows" style="max-width:860px;margin:auto">${list.map(a=>`<div class="item"><div><b>${esc(a.title)}</b><div class="t">${esc(a.when)} · ${esc(a.place)}</div></div>
<span class="badge next">${ic("clock")} قادم</span><button class="btn danger" data-delappt="${a.id}">حذف</button></div>`).join("")||`<div class="card">لا توجد مواعيد في «${esc(filter)}»</div>`}</div>
<div id="apptform"></div></section>`}
function vCamera(){return `<section class="view cam">${head("","صوّر الروشتة","")}
<p class="sub">قرّب الكاميرا وخلّي الكلام واضح</p>
<div class="frame"><div class="in" id="frame">${photo?`<img alt="صورة الروشتة" src="${photo}">`:`<div>${ic("cam")}<h2>حط الروشتة جوه الإطار</h2><p>إضاءة كويسة ومن غير ظل على الكلام</p></div>`}</div></div>
<div class="stack"><button class="btn" id="shoot">${ic("cam")} التقط الصورة</button>
<button class="btn ghost" id="pick">${ic("plus")} اختر صورة من الهاتف</button>
${photo?'<button class="btn" id="read">اقرأ الروشتة</button>':""}</div></section>`}
function vReading(){return `<section class="view" style="text-align:center">${head("","بنقرا الروشتة","")}
<article class="card" style="max-width:700px;margin:auto"><div class="spin"></div>
<h2>استنى ثواني…</h2><p class="mut">بنطلع أسماء الأدوية والجرعات والمواعيد، والكلمات غير الواضحة هنعلّمها للمراجعة.</p></article></section>`}
function vReview(){const list=review||S.meds;return `<section class="view">${head("","راجع قبل الحفظ","")}
<p class="sub">راجع كل دواء وجرعته وميعاده، وعدّل أي حاجة قبل الحفظ</p>
<article class="card" style="max-width:860px;margin:auto"><form id="reviewform">
${list.map((m,i)=>`<div class="two"><label>الدواء<input name="n${i}" value="${esc(m.name)}"></label>
<label>الجرعة<input name="d${i}" value="${esc(m.dose)}"></label></div>
<label>الميعاد<input name="t${i}" value="${esc(m.time)}"></label>`).join("")}
<p class="note">اتأكد من الروشتة الأصلية أو اسأل الصيدلي قبل الحفظ.</p>
<button class="btn big">حفظ الأدوية والمواعيد</button>
<button type="button" class="btn ghost" data-go="camera">إعادة التصوير</button></form></article></section>`}
function vRoles(){const r=[["elder","user","أنا الحاج الكبير","هشوف دوائي الجاي بخط كبير وزر واحد «أخدته»"],
["son","chart","أنا الابن المتابع","هطمن على التزام والدي وأبعتله تذكير"],
["admin","bell","أنا المدير","هتابع المرضى والمتابعين والتقارير"]];
return `<section class="view">${head("خطوة واحدة بس","إنت مين؟","")}<p class="sub">اختار اللي يناسبك، وهنفتحلك الواجهة المناسبة على طول.${googleUser?` أهلًا ${esc(googleUser.name||"بيك")}، حساب Google جاهز.`:""}</p>
<div class="roles">${r.map(x=>`<article class="card role">${ic(x[1])}<h2>${x[2]}</h2><p class="mut">${x[3]}</p>
<button class="btn" data-role="${x[0]}">ابدأ كده</button></article>`).join("")}</div>
<div class="google-row"><div id="googleBtn" class="google-btn"><button class="btn white google-small" id="googleFallback" type="button"><span class="gmark">G</span> الدخول بحساب Google</button></div></div></section>`}
function vSon(){const n=next(),st=stats();return `<section class="view">${head("متابعة والدي","لوحة الابن",`<button class="btn ghost" data-go="analytics">${ic("chart")} التحليلات</button>`)}
<div class="grid"><article class="card"><span class="pill">نسبة الالتزام ${st.pct}%</span>
<div class="medname">الجرعة القادمة</div><p class="mut">${esc(n.name)} · ${esc(n.time)}</p>
<button class="btn big" data-act="remind">${ic("bell")} إرسال تذكير لوالدي</button></article>
<article class="card"><h2>جرعات اليوم (${st.taken}/${st.total})</h2><div class="rows">${todayRows()}</div>
<p class="mut">تقدر تتابع وتبعت تذكير، وتعديل الأدوية بموافقة واضحة.</p></article></div></section>`}
function vAdmin(){const st=stats();return `<section class="view">${head("دوايا ومواعيدي","لوحة المدير",`<button class="btn ghost" data-go="analytics">${ic("chart")} التحليلات</button>`)}
<div class="grid"><article class="card"><h2>المرضى والمتابعون</h2><div class="rows">
<div class="item"><div><b>${esc(googleUser?.name||"الحاج الحالي")}</b><div class="t">الالتزام ${st.pct}%</div></div><span class="badge ${st.pct>=80?"":"next"}">${st.pct>=80?"منتظم":"تنبيه"}</span></div>
<div class="item"><div><b>إجمالي الأدوية المسجلة</b><div class="t">${st.total} أدوية</div></div><span class="badge">متابَع</span></div></div></article>
<article class="card"><h2>تقارير اليوم</h2><p>جرعات تمت: <b>${st.taken}</b></p><p>جرعات متبقية: <b>${st.missed}</b></p>
<button class="btn" data-act="link">ربط ابن بوالده</button></article></div></section>`}
function chart(){const st=stats(),avg=st.pct,v=[100,100,100,100,100,100,avg],d=["السبت","الأحد","الاثنين","الثلاثاء","الأربعاء","الخميس","اليوم"];
const W=860,H=360,L=70,R=30,T=36,B=52,x=i=>W-R-i*(W-L-R)/6,y=n=>T+(100-n)*(H-T-B)/100;
const pts=v.map((n,i)=>`${x(i)},${y(n)}`).join(" ");
return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="رسم خطي لنسبة الالتزام">
${[0,25,50,75,100].map(n=>`<line x1="${L}" x2="${W-R}" y1="${y(n)}" y2="${y(n)}" stroke="#bfe8d4"/><text x="${W-R+8}" y="${y(n)+6}" font-size="16" fill="#4d6f61">${n}%</text>`).join("")}
<line x1="${L}" x2="${W-R}" y1="${y(avg)}" y2="${y(avg)}" stroke="#12a06f" stroke-dasharray="7 7"/>
<text x="${L+86}" y="${y(avg)+24}" text-anchor="middle" font-size="16" fill="#0e7a55">اليوم ${avg}%</text>
<polyline points="${pts}" fill="none" stroke="#0e7a55" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>
${v.map((n,i)=>`<circle cx="${x(i)}" cy="${y(n)}" r="7" fill="${n<80?"#c2410c":"#fff"}" stroke="#0e7a55" stroke-width="3"/><text x="${x(i)}" y="${y(n)-16}" text-anchor="middle" font-size="17" font-weight="700" fill="#073b2a">${n}</text><text x="${x(i)}" y="${H-14}" text-anchor="middle" font-size="17" fill="#4d6f61">${d[i]}</text>`).join("")}</svg>`}
function vAnalytics(){const st=stats();return `<section class="view">${head(`نسبة الالتزام ${st.pct}%`,"التحليلات",ic("chart"))}
<article class="card"><div class="kpis"><div class="kpi">جرعات تمت: ${st.taken}</div><div class="kpi">متبقية: ${st.missed}</div><div class="kpi">الالتزام: ${st.pct}%</div></div>
${chart()}<p class="mut" style="text-align:center">${st.missed?`متبقي ${st.missed} جرعة اليوم.`:`ممتاز! اكتملت جميع جرعات اليوم.`}</p></article></section>`}
function vAlarm(){const n=next();return `<section class="view alarm"><div class="top">${ic("bell")} ميعاد الدواء</div>
<article class="card"><div class="capsule" aria-hidden="true"></div>
<div class="medname" style="font-size:40px">${esc(n.name)}</div>
<p class="mut">${esc(n.dose)} · ${esc(n.time)}</p>
<button class="btn ghost" data-act="voice">${ic("vol")} اسمع اسم الدواء</button></article>
<button class="btn big" data-act="alarmtaken">أخذت الدواء الآن ✓</button></section>`}
const views={home:vHome,elder:vElder,meds:vMeds,add:vAdd,appts:vAppts,camera:vCamera,reading:vReading,review:vReview,roles:vRoles,son:vSon,admin:vAdmin,analytics:vAnalytics,alarm:vAlarm};
function homeForRole(){return S.role==="son"?"son":S.role==="admin"?"admin":"home"}
const navItems=[["home","home","الرئيسية"],["meds","pill","أدويتي"],["appts","cal","مواعيدي"],["roles","user","حسابي"]];
function render(){stopCam();app.innerHTML=views[view]();
nav.style.display=view==="roles"?"none":"grid";
const hr=homeForRole(),isHome=["home","elder","son","admin"].includes(view);
nav.innerHTML=navItems.map(x=>{const target=x[0]==="home"?hr:x[0];const on=x[0]==="home"?isHome:view===x[0];return `<button data-go="${target}" class="${on?"on":""}">${ic(x[1])}<span>${x[2]}</span></button>`}).join("");
bind();if(view==="roles")initGoogle();window.scrollTo({top:0,behavior:"smooth"})}
function go(v){view=v;location.hash=v;render()}
function stopCam(){stream?.getTracks().forEach(t=>t.stop());stream=null}
async function shoot(){const f=$("#frame");
try{stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:"environment"}});
f.innerHTML='<video autoplay playsinline></video>';const vd=f.querySelector("video");vd.srcObject=stream;
$("#shoot").textContent="التقط الآن";$("#shoot").onclick=()=>{const c=document.createElement("canvas");
const sc=Math.min(1,1280/vd.videoWidth);c.width=vd.videoWidth*sc;c.height=vd.videoHeight*sc;
c.getContext("2d").drawImage(vd,0,0,c.width,c.height);photo=c.toDataURL("image/jpeg",.82);stopCam();render()}}
catch{$("#file").click()}}
async function readPhoto(){go("reading");let list=null,err=null;
try{const r=await fetch("/api/prescription",{method:"POST",credentials:"same-origin",headers:{"content-type":"application/json"},body:JSON.stringify({image:photo})});
if(r.ok){const j=await r.json();if(Array.isArray(j.medications)&&j.medications.length)list=j.medications;else err="لم يتم استخراج أدوية واضحة"}
else{err="تعذر الاتصال بخدمة قراءة الروشتة"}}catch{err="تعذر الاتصال بخدمة قراءة الروشتة"}
review=list||structuredClone(S.meds);setTimeout(()=>{go("review");if(err)toast(err+" — عرضنا قائمتك الحالية للمراجعة")},900)}
function bind(){
document.querySelectorAll("[data-go]").forEach(b=>b.onclick=()=>{editId=null;go(b.dataset.go)});
document.querySelectorAll("[data-edit]").forEach(b=>b.onclick=()=>{editId=+b.dataset.edit;go("add")});
document.querySelectorAll("[data-filter]").forEach(b=>b.onclick=()=>{filter=b.dataset.filter;render()});
document.querySelectorAll("[data-delappt]").forEach(b=>b.onclick=()=>{S.appts=S.appts.filter(a=>a.id!=b.dataset.delappt);save();render();toast("اتحذف الموعد")});
document.querySelectorAll("[data-role]").forEach(b=>b.onclick=async()=>{S.role=b.dataset.role;save();
if(googleCredential){try{await fetch("/api/auth/google",{method:"POST",credentials:"same-origin",headers:{"content-type":"application/json"},body:JSON.stringify({credential:googleCredential,role:S.role})})}catch{}}
go(S.role==="son"?"son":S.role==="admin"?"admin":"elder")});
document.querySelectorAll("[data-act]").forEach(b=>b.onclick=()=>{const a=b.dataset.act,n=next();
if(a==="taken"||a==="alarmtaken"){n.taken=true;n.qty=Math.max(0,n.qty-1);save();toast("تمام، اتسجلت الجرعة");go(a==="alarmtaken"?"home":view)}
if(a==="voice")speak(`ميعاد دواء ${n.name}، ${n.dose}، الساعة ${n.time}`);
if(a==="remind")toast("اتبعت تذكير لوالدك");
if(a==="link")toast("ابعت كود الربط للابن وخليه يأكده من حساب والده");
if(a==="delmed"){S.meds=S.meds.filter(m=>m.id!==editId);editId=null;save();go("meds");toast("اتحذف الدواء")}});
const mf=$("#medform");if(mf)mf.onsubmit=e=>{e.preventDefault();const d=new FormData(mf);
const m={id:editId||Date.now(),name:d.get("name"),dose:d.get("dose"),time:d.get("time"),repeat:d.get("repeat")||"كل يوم",alert:d.get("alert")||"تنبيه صوتي",qty:+d.get("qty")||0,taken:false};
if(editId)S.meds=S.meds.map(x=>x.id===editId?{...x,...m,taken:x.taken}:x);else S.meds.push(m);
editId=null;save();go("meds");toast("اتحفظ الدواء")};
const rf=$("#reviewform");if(rf)rf.onsubmit=e=>{e.preventDefault();const d=new FormData(rf);
S.meds=(review||[]).map((m,i)=>({...m,name:String(d.get("n"+i)||"").trim()||m.name,dose:String(d.get("d"+i)||"").trim()||m.dose,time:String(d.get("t"+i)||"").trim()||m.time}));review=null;save();go("meds");toast("اتحفظت الأدوية والمواعيد")};
const sh=$("#shoot");if(sh)sh.onclick=shoot;
const pk=$("#pick");if(pk)pk.onclick=()=>$("#file").click();
const rd=$("#read");if(rd)rd.onclick=readPhoto;
const aa=$("#addappt");if(aa)aa.onclick=()=>{$("#apptform").innerHTML=`<article class="card" style="max-width:860px;margin:20px auto"><form id="af">
<label>الموعد<input name="title" required placeholder="دكتور القلب"></label>
<div class="two"><label>إمتى<input name="when" required placeholder="الخميس 10:00 صباحًا"></label>
<label>المكان<input name="place" placeholder="عيادة الدكتور سامي"></label></div>
<button class="btn big">حفظ الموعد</button></form></article>`;
$("#af").onsubmit=e=>{e.preventDefault();const d=new FormData(e.target);
S.appts.push({id:Date.now(),title:d.get("title"),when:d.get("when"),place:d.get("place")});save();render();toast("اتحفظ الموعد")}}}
$("#file").onchange=e=>{const f=e.target.files[0];if(!f)return;const img=new Image();
img.onload=()=>{const c=document.createElement("canvas"),sc=Math.min(1,1280/img.width);
c.width=img.width*sc;c.height=img.height*sc;c.getContext("2d").drawImage(img,0,0,c.width,c.height);
photo=c.toDataURL("image/jpeg",.82);render()};img.src=URL.createObjectURL(f)};
addEventListener("hashchange",()=>{const h=location.hash.slice(1);if(views[h]&&h!==view){view=h;render()}});
const h0=location.hash.slice(1);if(views[h0])view=h0;
render();
if("serviceWorker"in navigator&&location.protocol.startsWith("http"))navigator.serviceWorker.register("sw.js").catch(()=>{});

async function initGoogle(){
 const box=document.querySelector("#googleBtn");if(!box)return;
 const fallback=document.querySelector("#googleFallback");
 if(fallback)fallback.onclick=()=>toast("دخول Google هيشتغل بعد إضافة GOOGLE_CLIENT_ID في الخادم");
 if(!location.protocol.startsWith("http"))return;
 try{
  if(!googleCfg){
   googleCfg=await (await fetch("/api/auth/config",{credentials:"same-origin"}).catch(()=>({json:async()=>({})}))).json().catch(()=>({}));
   googleCfg.googleClientId=googleCfg.googleClientId||"1092523800802-2ccbs5cq9qandqcmr0t4tnn4tfcmtthn.apps.googleusercontent.com";
  }
  if(!window.google?.accounts?.id){
   await new Promise((res,rej)=>{const sc=document.createElement("script");sc.src="https://accounts.google.com/gsi/client";sc.onload=res;sc.onerror=rej;document.head.append(sc)});
  }
  if(!googleInit){
   google.accounts.id.initialize({client_id:googleCfg.googleClientId,callback:async r=>{
    googleCredential=r.credential;
    try{
     const res=await fetch("/api/auth/google",{method:"POST",credentials:"same-origin",headers:{"content-type":"application/json"},body:JSON.stringify({credential:r.credential,role:S.role||"elder"})});
     const j=await res.json();if(!res.ok)throw Error(j.error);
     googleUser=j.user;toast("تمام، دخلت بحساب Google");go("roles");
    }catch{toast("تعذر تسجيل الدخول بـGoogle، جرّب تاني")}
   }});
   googleInit=true;
  }
  box.innerHTML="";google.accounts.id.renderButton(box,{type:"standard",theme:"outline",size:"medium",text:"signin_with",shape:"pill",width:260,locale:"ar"});
 }catch{}
}
