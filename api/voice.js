// صوت مصري طبيعي عبر Gemini TTS (الطبقة المجانية) بنفس مفتاح الخادم، مع رجوع آمن لصوت الجهاز في الواجهة عند الفشل.
const MODELS = ["gemini-3.8-flash-tts", "gemini-3.8-flash-lite-tts", "gemini-3.1-flash-tts-preview"];
function key() { return process.env.GOOGLE_AI_API_KEY || process.env.GEMINI_API_KEY || ""; }
function wavFromPcm(pcm, sampleRate = 24000) {
  const header = Buffer.alloc(44);
  header.write("RIFF", 0); header.writeUInt32LE(36 + pcm.length, 4); header.write("WAVE", 8);
  header.write("fmt ", 12); header.writeUInt32LE(16, 16); header.writeUInt16LE(1, 20); header.writeUInt16LE(1, 22);
  header.writeUInt32LE(sampleRate, 24); header.writeUInt32LE(sampleRate * 2, 28); header.writeUInt16LE(2, 32); header.writeUInt16LE(16, 34);
  header.write("data", 36); header.writeUInt32LE(pcm.length, 40);
  return Buffer.concat([header, pcm]);
}
export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).json({ error: "method" });
  if (!key()) return res.status(503).json({ error: "voice_not_configured" });
  const text = String(req.body?.text || "").trim().slice(0, 300);
  if (!text) return res.status(400).json({ error: "text_required" });
  const prompt = `Say the following transcript exactly as written, in one warm, clear Egyptian Arabic female voice, calmly and slowly for an elderly listener. Do not read these instructions and do not add, repeat, or explain anything. Transcript: ${text}`;
  for (const model of MODELS) {
    try {
      const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
        method: "POST",
        headers: { "content-type": "application/json", "x-goog-api-key": key() },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: {
            responseModalities: ["AUDIO"],
            speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: "Aoede" } } }
          }
        })
      });
      const j = await r.json().catch(() => ({}));
      const part = j.candidates?.[0]?.content?.parts?.find(p => p.inlineData?.data || p.inline_data?.data);
      const data = part?.inlineData?.data || part?.inline_data?.data;
      if (!r.ok || !data) continue;
      const mime = part?.inlineData?.mimeType || part?.inline_data?.mime_type || "";
      const rate = Number(mime.match(/rate=(\d+)/)?.[1]) || 24000;
      const pcm = Buffer.from(data, "base64");
      const wav = mime.includes("wav") ? pcm : wavFromPcm(pcm, rate);
      res.setHeader("Content-Type", "audio/wav");
      res.setHeader("Cache-Control", "private, max-age=86400");
      return res.status(200).send(wav);
    } catch { /* جرّب النموذج التالي */ }
  }
  return res.status(503).json({ error: "voice_unavailable" });
}
