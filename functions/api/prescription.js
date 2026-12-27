// وسيط قراءة الروشتة: مفتاح Gemini من Secrets فقط، ولا يوضع في كود المتصفح.
export async function onRequestPost({request,env}){
  if(!env.GEMINI_API_KEY)return Response.json({error:"GEMINI_API_KEY غير مضبوط"},{status:503});
  let body;try{body=await request.json()}catch{return Response.json({error:"طلب غير صالح"},{status:400})}
  const image=String(body.image||"");const m=image.match(/^data:(image\/(?:jpeg|png|webp));base64,(.+)$/);
  if(!m||image.length>4000000)return Response.json({error:"صورة غير صالحة أو كبيرة"},{status:400});
  const prompt="اقرأ الروشتة واستخرج الأدوية فقط. أعد JSON فقط بالشكل {\"medications\":[{\"name\":\"\",\"dose\":\"\",\"time\":\"\",\"qty\":30}]}. لا تخمن كلمة غير واضحة واكتبها كما تراها مع علامة استفهام.";
  const r=await fetch("https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent",{
    method:"POST",headers:{"content-type":"application/json","x-goog-api-key":env.GEMINI_API_KEY},
    body:JSON.stringify({contents:[{parts:[{text:prompt},{inline_data:{mime_type:m[1],data:m[2]}}]}],
    generationConfig:{responseMimeType:"application/json"}})});
  if(!r.ok)return Response.json({error:"تعذرت قراءة الروشتة"},{status:502});
  const j=await r.json();const text=j.candidates?.[0]?.content?.parts?.map(p=>p.text||"").join("")||"{}";
  try{const out=JSON.parse(text);return Response.json({medications:Array.isArray(out.medications)?out.medications:[]})}
  catch{return Response.json({error:"نتيجة غير مفهومة"},{status:502})}
}
