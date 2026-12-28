const b64=s=>Uint8Array.from(atob(s.replace(/-/g,"+").replace(/_/g,"/")+"=".repeat((4-s.length%4)%4)),c=>c.charCodeAt(0));
const json=s=>JSON.parse(new TextDecoder().decode(b64(s)));
async function verify(token,clientId){
 const [h,p,sig]=token.split(".");if(!h||!p||!sig)throw Error("bad token");
 const head=json(h),pay=json(p);
 if(head.alg!=="RS256"||pay.aud!==clientId||!["accounts.google.com","https://accounts.google.com"].includes(pay.iss)||pay.exp*1000<Date.now()||!pay.sub)throw Error("invalid token");
 const jwks=await (await fetch("https://www.googleapis.com/oauth2/v3/certs")).json();
 const jwk=jwks.keys.find(k=>k.kid===head.kid);if(!jwk)throw Error("unknown key");
 const key=await crypto.subtle.importKey("jwk",jwk,{name:"RSASSA-PKCS1-v1_5",hash:"SHA-256"},false,["verify"]);
 const ok=await crypto.subtle.verify("RSASSA-PKCS1-v1_5",key,b64(sig),new TextEncoder().encode(h+"."+p));
 if(!ok)throw Error("bad signature");return pay;
}
async function sign(value,secret){
 const key=await crypto.subtle.importKey("raw",new TextEncoder().encode(secret),{name:"HMAC",hash:"SHA-256"},false,["sign"]);
 const sig=await crypto.subtle.sign("HMAC",key,new TextEncoder().encode(value));
 return btoa(String.fromCharCode(...new Uint8Array(sig))).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/,"");
}
let ensured=false;
async function ensure(db){
 if(ensured)return;
 for(const sql of ["ALTER TABLE users ADD COLUMN google_sub TEXT","ALTER TABLE users ADD COLUMN email TEXT","ALTER TABLE users ADD COLUMN picture TEXT","CREATE UNIQUE INDEX IF NOT EXISTS users_google_sub ON users(google_sub)"]){
  try{await db.prepare(sql).run()}catch{}
 }
 ensured=true;
}
export async function onRequestPost({request,env}){
 if(!env.GOOGLE_CLIENT_ID)return Response.json({error:"GOOGLE_CLIENT_ID غير مضبوط"},{status:503});
 if(!env.DB)return Response.json({error:"قاعدة D1 غير مربوطة"},{status:503});
 try{
  const {credential,role="elder"}=await request.json();
  if(!["elder","son","admin"].includes(role))return Response.json({error:"نوع حساب غير صحيح"},{status:400});
  const p=await verify(credential,env.GOOGLE_CLIENT_ID);
  if(p.email&&p.email_verified!==true)return Response.json({error:"بريد Google غير مؤكد"},{status:401});
  await ensure(env.DB);
  const id="google:"+p.sub;
  await env.DB.prepare(`INSERT INTO users(id,name,role,google_sub,email,picture) VALUES(?,?,?,?,?,?)
   ON CONFLICT(id) DO UPDATE SET name=excluded.name,role=excluded.role,email=excluded.email,picture=excluded.picture`)
   .bind(id,p.name||p.email||"مستخدم Google",role,p.sub,p.email||null,p.picture||null).run();
  const headers={"content-type":"application/json"};
  if(env.SESSION_SECRET){
   const payload=btoa(JSON.stringify({sub:id,exp:Date.now()+2592000000})).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/,"");
   headers["set-cookie"]=`dawaya_session=${payload}.${await sign(payload,env.SESSION_SECRET)}; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=2592000`;
  }
  return new Response(JSON.stringify({user:{id,name:p.name||"",email:p.email||"",picture:p.picture||"",role}}),{headers});
 }catch{return Response.json({error:"تعذر التحقق من حساب Google"},{status:401})}
}
