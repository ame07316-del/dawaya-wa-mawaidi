// اختبار تشفير الـ Push مقابل متجهات RFC 8291 — يشغّله: node push-lib.test.mjs
import { encryptPayload, hkdfExtract, hkdfExpand, generateVapidKeys, vapidToken, dueDoses, b64uToBytes, bytesToB64u, concatBytes } from "./vendor/push-lib.js";

const te = new TextEncoder();
const td = new TextDecoder();
let failures = 0;
const ok = (name, cond, extra = "") => { console.log(`${cond ? "PASS" : "FAIL"}  ${name}${extra ? "  " + extra : ""}`); if (!cond) failures++; };

// 1) متجه RFC 8291 الكامل (القسم 5 + الملحق أ)
const uaPublic = b64uToBytes("BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4");
const asPublicBytes = b64uToBytes("BP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8");
const asPrivateB64 = "yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw";
const auth = b64uToBytes("BTBZMqHH6r4Tts7J_aSIgg");
const salt = b64uToBytes("DGv6ra1nlYgDCS1FRnbzlw");
const plaintext = "When I grow up, I want to be a watermelon";
const expectedBody = "DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN";

const asJwk = {
  kty: "EC", crv: "P-256",
  x: bytesToB64u(asPublicBytes.subarray(1, 33)),
  y: bytesToB64u(asPublicBytes.subarray(33, 65)),
  d: asPrivateB64
};
const rfcBody = await encryptPayload({ uaPublic, auth, payload: te.encode(plaintext), asPublic: asPublicBytes, asPrivate: asJwk, salt });
ok("RFC 8291 encryption vector", bytesToB64u(rfcBody) === expectedBody, bytesToB64u(rfcBody).slice(0, 60) + "…");

// 2) تشفير وفك تشفير كامل من طرف العميل (زي ما المتصفح بيعمل)
async function decryptFull({ sealed, uaPrivate, auth, uaPublic }) {
  const salt = sealed.subarray(0, 16);
  const keyidLen = sealed[20];
  const asPublic = sealed.subarray(21, 21 + keyidLen);
  const ciphertext = sealed.subarray(21 + keyidLen);
  const asKey = await crypto.subtle.importKey("raw", asPublic, { name: "ECDH", namedCurve: "P-256" }, false, []);
  const ecdhSecret = new Uint8Array(await crypto.subtle.deriveBits({ name: "ECDH", public: asKey }, uaPrivate, 256));
  const prkKey = await hkdfExtract(auth, ecdhSecret);
  const keyInfo = concatBytes([te.encode("WebPush: info"), new Uint8Array([0]), uaPublic, asPublic]);
  const ikm = await hkdfExpand(prkKey, keyInfo, 32);
  const prk = await hkdfExtract(salt, ikm);
  const cek = await hkdfExpand(prk, concatBytes([te.encode("Content-Encoding: aes128gcm"), new Uint8Array([0])]), 16);
  const nonce = await hkdfExpand(prk, concatBytes([te.encode("Content-Encoding: nonce"), new Uint8Array([0])]), 12);
  const cekKey = await crypto.subtle.importKey("raw", cek, { name: "AES-GCM" }, false, ["decrypt"]);
  const plain = new Uint8Array(await crypto.subtle.decrypt({ name: "AES-GCM", iv: nonce, additionalData: new Uint8Array(0), tagLength: 128 }, cekKey, ciphertext));
  const cut = plain.lastIndexOf(2);
  return plain.subarray(0, cut === -1 ? plain.length : cut);
}

const uaPair = await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"]);
const uaPub = new Uint8Array(await crypto.subtle.exportKey("raw", uaPair.publicKey));
const authSecret = crypto.getRandomValues(new Uint8Array(16));
const message = te.encode(JSON.stringify({ title: "وقت دواء كونكور", body: "9:00 ص — قرص واحد", url: "/" }));
const sealed = await encryptPayload({ uaPublic: uaPub, auth: authSecret, payload: message });
const opened = await decryptFull({ sealed, uaPrivate: uaPair.privateKey, auth: authSecret, uaPublic: uaPub });
ok("round-trip decrypt", td.decode(opened) === td.decode(message));

// 3) VAPID: التوقيع بيتتحقق منه بالمفتاح العام
const keys = await generateVapidKeys();
const jwt = await vapidToken({ privateJwk: keys.privateJwk, aud: "https://fcm.googleapis.com" });
const [h, p, s] = jwt.split(".");
const header = JSON.parse(td.decode(b64uToBytes(h)));
const payload = JSON.parse(td.decode(b64uToBytes(p)));
const pubKey = await crypto.subtle.importKey("jwk", { kty: "EC", crv: "P-256", x: keys.privateJwk.x, y: keys.privateJwk.y }, { name: "ECDSA", namedCurve: "P-256" }, false, ["verify"]);
const sigOk = await crypto.subtle.verify({ name: "ECDSA", hash: "SHA-256" }, pubKey, b64uToBytes(s), te.encode(`${h}.${p}`));
ok("VAPID JWT header/payload/signature", header.alg === "ES256" && payload.aud === "https://fcm.googleapis.com" && payload.sub?.startsWith("mailto:") && sigOk);

// 4) منطق الاستحقاق: الجرعات بين آخر تشغيلة والتشغيلة الحالية
const schedule = [
  { medId: "m1", name: "كونكور", dose: "قرص", minutes: 9 * 60, label: "9:00 ص" },
  { medId: "m2", name: "فيتامين د", dose: "كبسولة", minutes: 14 * 60, label: "2:00 م" },
  { medId: "m3", name: "جرعة بالليل", dose: "قرص", minutes: 21 * 60 + 30, label: "9:30 م" }
];
const due = dueDoses(schedule, { date: "2026-12-28", minutes: 8 * 60 + 55 }, { date: "2026-12-28", minutes: 9 * 60 }, {});
ok("due window picks only the due dose", due.length === 1 && due[0].dose.medId === "m1", JSON.stringify(due.map(d => d.dose.medId)));
const due2 = dueDoses(schedule, { date: "2026-12-28", minutes: 8 * 60 }, { date: "2026-12-28", minutes: 21 * 60 + 30 }, { "2026-12-28|540|m1": 1 });
ok("already-sent dose is skipped", due2.length === 2 && due2.every(d => d.dose.medId !== "m1"));
const due3 = dueDoses(schedule, { date: "2026-12-27", minutes: 23 * 60 + 50 }, { date: "2026-12-28", minutes: 9 * 60 }, {});
ok("window ending at dose time includes it", due3.length === 1 && due3[0].day === "2026-12-28" && due3[0].dose.medId === "m1", due3.map(d => `${d.day} ${d.dose.medId}`).join(", "));
const due4 = dueDoses(schedule, { date: "2026-12-27", minutes: 20 * 60 }, { date: "2026-12-28", minutes: 10 * 60 }, {});
ok("crosses midnight correctly", due4.length === 2 && due4.some(d => d.day === "2026-12-27" && d.dose.medId === "m3") && due4.some(d => d.day === "2026-12-28" && d.dose.medId === "m1"), due4.map(d => `${d.day} ${d.dose.medId}`).join(", "));

console.log(failures ? `\n${failures} فشل` : "\nكل الاختبارات نجحت");
process.exit(failures ? 1 : 0);
