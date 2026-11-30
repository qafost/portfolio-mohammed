# لوحة التحكم وصندوق الرسائل: دليل الإعداد

## إزاي الموضوع شغال

- محتوى الموقع كله (النصوص، المشاريع، الألوان، الصور) في ملف واحد: `content/content.json`.
- كل ما يتغير الملف ده على GitHub، GitHub Actions يشغّل `build/render.mjs` ويبني الموقع ويرفعه. الموقع للزوار يفضل ملفات ثابتة سريعة.
- صفحة التحكم: `/manage-e8rim83eyw/` (رابط غير معلن، مش مربوط من أي مكان، وعليه noindex).
- القفل الحقيقي هو **توكن GitHub بتاعك**. أي حد يفتح الصفحة من غير التوكن مش هيقدر يعدّل أي حاجة، لأن التعديل بيتم عن طريق GitHub API وصلاحياته.
- الرابط السري والحظر من الفهرسة طبقة حماية إضافية، مش بديل عن التوكن. كود الصفحة نفسه ظاهر في الريبو (الريبو عام)، ومفيهوش أي سر.

## أول مرة: توكن GitHub (مرة واحدة)

1. ادخل حساب GitHub `qafost`: Settings ثم Developer settings ثم Personal access tokens ثم Fine-grained tokens ثم Generate new token.
2. الاسم: `portfolio-admin`. المدة: 90 يوم (أو أكتر).
3. Repository access: **Only select repositories** ثم اختار `portfolio-mohammed` بس.
4. Permissions ثم Repository permissions ثم **Contents: Read and write**. (باقي الصلاحيات سيبها No access.)
5. اضغط Generate token وانسخه.
6. افتح رابط لوحة التحكم، والصق التوكن. لو كتبت "عبارة سر" التوكن يتحفظ مشفّرًا على موبايلك. لو لأ، يفضل في التبويب ده بس.

## صندوق الرسائل والشات (Cloudflare، مرة واحدة، من الموبايل)

الكود جاهز في مجلد `worker/`، مفيش حاجة تنسخها. الشات مخفي في الموقع لحد ما تحط رابط Worker حقيقي.

1. في Chrome فعّل "Desktop site" من قايمة النقط التلاتة، وادخل dash.cloudflare.com.
2. Workers & Pages ثم Create ثم Import a repository، واختار `qafost/portfolio-mohammed`.
3. Project name: `portfolio-inbox`. **Root directory: `worker`**. سيب الباقي واضغط Deploy.
4. لو قال إن قاعدة البيانات مش موجودة: Storage & Databases ثم D1 ثم Create database باسم `portfolio-inbox`، وارجع اضغط Retry deployment.
5. الـ Worker ثم Settings ثم Variables and Secrets ثم Add ثم نوع **Secret**: الاسم `ADMIN_TOKEN` والقيمة كلمة سر عشوائية 30 حرف أو أكتر. احفظها عندك بس، ومتبعتهاش لحد. اضغط Deploy.
6. انسخ رابط الـ Worker (https://portfolio-inbox.xxxx.workers.dev، من غير / في الآخر).
7. في لوحة التحكم ثم الرسائل: الصق الرابط ثم نشر. بعد دقيقة زر الشات يظهر في الموقع.

إشعار على الإيميل (اختياري): Secrets باسم `RESEND_API_KEY` و `NOTIFY_EMAIL` و `FROM_EMAIL`.

## الحماية

- الزائر يقدر يبعت رسالة ويقرا محادثته هو بس (المفتاح رقم عشوائي محفوظ في متصفحه).
- قراءة كل الرسائل والرد والحذف محتاجة ADMIN_TOKEN. بعد 10 محاولات غلط من نفس الشبكة بيتقفل 15 دقيقة.
- حد أقصى 5 رسائل في الساعة و20 في اليوم لكل زائر، و300 يوميًا للموقع كله، وحقل فخ للبوتات.
- الـ Worker يقبل الطلبات من `https://qafost.github.io` بس (`ALLOWED_ORIGINS` في `worker/wrangler.jsonc`). لو ربطت دومين خاص ضيفه هناك.

## الرجوع في تعديل

كل نشر عبارة عن commit في الريبو. تقدر ترجع لأي نسخة من صفحة الـ commits على GitHub.
