/* Free website audit tool. Calls Google PageSpeed Insights (no key) and renders
   a plain-Arabic report, then offers to send it to the site owner (worker inbox + WhatsApp). */
(() => {
'use strict';
const WORKER = '__WORKER_URL__';
const WA = '__WA_NUMBER__';
const PSI_KEY = '__PSI_KEY__';
const $ = (s) => document.querySelector(s);

// ---- audit-id -> plain Arabic title + fix. Ordered by business impact.
const KNOWN = [
  ['is-on-https', { t: 'الموقع مش شغال بـ HTTPS', f: 'الموقع لازم يفتح بقفل أمان (https). أغلب الاستضافات بتديك شهادة SSL مجانية، فعّلها وحوّل كل الروابط لها.' }],
  ['document-title', { t: 'مفيش عنوان واضح للصفحة', f: 'كل صفحة محتاجة عنوان <title> بيعبّر عنها. العنوان ده اللي بيظهر في نتائج جوجل.' }],
  ['meta-description', { t: 'مفيش وصف لمحركات البحث', f: 'ضيف وصف meta description قصير لكل صفحة. ده النص اللي بيظهر تحت اسم موقعك في جوجل وبيعرف الناس يدوسوا عليك.' }],
  ['viewport', { t: 'الموقع مش مظبوط للموبايل', f: 'ضيف وسم viewport في رأس الصفحة عشان الموقع يتجاوب مع شاشة الموبايل بدل ما يظهر مصغّر.' }],
  ['largest-contentful-paint', { t: 'أكبر عنصر في الصفحة بيحمل ببطء', f: 'الصورة أو العنوان الرئيسي بياخد وقت طويل يظهر. صغّر حجم الصور وحوّلها لصيغة WebP واستخدم تحميل كسول للصور اللي تحت.' }],
  ['first-contentful-paint', { t: 'أول محتوى بيظهر متأخر', f: 'الزائر بيفضل شايف شاشة فاضية فترة طويلة. قلل ملفات CSS وJavaScript اللي بتمنع الظهور وحمّل الخطوط بشكل أسرع.' }],
  ['speed-index', { t: 'الصفحة بتترسم ببطء', f: 'محتوى الصفحة بيظهر على مراحل بطيئة. قلل الجافا سكربت الثقيلة وخلّي العناصر المهمة تظهر الأول.' }],
  ['total-blocking-time', { t: 'الصفحة بتتهنج أثناء التحميل', f: 'فيه أكواد جافا سكربت بتشغل المتصفح وقت طويل فالصفحة مش بتستجيب. قسم الأكواد وحمّل غير الضروري بعدين.' }],
  ['cumulative-layout-shift', { t: 'الصفحة بتتحرك أثناء التحميل', f: 'العناصر بتنط من مكانها والزائر بيدوس على حاجات غلط. حدد أبعاد الصور والإعلانات مسبقًا في الكود.' }],
  ['interactive', { t: 'الموقع بياخد وقت عشان يستجيب', f: 'الزائر بيدوس وما يحصلش حاجة لثواني. قلل الجافا سكربت وخفف المكتبات.' }],
  ['server-response-time', { t: 'السيرفر بيرد ببطء', f: 'أول رد من السيرفر بطيء. ممكن تحتاج استضافة أسرع أو كاش للصفحات.' }],
  ['render-blocking-resources', { t: 'ملفات بتعطّل ظهور الصفحة', f: 'فيه ملفات CSS/JS لازم تتحمل قبل ما أي حاجة تظهر. انقل غير الضروري منها لآخر الصفحة أو حمّلها بشكل غير متزامن.' }],
  ['uses-text-compression', { t: 'الملفات مش مضغوطة', f: 'تفعيل ضغط Gzip أو Brotli على السيرفر هيقلل حجم الصفحات بشكل كبير.' }],
  ['modern-image-formats', { t: 'صور بصيغ قديمة', f: 'تحويل الصور لـ WebP أو AVIF بيقلل حجمها للنص تقريبًا من غير ما الجودة تتأثر.' }],
  ['uses-optimized-images', { t: 'صور محتاجة ضغط', f: 'اضغط الصور قبل الرفع. صور كبيرة بتاخد باقة النت من الزائر وبتبطئ الموقع.' }],
  ['uses-responsive-images', { t: 'صور أكبر من اللازم للموبايل', f: 'الموقع بيحمل صور بحجم الشاشات الكبيرة على الموبايل. استخدم srcset عشان كل جهاز ياخد الحجم المناسب.' }],
  ['offscreen-images', { t: 'صور بتتحمل قبل ما الزائر يوصلها', f: 'فعّل التحميل الكسول (lazy loading) للصور اللي تحت عشان تتحمل بس لما الزائر ينزل لها.' }],
  ['unminified-css', { t: 'ملفات CSS مش مضغوطة', f: 'ضغط ملفات CSS (إزالة المسافات والتعليقات) بيقلل حجمها ويسرّع التحميل.' }],
  ['unminified-javascript', { t: 'ملفات JavaScript مش مضغوطة', f: 'ضغط ملفات الجافا سكربت بيقلل حجمها ويسرّع الموقع.' }],
  ['unused-css-rules', { t: 'أكواد CSS مش بتتستخدم', f: 'فيه تنسيقات محملة ومش مستخدمة في الصفحة. حذفها بيقلل حجم الملفات.' }],
  ['unused-javascript', { t: 'أكواد JavaScript مش بتتستخدم', f: 'فيه مكتبات أو أكواد بتتحمل من غير فايدة. شيلها أو حمّلها وقت الحاجة بس.' }],
  ['uses-long-cache-ttl', { t: 'الملفات مش بتتخزن في المتصفح', f: 'ظبط الكاش يخلّي الزائر لما يرجع للموقع يفتح في ثانية، لأن الملفات بتفضل محفوظة عنده.' }],
  ['total-byte-weight', { t: 'حجم الصفحة كبير', f: 'الصفحة بتنزّل ميجا كتير. قلل الصور والفيديوهات والمكتبات الزيادة.' }],
  ['redirects', { t: 'فيه تحويلات زيادة', f: 'الرابط بيحوّل لرابط تاني قبل ما يفتح، وده بيضيف وقت. استخدم الرابط النهائي على طول.' }],
  ['uses-rel-preconnect', { t: 'الاتصال بالخدمات الخارجية بطيء', f: 'ضيف preconnect للخدمات الخارجية (زي خطوط جوجل) عشان المتصفح يجهز الاتصال بدري.' }],
  ['third-party-summary', { t: 'خدمات خارجية بتبطئ الموقع', f: 'سكربتات خارجية (إعلانات، تتبع، شات) بتاخد وقت. شيل اللي ملوش لازمة أو أخّر تحميلها.' }],
  ['bootup-time', { t: 'الجافا سكربت بتجهز ببطء', f: 'المتصفح بياخد وقت في تشغيل الأكواد. قلل حجم الجافا سكربت.' }],
  ['mainthread-work-breakdown', { t: 'المتصفح مشغول بمهام تقيلة', f: 'فيه مهام بتمنع المتصفح من الاستجابة. تقليل الأكواد والتأثيرات الثقيلة بيساعد.' }],
  ['font-size', { t: 'خط صغير على الموبايل', f: 'فيه نصوص صغيرة صعبة القراءة على الموبايل. خلي الأساسي 16 بكسل على الأقل.' }],
  ['tap-targets', { t: 'أزرار صغيرة أو قريبة من بعض', f: 'فيه أزرار أو لينكات صعبة الدوس بالصباع. كبّرها وباعد بينها.' }],
  ['color-contrast', { t: 'ألوان النص صعبة القراءة', f: 'فيه نصوص لونها قريب من الخلفية. زوّد التباين عشان الناس تقرا بسهولة.' }],
  ['image-alt', { t: 'صور من غير وصف بديل', f: 'كل صورة محتاجة نص بديل (alt) بيوصفها. ده مهم للسيو وللمكفوفين.' }],
  ['button-name', { t: 'أزرار من غير اسم', f: 'فيه أزرار مش واضح بتعمل إيه لقارئات الشاشة. ضيف نص أو وصف لكل زر.' }],
  ['label', { t: 'حقول إدخال من غير تسمية', f: 'كل حقل في الفورم محتاج label واضح، وده بيسهّل على الزائر وعلى قارئات الشاشة.' }],
  ['link-text', { t: 'لينكات نصها مش واضح', f: 'لينكات زي "اضغط هنا" مش بتقول بتودي فين. اكتب وصف واضح للينك.' }],
  ['crawlable-anchors', { t: 'لينكات جوجل مش قادر يتبعها', f: 'بعض اللينكات مش بالشكل الصحيح فمحركات البحث مش بتتبعها. استخدم روابط <a href> عادية.' }],
  ['is-crawlable', { t: 'الموقع ممنوع من الظهور في جوجل', f: 'فيه إعداد بيمنع محركات البحث من أرشفة الموقع. راجع ملف robots.txt ووسوم noindex.' }],
  ['uses-passive-event-listeners', { t: 'تحسين استجابة التمرير', f: 'تعديل بسيط في أكواد اللمس والتمرير (passive listeners) بيخلي السكرول أنعم.' }],
  ['no-document-write', { t: 'كود قديم بيبطئ التحميل', f: 'فيه استخدام لـ document.write وده بيبطئ الصفحة. لازم يتشال ويتبدل بطريقة حديثة.' }],
];

// ---- worker audit check-id -> plain Arabic text (server fetches the site, no Google quota)
const WCHECK = [
  ['https', { t: 'الموقع مش شغال بـ HTTPS', f: 'الموقع لازم يفتح بقفل أمان (https). أغلب الاستضافات بتدي شهادة SSL مجانية، فعّلها وحوّل كل الروابط لها.' }],
  ['title', { t: 'مفيش عنوان واضح للصفحة', f: 'كل صفحة محتاجة عنوان <title> بيعبّر عنها. العنوان ده اللي بيظهر في نتائج جوجل.' }],
  ['description', { t: 'مفيش وصف لمحركات البحث', f: 'ضيف وصف meta description قصير. ده النص اللي بيظهر تحت اسم موقعك في جوجل وبيشجع الناس تدوس عليه.' }],
  ['viewport', { t: 'الموقع مش مظبوط للموبايل', f: 'ضيف وسم viewport في رأس الصفحة عشان الموقع يتجاوب مع شاشة الموبايل بدل ما يظهر مصغّر.' }],
  ['og', { t: 'الرابط بيظهر فاضي لما يتشارك', f: 'ضيف وسوم Open Graph (عنوان ووصف وصورة) عشان لينك موقعك يطلع بشكل شيك لما يتبعت على واتساب أو السوشيال.' }],
  ['lang', { t: 'لغة الصفحة مش محددة', f: 'ضيف lang="ar" في وسم html. ده بيساعد جوجل وقارئات الشاشة يفهموا لغة موقعك.' }],
  ['charset', { t: 'ترميز الصفحة مش محدد', f: 'ضيف <meta charset="utf-8"> أول حاجة في head عشان الحروف العربية متتكسرش.' }],
  ['compressed', { t: 'الملفات مش مضغوطة', f: 'تفعيل ضغط Gzip أو Brotli على السيرفر هيقلل حجم الصفحات بشكل كبير من غير أي تغيير في المحتوى.' }],
  ['fewScripts', { t: 'ملفات جافا سكربت كتير', f: 'كل ملف JS بيضيف وقت تحميل. دمج الملفات وشيل المكتبات اللي مش بتستخدمها.' }],
  ['fewCss', { t: 'ملفات تنسيق كتير', f: 'كل ملف CSS بيضيف وقت تحميل. دمجهم في ملف واحد أو اتنين.' }],
];
const WGROUP = [
  [['fastServer', 'okServer'], (f) => ({ t: 'السيرفر بيرد ببطء', f: 'أول رد من السيرفر بطيء. ممكن تحتاج استضافة أسرع أو كاش للصفحات.', v: f.ttfb >= 1000 ? (f.ttfb / 1000).toFixed(1) + ' ثانية' : f.ttfb + ' مللي ثانية' })],
  [['lightPage', 'okPage'], (f) => ({ t: 'حجم الصفحة كبير', f: 'الصفحة بتنزّل بيانات كتير. اضغط الصور وحوّلها لـ WebP وقلل الملفات والمكتبات.', v: f.bytes >= 1048576 ? (f.bytes / 1048576).toFixed(1) + ' ميجا' : Math.round(f.bytes / 1024) + ' كيلو' })],
  [['imgsAlt', 'someAlt'], (f) => ({ t: 'صور من غير وصف بديل', f: 'كل صورة محتاجة نص بديل (alt) بيوصفها. ده مهم للسيو وللمكفوفين.', v: f.noAlt + ' من ' + f.imgs + ' صورة' })],
  [['lazyImgs'], () => ({ t: 'صور بتتحمل قبل ما الزائر يوصلها', f: 'فعّل التحميل الكسول (loading="lazy") للصور اللي تحت عشان تتحمل بس لما الزائر ينزل لها.' })],
];
function buildWorkerIssues(j) {
  const failed = new Set(j.failed || []);
  const out = [];
  for (const [id, ar] of WCHECK) if (failed.has(id)) out.push({ t: ar.t, f: ar.f, v: '' });
  for (const [ids, fn] of WGROUP) if (ids.some((id) => failed.has(id))) out.push(fn(j.facts || {}));
  return out.slice(0, 5);
}

const CAT_LABELS = [['performance', 'السرعة'], ['seo', 'السيو'], ['accessibility', 'سهولة الاستخدام'], ['best-practices', 'أفضل الممارسات']];
const statusEl = $('#status');
const resultEl = $('#result');
let lastReport = null;

function normalizeUrl(v) {
  v = String(v || '').trim();
  if (!v) return '';
  if (!/^https?:\/\//i.test(v)) v = 'https://' + v;
  try { const u = new URL(v); if (!u.hostname.includes('.')) return ''; return u.href; } catch (_) { return ''; }
}

function setStatus(html) { statusEl.hidden = !html; statusEl.innerHTML = html || ''; }
function loading() { setStatus('<span class="spin"></span>جاري فحص الموقع... الخطوة دي بتاخد حوالي ٢٠ ثانية، متقفلش الصفحة.'); }
function fail(msg) { setStatus('<p class="err">' + msg + '</p><p class="mini">لو المشكلة مستمرة، ابعت رابط موقعك لمحمد على واتساب وهو يفحصهولك.</p>'); }

function gauge(score) {
  const r = 30, c = 2 * Math.PI * r, off = c * (1 - score / 100);
  const cls = score >= 90 ? 'good' : score >= 50 ? 'mid' : 'bad';
  return '<svg class="g" viewBox="0 0 74 74" aria-hidden="true"><circle class="tr" cx="37" cy="37" r="' + r + '"/>' +
    '<circle class="vl ' + cls + '" cx="37" cy="37" r="' + r + '" stroke-dasharray="' + c.toFixed(1) + '" stroke-dashoffset="' + off.toFixed(1) + '"/>' +
    '<text x="37" y="44" text-anchor="middle">' + score + '</text></svg>';
}

function pickIssues(audits) {
  const out = [];
  for (const [id, ar] of KNOWN) {
    const a = audits[id];
    if (a && a.score !== null && a.score !== undefined && a.score < 0.9) {
      out.push({ t: ar.t, f: ar.f, v: String(a.displayValue || '') });
      if (out.length >= 5) break;
    }
  }
  if (out.length < 5) {
    const extra = Object.values(audits)
      .filter((a) => a && a.score !== null && a.score !== undefined && a.score < 0.9 && a.title && !KNOWN.some(([id]) => audits[id] === a))
      .sort((x, y) => x.score - y.score);
    for (const a of extra) {
      if (out.length >= 5) break;
      out.push({ t: String(a.title), f: String(a.description || '').replace(/\[[^\]]*\]\([^)]*\)/g, '').slice(0, 300), v: String(a.displayValue || '') });
    }
  }
  return out;
}

async function runAudit(target) {
  if (PSI_KEY) {
    const api = 'https://www.googleapis.com/pagespeedonline/v5/runPagespeed?key=' + PSI_KEY + '&url=' + encodeURIComponent(target) +
      '&strategy=mobile&category=performance&category=seo&category=accessibility&category=best-practices';
    let r;
    try { r = await fetch(api); } catch (_) { throw new Error('network'); }
    if (r.status === 429) throw new Error('quota');
    let j;
    try { j = await r.json(); } catch (_) { throw new Error('bad'); }
    if (j.error) {
      const m = String(j.error.message || '');
      if (/not reachable|unable to resolve|DNS|fetch/i.test(m)) throw new Error('down');
      if (/quota/i.test(m)) throw new Error('quota');
      throw new Error('bad');
    }
    const lhr = j.lighthouseResult;
    const cats = lhr.categories || {};
    return {
      scores: CAT_LABELS.map(([k, label]) => ({ label, score: Math.round(((cats[k] || {}).score ?? 0) * 100) })),
      issues: pickIssues(lhr.audits || {}),
    };
  }
  if (!WORKER) throw new Error('noworker');
  let r;
  try { r = await fetch(WORKER + '/api/audit?url=' + encodeURIComponent(target)); } catch (_) { throw new Error('network'); }
  if (r.status === 429) throw new Error('quota');
  if (r.status === 404) throw new Error('oldworker');
  let j;
  try { j = await r.json(); } catch (_) { throw new Error('bad'); }
  if (j.error === 'down') throw new Error('down');
  if (!j.ok) throw new Error('bad');
  return {
    scores: CAT_LABELS.map(([k, label]) => ({ label, score: j.scores[k === 'best-practices' ? 'best' : k] ?? 0 })),
    issues: buildWorkerIssues(j),
  };
}

function render(result, target) {
  const scores = result.scores;
  const issues = result.issues;
  lastReport = { url: target, scores, issues, at: new Date() };

  $('#scores').innerHTML = scores.map((s) =>
    '<div class="score">' + gauge(s.score) + '<span>' + s.label + '</span></div>').join('');
  const perf = scores[0].score;
  $('#verdict').textContent = perf >= 90 ? 'موقعك سريع، شغل كويس. باقي التفاصيل تحت.' :
    perf >= 50 ? 'موقعك وسط، فيه نقاط لو اتظبطت هيكون أسرع وأوضح لجوجل.' :
    'موقعك بطيء على الموبايل، وده بيضيّع عليك زوار وترتيب في جوجل.';
  $('#issues').innerHTML = issues.length
    ? issues.map((i) => '<div class="issue"><b>' + i.t + '</b>' + (i.v ? '<span class="val" dir="ltr">' + i.v + '</span>' : '') + '<p>' + i.f + '</p></div>').join('')
    : '<div class="ok-box"><b>مفيش مشاكل واضحة.</b><p class="mini">موقعك عدى كل الفحوصات الأساسية.</p></div>';
  resultEl.hidden = false;
  resultEl.scrollIntoView({ behavior: 'smooth', block: 'start' });

  const waText = encodeURIComponent(reportText(lastReport));
  if (WA) $('#wa').href = 'https://wa.me/' + WA + '?text=' + waText;
  else $('#wa').hidden = true;
  if (!WORKER) $('#send').hidden = true;
}

function reportText(rep) {
  const lines = ['تقرير فحص موقع من أداة ' + location.host, 'الموقع: ' + rep.url, ''];
  lines.push(rep.scores.map((s) => s.label + ': ' + s.score + '/100').join(' | '));
  if (rep.issues.length) {
    lines.push('', 'أهم المشاكل:');
    rep.issues.forEach((i, n) => lines.push((n + 1) + '. ' + i.t + (i.v ? ' (' + i.v + ')' : '')));
  }
  return lines.join('\n');
}

function vid() {
  try {
    let v = localStorage.getItem('audit-vid');
    if (!v) { v = 'v' + Math.random().toString(36).slice(2) + Date.now().toString(36); localStorage.setItem('audit-vid', v); }
    return v;
  } catch (_) { return 'v' + Math.random().toString(36).slice(2) + Date.now().toString(36); }
}

$('#f').addEventListener('submit', async (e) => {
  e.preventDefault();
  const target = normalizeUrl($('#u').value);
  if (!target) { fail('اكتب رابط صحيح الأول، مثال: https://example.com'); return; }
  $('#go').disabled = true; resultEl.hidden = true; loading();
  try {
    const lhr = await runAudit(target);
    setStatus('');
    render(lhr, target);
  } catch (err) {
    const m = err && err.message;
    fail(m === 'quota' ? 'فيه ضغط على الأداة دلوقتي. جرّب تاني بعد دقيقة.' :
      m === 'down' ? 'مقدرتش أوصل للموقع ده. اتأكد إن الرابط صحيح والموقع شغال.' :
      (m === 'oldworker' || m === 'noworker') ? 'الأداة محتاجة تحديث بسيط من محمد. ابعتله موقعك على واتساب وهو يفحصهولك بنفسه.' :
      'حصلت مشكلة أثناء الفحص. جرّب تاني.');
  }
  $('#go').disabled = false;
});

$('#send').addEventListener('click', async () => {
  if (!lastReport || !WORKER) return;
  const btn = $('#send'); const msg = $('#sendmsg');
  btn.disabled = true; msg.textContent = 'جاري الإرسال...'; msg.classList.remove('ok');
  try {
    const r = await fetch(WORKER + '/api/message', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ vid: vid(), name: $('#cname').value.trim() || 'زائر من أداة الفحص', contact: $('#ccontact').value.trim(), message: reportText(lastReport) }),
    });
    if (!r.ok) throw new Error(String(r.status));
    msg.textContent = 'وصل التقرير لمحمد. هيرد عليك قريب إن شاء الله.'; msg.classList.add('ok');
  } catch (_) {
    msg.textContent = 'تعذّر الإرسال. استخدم زر واتساب بدلًا منه.';
  }
  btn.disabled = false;
});
})();
