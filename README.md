# دوايا ومواعيدي

موقع عربي RTL لتذكير كبار السن بالأدوية والمواعيد، مع تصوير الروشتة ومراجعتها قبل الحفظ، وواجهات للحاج والابن المتابع والمدير، وتحليلات التزام أسبوعية.

## التشغيل المحلي
افتح `index.html` أو شغّل خادمًا ثابتًا بسيطًا من هذا المجلد.

## النشر لاحقًا (غير منفذ في هذه النسخة)
1. ارفع الملفات إلى GitHub.
2. اربط المستودع بـ Cloudflare Pages، ومجلد الإخراج هو الجذر.
3. أنشئ D1 باسم `dawaya-db` وطبّق `schema.sql`، ثم فعّل ربط `DB` في `wrangler.toml`.
4. ضع `GEMINI_API_KEY` في Cloudflare Secrets فقط. من غيره يعمل الموقع محليًا وتظهر شاشة المراجعة ببيانات قابلة للتعديل دون ادعاء قراءة حقيقية.
5. ابدأ على نطاق `pages.dev` المجاني.

## تسجيل Google
1. في Google Cloud Console أنشئ مشروعًا ثم OAuth Client ID من نوع Web application.
2. في Authorized JavaScript origins أضف دومين Cloudflare الفعلي مثل `https://dawaya-wa-mawaidi.pages.dev` ودومين Vercel الفعلي بعد نشره، و`http://localhost:8788` للتجربة المحلية إن لزم.
3. ضع Client ID في `GOOGLE_CLIENT_ID` داخل `wrangler.toml` أو Cloudflare Dashboard. هو معرف عام وليس سرًا، ولا تضع Client Secret في الكود.
4. ضع `SESSION_SECRET` و`GEMINI_API_KEY` في Cloudflare Secrets فقط.
5. زر Google الصغير موجود داخل شاشة اختيار نوع الحساب، واختيار النوع من غير Google يفضل متاحًا للحكام من غير حساب أو كلمة سر.

## ملاحظات
- البيانات الحالية محلية في المتصفح.
- قراءة الروشتة لا تحفظ أي دواء قبل مراجعة المستخدم وتأكيده.
- الحركة خفيفة بـ CSS/JS بروح Framer Motion حفاظًا على حد الحجم.
