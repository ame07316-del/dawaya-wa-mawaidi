import assert from "node:assert/strict";
import {
  getFirebasePublicConfig,
  parseServiceAccount,
  signGoogleJwt,
  sendFcmMessage
} from "./vendor/fcm-lib.js";

// 1. اختبار قراءة الإعدادات العامة لـ Firebase
const emptyCfg = getFirebasePublicConfig({});
assert.equal(emptyCfg.configured, false);
assert.equal(emptyCfg.config, null);

const fullCfg = getFirebasePublicConfig({
  FIREBASE_API_KEY: "AIzaSyTest",
  FIREBASE_PROJECT_ID: "dawaya-test",
  FIREBASE_MESSAGING_SENDER_ID: "123456789",
  FIREBASE_APP_ID: "1:123456789:web:abcdef",
  FIREBASE_VAPID_KEY: "BTestVapidKey"
});
assert.equal(fullCfg.configured, true);
assert.equal(fullCfg.config.authDomain, "dawaya-test.firebaseapp.com");
assert.equal(fullCfg.vapidKey, "BTestVapidKey");
console.log("PASS  getFirebasePublicConfig");

// 2. اختبار تحليل Service Account (JSON و Base64)
const { privateKey } = await crypto.subtle.generateKey(
  { name: "RSASSA-PKCS1-v1_5", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" },
  true,
  ["sign", "verify"]
);
const pkcs8 = new Uint8Array(await crypto.subtle.exportKey("pkcs8", privateKey));
const pem = `-----BEGIN PRIVATE KEY-----\n${Buffer.from(pkcs8).toString("base64")}\n-----END PRIVATE KEY-----`;

const saJson = JSON.stringify({
  project_id: "dawaya-test",
  client_email: "fcm@dawaya-test.iam.gserviceaccount.com",
  private_key: pem
});
const sa1 = parseServiceAccount({ FIREBASE_SERVICE_ACCOUNT: saJson });
assert.equal(sa1.projectId, "dawaya-test");
const sa2 = parseServiceAccount({ FIREBASE_SERVICE_ACCOUNT: Buffer.from(saJson).toString("base64") });
assert.equal(sa2.clientEmail, "fcm@dawaya-test.iam.gserviceaccount.com");
console.log("PASS  parseServiceAccount (JSON & base64)");

// 3. اختبار توقيع RS256 JWT
const jwt = await signGoogleJwt(sa1, 1700000000);
const parts = jwt.split(".");
assert.equal(parts.length, 3);
const header = JSON.parse(Buffer.from(parts[0], "base64url").toString());
const payload = JSON.parse(Buffer.from(parts[1], "base64url").toString());
assert.equal(header.alg, "RS256");
assert.equal(payload.iss, sa1.clientEmail);
assert.equal(payload.exp, 1700003600);
console.log("PASS  signGoogleJwt RS256");

// 4. اختبار sendFcmMessage (نجاح + اكتشاف التوكن الميت)
const okRes = await sendFcmMessage(
  { projectId: "dawaya-test", accessToken: "tok", token: "device-token-123", title: "وقت دواء", body: "كونكور" },
  async () => new Response(JSON.stringify({ name: "projects/dawaya-test/messages/1" }), { status: 200 })
);
assert.equal(okRes.ok, true);
assert.equal(okRes.dead, false);

const deadRes = await sendFcmMessage(
  { projectId: "dawaya-test", accessToken: "tok", token: "dead-token", title: "وقت دواء", body: "كونكور" },
  async () => new Response(JSON.stringify({ error: { status: "NOT_FOUND", details: [{ errorCode: "UNREGISTERED" }] } }), { status: 404 })
);
assert.equal(deadRes.ok, false);
assert.equal(deadRes.dead, true);
console.log("PASS  sendFcmMessage (ok + UNREGISTERED detection)");
console.log("كل اختبارات FCM نجحت");
