(() => {
'use strict';
const REPO = 'qafost/portfolio-mohammed';
const BRANCH = 'main';
const CONTENT_PATH = 'content/content.json';
const API = 'https://api.github.com';
const $ = (s, c = document) => c.querySelector(s);
const el = (tag, props = {}, ...kids) => {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (k === 'class') n.className = v;
    else if (k === 'text') n.textContent = v;
    else if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
    else if (v === true) n.setAttribute(k, '');
    else if (v !== false && v != null) n.setAttribute(k, v);
  }
  for (const k of kids.flat()) if (k != null && k !== false) n.append(k.nodeType ? k : document.createTextNode(String(k)));
  return n;
};

// ---------------- secrets (one GitHub token, used for the site AND the inbox) ----------------
// "Remember this device" (default on): the token lives in this browser's localStorage until the user taps logout.
// Off: it lives in sessionStorage (this tab only). Never in the repo, never logged, never sent anywhere except api.github.com and the inbox Worker.
const S = { gh: '' };
const TKEY = 'adm.tok'; const REMEMBER_KEY = 'adm.remember';
const b64 = (u8) => { let s = ''; u8.forEach((b) => { s += String.fromCharCode(b); }); return btoa(s); };
const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const wantRemember = () => { try { return localStorage.getItem(REMEMBER_KEY) !== '0'; } catch (_) { return true; } };
function saveToken(remember) {
  try {
    sessionStorage.removeItem(TKEY); localStorage.removeItem(TKEY);
    if (!S.gh) return;
    localStorage.setItem(REMEMBER_KEY, remember ? '1' : '0');
    (remember ? localStorage : sessionStorage).setItem(TKEY, S.gh);
  } catch (_) { /* storage blocked */ }
}
function loadToken() {
  try {
    // clean up keys from older versions
    sessionStorage.removeItem('adm.sess'); sessionStorage.removeItem('adm.sec'); localStorage.removeItem('adm.enc');
    S.gh = localStorage.getItem(TKEY) || sessionStorage.getItem(TKEY) || '';
  } catch (_) { S.gh = ''; }
  return !!S.gh;
}
function forget() { try { sessionStorage.removeItem(TKEY); localStorage.removeItem(TKEY); sessionStorage.removeItem('adm.sess'); } catch (_) {} S.gh = ''; }
const looksGh = (t) => /^(github_pat_|ghp_|gho_|ghu_|ghs_)/.test(t);
const HINT_GH = 'اعمل توكن جديد من GitHub وادخل بيه (بيبدأ بـ github_pat_).';

// ---------------- GitHub API ----------------
async function gh(path, opts = {}) {
  const res = await fetch(API + path, {
    ...opts,
    headers: { Authorization: `Bearer ${S.gh}`, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28', ...(opts.body ? { 'Content-Type': 'application/json' } : {}), ...(opts.headers || {}) },
    cache: 'no-store',
  });
  if (!res.ok) { const t = await res.text().catch(() => ''); const e = new Error(`GitHub ${res.status}`); e.status = res.status; e.detail = t.slice(0, 200); throw e; }
  return res.status === 204 ? null : res.json();
}
const utf8ToB64 = (s) => b64(new TextEncoder().encode(s));
const b64ToUtf8 = (s) => new TextDecoder().decode(unb64(s.replace(/\n/g, '')));

// ---------------- state ----------------
let content = null; let original = ''; const files = new Map(); // path -> {blob, url}
let tab = (['home','content','projects','theme','images','inbox','clients','publish'].includes(location.hash.slice(1)) ? location.hash.slice(1) : 'home'); let unread = 0; let threads = [];
const dirty = () => JSON.stringify(content) !== original || files.size > 0;
const getp = (o, p) => p.split('.').reduce((a, k) => (a == null ? a : a[k]), o);
const setp = (o, p, v) => { const ks = p.split('.'); let d = o; for (const k of ks.slice(0, -1)) d = d[k] = d[k] || {}; d[ks[ks.length - 1]] = v; };

const DEF = {
  light: { bg: '#f4f1ea', bg2: '#ebe7dd', text: '#161815', muted: '#5d6159', accent: '#2c5a45', onAccent: '#f4f1ea' },
  dark: { bg: '#121311', bg2: '#1a1c19', text: '#efede6', muted: '#a3a69d', accent: '#a6d6bb', onAccent: '#0f1a14' },
};
const COLOR_LABELS = { bg: 'خلفية الصفحة', bg2: 'خلفية ثانوية', text: 'لون النص', muted: 'نص خافت', accent: 'اللون الأساسي', onAccent: 'نص فوق الأساسي' };
const FONTS = ['Alexandria', 'Cairo', 'Tajawal', 'Almarai', 'IBM Plex Sans Arabic', 'Noto Kufi Arabic'];

const SCHEMA = [
  ['الهوية والشعار', [['brand.name', 'الاسم'], ['brand.role', 'المسمى / الوظيفة'], ['brand.nameEn', 'الاسم بالإنجليزي'], ['images.logoAlt', 'وصف الشعار'], ['images.portraitAlt', 'وصف الصورة الشخصية']]],
  ['الصفحة الرئيسية', [['hero.line1', 'العنوان: سطر 1'], ['hero.line2', 'العنوان: سطر 2 (بالأخضر)'], ['hero.line3', 'العنوان: سطر 3'], ['hero.description', 'الوصف', 'area'], ['hero.projectsBtn', 'زر الأعمال'], ['hero.contactBtn', 'زر التواصل (يظهر في أكتر من مكان)']]],
  ['متاح للعمل', [['availability.enabled', 'إظهار شارة "متاح للعمل"', 'bool'], ['availability.short', 'النص القصير'], ['availability.long', 'النص الطويل (قسم التواصل)']]],
  ['عني', [['about.eyebrow', 'عنوان صغير'], ['about.title1', 'العنوان: الجزء 1'], ['about.title2', 'العنوان: الجزء 2 (خافت)'], ['about.lead', 'الجملة الأولى', 'area'], ['about.copy', 'النص', 'area'], ['about.link', 'نص الرابط'], ['about.stat1', 'إحصائية 1 (الرقم تلقائي)'], ['about.stat2', 'إحصائية 2 (الرقم تلقائي)'], ['about.stat3', 'إحصائية 3']]],
  ['الصور بين الأقسام', [['bands.eyebrow', 'عنوان صغير'], ['bands.quote1', 'العبارة الأولى', 'area'], ['bands.quote2', 'العبارة الثانية', 'area']]],
  ['الأدوات', [['skills.eyebrow', 'عنوان صغير'], ['skills.title1', 'العنوان: الجزء 1'], ['skills.title2', 'العنوان: الجزء 2'], ['skills.side', 'نص جانبي', 'area'], ['skills.note', 'ملاحظة أسفل الأدوات']]],
  ['الخدمات', [['services.enabled', 'إظهار قسم الخدمات', 'bool'], ['services.eyebrow', 'عنوان صغير'], ['services.title1', 'العنوان: الجزء 1'], ['services.title2', 'العنوان: الجزء 2 (خافت)'], ['services.side', 'نص جانبي', 'area'], ['services.priceLabel', 'كلمة السعر'], ['services.priceOnRequest', 'السعر الافتراضي (لو السعر فاضي)'], ['services.cta', 'نص الرابط في كل خدمة']]],
  ['عناوين قسم المشاريع', [['projects.eyebrow', 'عنوان صغير'], ['projects.title1', 'العنوان: الجزء 1'], ['projects.title2', 'العنوان: الجزء 2'], ['projects.counterLabel', 'كلمة العدّاد'], ['projects.allLabel', 'زر "الكل"'], ['projects.nextEyebrow', 'بطاقة "مشروعك القادم": صغير'], ['projects.nextTitle', 'بطاقة "مشروعك القادم": عنوان'], ['projects.siteLabel', 'زر الموقع'], ['projects.codeLabel', 'زر الكود'], ['projects.projectWord', 'كلمة "مشروع"']]],
  ['التواصل', [['contact.email', 'البريد الإلكتروني', 'email'], ['contact.whatsapp', 'رقم واتساب (أرقام فقط مع كود الدولة، مثال 2010xxxxxxx)', 'tel'], ['contact.whatsappLabel', 'نص زر واتساب'], ['contact.eyebrow', 'عنوان صغير'], ['contact.title1', 'العنوان: الجزء 1'], ['contact.title2', 'العنوان: الجزء 2'], ['contact.text', 'النص', 'area'], ['contact.labelName', 'حقل الاسم'], ['contact.phName', 'مثال الاسم'], ['contact.labelEmail', 'حقل البريد'], ['contact.labelMessage', 'حقل الرسالة'], ['contact.phMessage', 'مثال الرسالة'], ['contact.submit', 'زر الإرسال'], ['contact.hint', 'ملاحظة تحت الزر (بدون صندوق الرسائل)'], ['contact.hintWorker', 'ملاحظة تحت الزر (مع صندوق الرسائل)'], ['contact.okMsg', 'رسالة النجاح'], ['contact.errMsg', 'رسالة الخطأ']]],
  ['الإصدار والمدونة', [['site.version', 'رقم الإصدار (يظهر فوق في الموقع، مثال 3.2.4)'], ['blog.enabled', 'إظهار المدونة', 'bool'], ['blog.title', 'عنوان المدونة'], ['blog.empty', 'نص لما مفيش مقالات', 'area']]],
  ['الفوتر والروابط', [['footer.tagline', 'سطر الفوتر'], ['social.github', 'رابط GitHub', 'url'], ['social.linkedin', 'رابط LinkedIn', 'url']]],
  ['الشات في الموقع', [['chat.enabled', 'إظهار زر الشات في الموقع (يعمل بعد ربط صندوق الرسائل)', 'bool'], ['chat.title', 'عنوان الشات'], ['chat.sub', 'سطر تحت العنوان'], ['chat.placeholder', 'نص خانة الكتابة'], ['chat.send', 'زر الإرسال'], ['chat.nameLabel', 'حقل اسم الزائر'], ['chat.error', 'رسالة الخطأ']]],
  ['أداة فحص المواقع', [['audit.enabled', 'إظهار أداة الفحص المجانية في الموقع', 'bool'], ['nav.audit', 'اسمها في قائمة الموقع'], ['audit.tabLabel', 'اسمها في شريط الموبايل'], ['audit.eyebrow', 'عنوان صغير'], ['audit.title1', 'العنوان: الجزء 1'], ['audit.title2', 'العنوان: الجزء 2 (خافت)'], ['audit.lead', 'الوصف', 'area'], ['audit.button', 'نص الزر'], ['audit.psiKey', 'مفتاح PageSpeed API (اختياري: مجاني من Google Cloud، بيخلي النتائج أدق وأغنى)']]],
  ['محركات البحث (SEO)', [['seo.title', 'عنوان الصفحة'], ['seo.description', 'الوصف', 'area'], ['seo.ogDescription', 'وصف المشاركة', 'area'], ['seo.siteName', 'اسم الموقع']]],
];

// ---------------- helpers UI ----------------
function toast(node, text, ok) { node.textContent = text; node.classList.toggle('ok', !!ok); if (node.id === 'pub-msg') { lastPub = lastPub || {}; lastPub.msg = text; lastPub.ok = !!ok; } }
function field(label, value, onInput, type = 'text') {
  const id = 'f' + Math.random().toString(36).slice(2, 8);
  if (type === 'bool') {
    const cb = el('input', { type: 'checkbox', id }); cb.checked = !!value; cb.addEventListener('change', () => onInput(cb.checked));
    return el('div', { class: 'row', style: 'margin-top:12px' }, cb, el('label', { for: id, style: 'margin:0;color:inherit' }, label));
  }
  const inp = type === 'area' ? el('textarea', { id }) : el('input', { id, type: type === 'text' ? 'text' : type, ...(type === 'url' || type === 'email' || type === 'tel' ? { dir: 'ltr' } : {}) });
  inp.value = value ?? '';
  inp.addEventListener('input', () => { onInput(inp.value); refreshBar(); });
  return el('div', {}, el('label', { for: id }, label), inp);
}

// ---------------- image processing ----------------
async function processImage(file, maxW, quality = 0.86) {
  const bmp = await createImageBitmap(file);
  const scale = Math.min(1, maxW / bmp.width);
  const w = Math.round(bmp.width * scale), h = Math.round(bmp.height * scale);
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  cv.getContext('2d').drawImage(bmp, 0, 0, w, h);
  let blob = await new Promise((r) => cv.toBlob(r, 'image/webp', quality));
  let ext = 'webp';
  if (!blob || blob.type !== 'image/webp') { blob = await new Promise((r) => cv.toBlob(r, 'image/jpeg', quality)); ext = 'jpg'; }
  return { blob, ext, w, h };
}
function stage(blob, dir, ext) {
  const path = `Client/assets/${dir}/u-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}.${ext}`;
  const url = URL.createObjectURL(blob);
  files.set(path, { blob, url });
  return { path, rel: path.replace(/^Client\//, ''), url };
}
const previewSrc = (rel) => { const f = files.get('Client/' + rel); return f ? f.url : '../' + rel; };
function fileInput(label, onFile) {
  const inp = el('input', { type: 'file', accept: 'image/*', hidden: true });
  const btn = el('button', { class: 'btn sm', type: 'button', onclick: () => inp.click() }, label);
  inp.addEventListener('change', async () => { if (inp.files[0]) { btn.disabled = true; try { await onFile(inp.files[0]); } catch (e) { alert('تعذّر قراءة الصورة'); } btn.disabled = false; inp.value = ''; } });
  return el('span', {}, btn, inp);
}

// ---------------- views ----------------
function viewHome() {
  const root = el('div');
  const shown = (content.projects.items || []).filter((p) => p.visible !== false).length;
  root.append(el('div', { class: 'hero-card' }, el('h2', { text: `أهلًا ${content.brand?.name || ''}` }),
    el('p', { text: dirty() ? 'عندك تعديلات لسه ما اتنشرتش.' : 'كل حاجة منشورة ومحدّثة.' }),
    el('div', { class: 'row' }, el('button', { class: 'btn sm primary', type: 'button', onclick: () => go('publish') }, dirty() ? 'نشر التعديلات' : 'صفحة النشر'),
      el('a', { class: 'btn sm', href: '../', target: '_blank', rel: 'noopener', text: 'افتح الموقع' }))));
  const stat = (n, l, t) => el('button', { class: 'stat', type: 'button', onclick: () => go(t) }, el('b', { text: String(n) }), el('span', { text: l }));
  root.append(el('div', { class: 'stats' }, stat(shown, 'مشروع ظاهر', 'projects'), stat(wUrl() ? unread : '-', 'رسالة جديدة', 'inbox'), stat(content.skills?.items?.length || 0, 'أداة', 'content')));
  const q = (k, label, to) => el('button', { type: 'button', onclick: () => go(to || k) }, el('i', {}, svgIcon(k)), label);
  root.append(el('div', { class: 'quick' }, q('content', 'تعديل النصوص'), q('projects', 'المشاريع'), q('theme', 'الألوان والخط'), q('images', 'الصور'), q('clients', 'العملاء'), q('cleaner', 'تنضيف صورة منتج', 'images')));
  return root;
}
function doLogout() { if (!dirty() || confirm('فيه تعديلات غير منشورة. تسجيل الخروج؟ (هيتمسح التوكن من الجهاز ده)')) { forget(); location.reload(); } }
function go(k) { tab = k; sheetOpen = false; render(); window.scrollTo(0, 0); }
function viewContent() {
  const root = el('div');
  SCHEMA.forEach(([title, fields], i) => {
    const body = el('div', { class: 'body' }, fields.map(([p, label, type]) => field(label, getp(content, p), (v) => setp(content, p, v), type)));
    if (title === 'الأدوات') body.append(skillsEditor());
    if (title === 'عناوين قسم المشاريع') body.append(filtersEditor());
    if (title === 'الخدمات') body.append(servicesEditor());
    root.append(el('details', { class: 'group', ...(i === 0 ? { open: true } : {}) }, el('summary', { text: title }), body));
  });
  return root;
}
function skillsEditor() {
  const box = el('div'); const draw = () => {
    box.replaceChildren(el('h3', { style: 'margin-top:16px', text: 'بطاقات الأدوات' }));
    content.skills.items.forEach((s, i) => {
      box.append(el('div', { class: 'card', style: 'max-width:none;padding:12px' },
        field('الاسم', s.name, (v) => { s.name = v; }), field('الوصف', s.desc, (v) => { s.desc = v; }),
        el('div', { class: 'row', style: 'margin-top:8px' },
          el('button', { class: 'btn sm', type: 'button', onclick: () => { move(content.skills.items, i, -1); draw(); refreshBar(); } }, '↑'),
          el('button', { class: 'btn sm', type: 'button', onclick: () => { move(content.skills.items, i, 1); draw(); refreshBar(); } }, '↓'),
          el('button', { class: 'btn sm danger', type: 'button', onclick: () => { if (confirm('حذف هذه الأداة؟')) { content.skills.items.splice(i, 1); draw(); refreshBar(); } } }, 'حذف'))));
    });
    box.append(el('button', { class: 'btn sm', type: 'button', onclick: () => { content.skills.items.push({ icon: 'i-code', name: 'أداة جديدة', desc: 'وصف قصير' }); draw(); refreshBar(); } }, '+ إضافة أداة'));
  }; draw(); return box;
}
function servicesEditor() {
  const box = el('div'); const draw = () => {
    content.services = content.services || {}; content.services.items = content.services.items || [];
    box.replaceChildren(el('h3', { style: 'margin-top:16px', text: 'الخدمات المعروضة' }),
      el('p', { class: 'hint', text: 'كل خدمة بطاقة في الموقع. لو السعر فاضي بتظهر «' + (content.services.priceOnRequest || 'حسب المشروع') + '».' }));
    content.services.items.forEach((sv, i) => {
      box.append(el('div', { class: 'card', style: 'max-width:none;padding:12px' },
        field('اسم الخدمة', sv.name, (v) => { sv.name = v; refreshBar(); }),
        field('الوصف', sv.desc, (v) => { sv.desc = v; refreshBar(); }, 'area'),
        field('السعر أو النطاق (اختياري)', sv.price, (v) => { sv.price = v; refreshBar(); }),
        el('div', { class: 'row', style: 'margin-top:8px' },
          el('button', { class: 'btn sm', type: 'button', 'aria-label': 'فوق', onclick: () => { move(content.services.items, i, -1); draw(); refreshBar(); } }, '↑'),
          el('button', { class: 'btn sm', type: 'button', 'aria-label': 'تحت', onclick: () => { move(content.services.items, i, 1); draw(); refreshBar(); } }, '↓'),
          el('button', { class: 'btn sm danger', type: 'button', onclick: () => { if (confirm('حذف هذه الخدمة؟')) { content.services.items.splice(i, 1); draw(); refreshBar(); } } }, 'حذف'))));
    });
    box.append(el('button', { class: 'btn sm', type: 'button', onclick: () => {
      content.services.items.push({ name: 'خدمة جديدة', desc: 'وصف الخدمة', price: '' });
      draw(); refreshBar();
    } }, '+ إضافة خدمة'));
  }; draw(); return box;
}
function filtersEditor() {
  const box = el('div'); const draw = () => {
    box.replaceChildren(el('h3', { style: 'margin-top:16px', text: 'أزرار التصفية' }), el('p', { class: 'hint', text: 'المفتاح (بالإنجليزي صغير) يُربط بتقنيات كل مشروع.' }));
    content.projects.filters.forEach((f, i) => box.append(el('div', { class: 'row', style: 'margin-bottom:8px' },
      el('input', { value: f.label, 'aria-label': 'الاسم', class: 'grow', oninput: (e) => { f.label = e.target.value; refreshBar(); } }),
      el('input', { value: f.key, dir: 'ltr', 'aria-label': 'المفتاح', style: 'width:90px', oninput: (e) => { f.key = e.target.value.toLowerCase().replace(/[^a-z0-9+_-]/g, ''); refreshBar(); } }),
      el('button', { class: 'btn sm danger', type: 'button', onclick: () => { content.projects.filters.splice(i, 1); draw(); refreshBar(); } }, 'حذف'))));
    box.append(el('button', { class: 'btn sm', type: 'button', onclick: () => { content.projects.filters.push({ key: 'new', label: 'جديد' }); draw(); refreshBar(); } }, '+ إضافة زر'));
  }; draw(); return box;
}
function move(arr, i, d) { const j = i + d; if (j < 0 || j >= arr.length) return; [arr[i], arr[j]] = [arr[j], arr[i]]; }

let openProj = -1;
function viewProjects() {
  const root = el('div'); const draw = () => {
    root.replaceChildren();
    content.projects.items.forEach((p, i) => {
      const head = el('div', { class: 'proj-head' },
        el('div', { class: 'num', text: String(i + 1) }), el('div', { class: 't', text: p.name || 'بدون اسم' }),
        p.visible === false ? el('span', { class: 'hid', text: 'مخفي' }) : null,
        el('button', { class: 'btn sm', type: 'button', 'aria-label': 'فوق', onclick: () => { move(content.projects.items, i, -1); openProj = -1; draw(); refreshBar(); } }, '↑'),
        el('button', { class: 'btn sm', type: 'button', 'aria-label': 'تحت', onclick: () => { move(content.projects.items, i, 1); openProj = -1; draw(); refreshBar(); } }, '↓'),
        el('button', { class: 'btn sm', type: 'button', onclick: () => { openProj = openProj === i ? -1 : i; draw(); } }, openProj === i ? 'إغلاق' : 'تعديل'));
      const card = el('div', { class: 'proj' }, head);
      if (openProj === i) card.append(projectForm(p, i, draw));
      root.append(card);
    });
    root.append(el('button', { class: 'btn primary', type: 'button', onclick: () => {
      content.projects.items.push({ name: 'مشروع جديد', type: 'نوع المشروع', desc: 'وصف المشروع', problem: '', role: '', result: '', tags: [], tech: [], demo: '', github: '', badge: 'لقطة من الموقع المنشور', host: '', shots: [], phone: '', phoneW: 780, phoneH: 1520, visible: true });
      openProj = content.projects.items.length - 1; draw(); refreshBar();
    } }, '+ إضافة مشروع'));
  }; draw(); return root;
}
function projectForm(p, i, redraw) {
  const b = el('div', { class: 'proj-body' });
  const f = (label, key, type) => field(label, p[key], (v) => { p[key] = v; }, type);
  b.append(f('اسم المشروع', 'name'), f('نوع المشروع (سطر صغير)', 'type'), f('الوصف', 'desc', 'area'),
    field('التقنيات المعروضة (افصل بفاصلة)', (p.tags || []).join('، '), (v) => { p.tags = v.split(/[,،]/).map((x) => x.trim()).filter(Boolean); }),
    f('رابط الموقع (اختياري)', 'demo', 'url'), f('رابط الكود على GitHub (اختياري)', 'github', 'url'),
    f('نص شريط المتصفح (اختياري)', 'host'), f('شارة الصورة', 'badge'));
  // تفاصيل صفحة المشروع (/p/<slug>/) — نفس مفاتيح content.json
  b.append(el('h3', { style: 'margin-top:16px', text: 'تفاصيل صفحة المشروع' }),
    el('p', { class: 'hint', text: 'تظهر في صفحة المشروع لوحده. لو سيبتها فاضية الصفحة بتعرض الاسم والوصف والصور بس.' }),
    f('المشكلة', 'problem', 'area'), el('p', { class: 'hint', text: 'مثال: الزوار مش لاقيين المنتجات بسرعة، والموقع بطيء على الموبايل.' }),
    f('اللي عملته', 'role', 'area'), el('p', { class: 'hint', text: 'مثال: رتّبت صفحة المنتجات، ضفت تصفية وبحث، وحسّنت سرعة التحميل.' }),
    f('النتيجة', 'result', 'area'), el('p', { class: 'hint', text: 'مثال: الزائر بيوصل للمنتج في خطوتين بدل خمسة.' }));
  const techs = el('div', { class: 'chips', style: 'margin-top:6px' });
  content.projects.filters.forEach((fl) => {
    const cb = el('input', { type: 'checkbox' }); cb.checked = (p.tech || []).includes(fl.key);
    cb.addEventListener('change', () => { p.tech = (p.tech || []).filter((k) => k !== fl.key); if (cb.checked) p.tech.push(fl.key); refreshBar(); });
    techs.append(el('label', { class: 'chip', style: 'margin:0' }, cb, fl.label));
  });
  b.append(el('label', { text: 'تظهر تحت أي تصفية' }), techs);
  b.append(field('إظهار المشروع في الموقع', p.visible !== false, (v) => { p.visible = v; refreshBar(); }, 'bool'));
  // screenshots
  b.append(el('h3', { style: 'margin-top:16px', text: 'لقطات الشاشة' }));
  [0, 1].forEach((k) => {
    const cur = (p.shots || [])[k];
    b.append(el('div', { class: 'shot' }, cur ? el('img', { src: previewSrc(cur), alt: '' }) : el('img', { alt: '' }),
      el('div', { class: 'grow' }, el('div', { class: 'muted', text: k ? 'لقطة ثانية (اختياري، تتبدل مع الأولى)' : 'لقطة الكمبيوتر الرئيسية' }),
        el('div', { class: 'row' }, fileInput(cur ? 'استبدال' : 'رفع صورة', async (file) => {
          const r = await processImage(file, 1920); const s = stage(r.blob, 'MEDIA', r.ext);
          p.shots = p.shots || []; p.shots[k] = s.rel; p.shots = p.shots.filter(Boolean); redraw(); refreshBar();
        }), cur ? el('button', { class: 'btn sm danger', type: 'button', onclick: () => { p.shots.splice(k, 1); redraw(); refreshBar(); } }, 'إزالة') : null))));
  });
  b.append(el('div', { class: 'shot' }, p.phone ? el('img', { class: 'ph', src: previewSrc(p.phone), alt: '' }) : el('img', { class: 'ph', alt: '' }),
    el('div', { class: 'grow' }, el('div', { class: 'muted', text: 'لقطة الموبايل (اختياري)' }),
      el('div', { class: 'row' }, fileInput(p.phone ? 'استبدال' : 'رفع صورة', async (file) => {
        const r = await processImage(file, 780); const s = stage(r.blob, 'MEDIA', r.ext);
        p.phone = s.rel; p.phoneW = r.w; p.phoneH = r.h; redraw(); refreshBar();
      }), p.phone ? el('button', { class: 'btn sm danger', type: 'button', onclick: () => { p.phone = ''; redraw(); refreshBar(); } }, 'إزالة') : null))));
  b.append(el('div', { class: 'row', style: 'margin-top:14px' }, el('button', { class: 'btn danger', type: 'button', onclick: () => {
    if (confirm(`حذف مشروع "${p.name}" نهائيًا؟`)) { content.projects.items.splice(i, 1); openProj = -1; redraw(); refreshBar(); }
  } }, 'حذف المشروع')));
  return b;
}

let previewMode = 'light';
function viewTheme() {
  const root = el('div');
  const T = content.theme;
  const frame = el('iframe', { class: 'preview', src: '../', title: 'معاينة' });
  const apply = () => {
    const d = frame.contentDocument; if (!d || !d.documentElement) return;
    let st = d.getElementById('live-preview'); if (!st) { st = d.createElement('style'); st.id = 'live-preview'; d.head.append(st); }
    const rule = (m, a) => { const t = T[m]; return `--bg:${t.bg};--bg-2:${t.bg2};--text:${t.text};--muted:${t.muted};--accent:${t.accent};--on-accent:${t.onAccent};--accent-soft:${hexA(t.accent, a)};--line:${hexA(t.text, .13)};`; };
    st.textContent = `:root{--font-ar:'${T.font}',system-ui,sans-serif;${rule('dark', .12)}}:root[data-theme='light']{${rule('light', .09)}}`;
    d.documentElement.dataset.theme = previewMode;
    const fid = 'live-font'; let lk = d.getElementById(fid);
    if (!lk) { lk = d.createElement('link'); lk.id = fid; lk.rel = 'stylesheet'; d.head.append(lk); }
    lk.href = `https://fonts.googleapis.com/css2?family=${T.font.replace(/ /g, '+')}:wght@300;400;500;600&display=swap`;
  };
  frame.addEventListener('load', () => { apply(); });
  const fontSel = el('select', {}, FONTS.map((f) => { const o = el('option', { value: f, text: f }); if (f === T.font) o.selected = true; return o; }));
  fontSel.addEventListener('change', () => { T.font = fontSel.value; apply(); refreshBar(); });
  root.append(el('div', { class: 'card', style: 'max-width:none' }, el('h2', { text: 'الخط' }), fontSel));
  ['light', 'dark'].forEach((m) => {
    const grid = el('div', { class: 'colors' });
    Object.keys(DEF[m]).forEach((k) => {
      const col = el('input', { type: 'color', value: T[m][k] }); const txt = el('input', { type: 'text', value: T[m][k], maxlength: 7, 'aria-label': COLOR_LABELS[k] });
      col.addEventListener('input', () => { T[m][k] = col.value; txt.value = col.value; previewMode = m; modeSel.value = m; apply(); refreshBar(); });
      txt.addEventListener('input', () => { if (/^#[0-9a-fA-F]{6}$/.test(txt.value)) { T[m][k] = txt.value.toLowerCase(); col.value = T[m][k]; previewMode = m; modeSel.value = m; apply(); refreshBar(); } });
      grid.append(el('div', { class: 'c' }, el('span', { text: COLOR_LABELS[k] }), col, txt));
    });
    root.append(el('div', { class: 'card', style: 'max-width:none' }, el('h2', { text: m === 'light' ? 'الوضع النهاري (الافتراضي)' : 'الوضع الليلي' }), grid,
      el('button', { class: 'btn sm ghost', type: 'button', style: 'margin-top:10px', onclick: () => { T[m] = { ...DEF[m] }; draw(); refreshBar(); } }, 'استرجاع الألوان الأصلية')));
  });
  const modeSel = el('select', {}, el('option', { value: 'light', text: 'معاينة نهاري' }), el('option', { value: 'dark', text: 'معاينة ليلي' }));
  modeSel.addEventListener('change', () => { previewMode = modeSel.value; apply(); });
  modeSel.value = previewMode;
  root.append(el('div', { class: 'card', style: 'max-width:none' }, el('h2', { text: 'معاينة مباشرة' }), el('p', { class: 'hint', text: 'الألوان والخط يظهروا هنا فورًا. النصوص تظهر في الموقع بعد النشر.' }), modeSel, el('div', { style: 'height:8px' }), frame));
  const draw = () => render();
  return root;
}
function hexA(h, a) { const n = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)); return `rgba(${n.join(',')},${a})`; }

function viewImages() {
  const root = el('div');
  const block = (title, key, dir, maxW, note) => {
    const cur = getp(content, key);
    return el('div', { class: 'card', style: 'max-width:none' }, el('h2', { text: title }), el('p', { class: 'hint', text: note }),
      el('div', { class: 'shot' }, el('img', { src: previewSrc(cur), alt: '', style: key === 'images.logo' ? 'width:72px;height:72px' : 'width:120px;height:120px' }),
        fileInput('رفع صورة جديدة', async (file) => {
          const r = await processImage(file, maxW, 0.9); const s = stage(r.blob, dir, r.ext); setp(content, key, s.rel);
          if (key === 'images.portrait') { content.images.portraitW = r.w; content.images.portraitH = r.h; }
          if (key === 'images.logo') { /* logo is square-cropped by CSS */ }
          render(); refreshBar();
        })));
  };
  root.append(block('الشعار', 'images.logo', 'IMAGES', 256, 'يظهر في الهيدر والفوتر. يُصغَّر تلقائيًا.'),
    block('الصورة الشخصية', 'images.portrait', 'IMAGES', 1600, 'تُعرض كاملة داخل إطار مدوّر بدون قص.'));
  if (window.CleanerTool) { const ch = el('div'); root.append(ch); window.__contentWorkerUrl = wUrl(); window.__adminToken = S.gh; window.CleanerTool(ch); }
  return root;
}

// ---------------- inbox ----------------
const wUrl = () => String(content?.contact?.workerUrl || '').replace(/\/+$/, '');
async function ib(path, opts = {}) {
  const r = await fetch(wUrl() + path, { ...opts, headers: { Authorization: `Bearer ${S.gh}`, ...(opts.body ? { 'Content-Type': 'application/json' } : {}) }, cache: 'no-store' });
  if (!r.ok) { const e = new Error(String(r.status)); e.status = r.status; throw e; }
  return r.json();
}
async function loadInbox(silent) {
  if (!wUrl() || !S.gh) return;
  try {
    const d = await ib('/api/messages');
    const by = new Map();
    d.messages.forEach((m) => { if (!by.has(m.vid)) by.set(m.vid, []); by.get(m.vid).push(m); });
    threads = [...by.values()].map((ms) => ms.sort((a, b) => a.ts - b.ts)).sort((a, b) => b[b.length - 1].ts - a[a.length - 1].ts);
    unread = d.unread; updateBadge(); if (tab === 'inbox' || tab === 'home') { const a = document.activeElement; if (!silent || !(a && a.tagName === 'TEXTAREA')) render(); }
  } catch (e) {
    if (e.status === 401 || e.status === 429 || e.status === 503) { inboxErr = e.status === 429 ? 'محاولات كتير غلط. استنى ربع ساعة.' : e.status === 503 ? 'الـ Worker مش قادر يتحقق من توكن GitHub دلوقتي. جرّب تاني بعد شوية.' : 'صندوق الرسائل رفض التوكن. اتأكد إن التوكن ليه صلاحية الكتابة على الريبو، أو اعمل خروج وادخل بتوكن جديد.'; if (tab === 'inbox') render(); }
    else if (!silent) { inboxErr = 'تعذّر الاتصال بصندوق الرسائل.'; if (tab === 'inbox') render(); }
  }
}
function updateBadge() { const b = $('#badge'); if (b) { b.textContent = String(unread); b.hidden = !unread; } document.title = (unread ? `(${unread}) ` : '') + 'لوحة التحكم'; }
let inboxErr = '';
const openThreads = new Set(); const drafts = new Map();
function viewInbox() {
  const root = el('div'); const msg = el('p', { class: 'msg', id: 'ib-msg', text: inboxErr }); inboxErr = '';
  if (!wUrl()) {
    root.append(el('div', { class: 'card', style: 'max-width:none' }, el('h2', { text: 'صندوق الرسائل لسه مش متفعّل' }),
      el('p', { class: 'muted', text: 'بعد ما تنشر الـ Worker على Cloudflare (الخطوات في دليل الإعداد)، ضع رابطه هنا وانشر.' }),
      field('رابط الـ Worker (مثال https://portfolio-inbox.xxx.workers.dev)', content.contact.workerUrl, (v) => { content.contact.workerUrl = v.trim(); }, 'url')));
    return root;
  }
  root.append(el('div', { class: 'row', style: 'margin-bottom:10px' }, el('h2', { class: 'grow', text: `الرسائل (${unread} جديدة)` }),
    el('button', { class: 'btn sm', type: 'button', onclick: () => loadInbox(false) }, 'تحديث')), msg);
  if (!threads.length) root.append(el('p', { class: 'muted', text: 'لا توجد رسائل بعد.' }));
  threads.forEach((ms) => {
    const last = ms[ms.length - 1]; const first = ms[0]; const un = ms.filter((m) => !m.read && !m.from_owner).length; const vid = first.vid;
    const name = ms.map((m) => m.name).find(Boolean) || 'زائر'; const contact = ms.map((m) => m.contact).find(Boolean) || '';
    const t = el('div', { class: 'thread' });
    const head = el('div', { class: 'thread-head', role: 'button', tabindex: '0' }, el('div', { class: 'avatar', text: (ms.map((m) => m.name).find(Boolean) || 'ز').trim().charAt(0) }),
      el('div', { class: 'who' }, el('b', { text: name }), el('small', { text: (contact ? contact + ' · ' : '') + (last.from_owner ? 'ردك: ' : '') + new Date(last.ts).toLocaleString('ar-EG') })), un ? el('span', { class: 'dot' }) : el('span', { class: 'muted', text: `${ms.length}` }));
    const toggle = async () => {
      if (openThreads.has(vid)) openThreads.delete(vid); else openThreads.add(vid);
      if (openThreads.has(vid) && un) { try { await ib('/api/read', { method: 'POST', body: JSON.stringify({ vid }) }); ms.forEach((m) => { m.read = 1; }); unread = threads.flat().filter((m) => !m.read && !m.from_owner).length; updateBadge(); } catch (_) {} }
      render();
    };
    head.addEventListener('click', toggle); head.addEventListener('keydown', (e) => { if (e.key === 'Enter') toggle(); });
    t.append(head);
    if (openThreads.has(vid)) {
      const bs = el('div', { class: 'bubbles' }, ms.map((m) => el('div', { class: 'bubble' + (m.from_owner ? ' mine' : ''), ...(m.from_owner ? { style: 'background:#2c5a45;color:#f4f1ea;border-radius:14px 14px 4px 14px;justify-self:end' } : {}) }, m.body, el('time', { style: m.from_owner ? 'color:#cfe3d6' : '', text: new Date(m.ts).toLocaleString('ar-EG') }))));
      const ta = el('textarea', { rows: '2', placeholder: 'اكتب ردك هنا، يظهر للزائر في الشات...', maxlength: '1500' }); ta.value = drafts.get(vid) || '';
      ta.addEventListener('input', () => drafts.set(vid, ta.value));
      const sendBtn = el('button', { class: 'btn primary sm', type: 'button', onclick: async () => {
        const body = ta.value.trim(); if (!body) return; sendBtn.disabled = true;
        try { await ib('/api/reply', { method: 'POST', body: JSON.stringify({ vid, body }) }); drafts.delete(vid); await loadInbox(false); } catch (_) { toast($('#ib-msg'), 'تعذّر إرسال الرد'); sendBtn.disabled = false; }
      } }, 'إرسال الرد');
      bs.append(ta, el('div', { class: 'row' }, sendBtn));
      const acts = el('div', { class: 'row' });
      if (/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(contact)) acts.append(el('a', { class: 'btn sm', href: 'mailto:' + contact, text: 'رد بالبريد' }));
      const digits = contact.replace(/[^\d]/g, ''); if (/^\d{9,15}$/.test(digits) && !contact.includes('@')) acts.append(el('a', { class: 'btn sm', href: 'https://wa.me/' + digits, target: '_blank', rel: 'noopener noreferrer', text: 'رد على واتساب' }));
      acts.append(el('button', { class: 'btn sm danger', type: 'button', onclick: async () => { if (confirm('حذف المحادثة؟')) { await ib('/api/delete', { method: 'POST', body: JSON.stringify({ vid }) }); openThreads.delete(vid); await loadInbox(false); } } }, 'حذف'));
      bs.append(acts); t.append(bs);
    }
    root.append(t);
  });
  return root;
}

// ---------------- clients (private project tracking pages, stored in the worker) ----------------
// Unlike site content, client data saves instantly to the worker (no publish needed).
let clients = null; let clientsErr = ''; let openClient = -1; let clientMsg = '';
const newClient = () => ({ name: '', project: '', note: '', active: true, stages: [{ t: '', done: false, date: '' }], files: [], invoices: [] });
const trackLink = (key) => new URL('../track/?k=' + key, location.href).href;
async function loadClients(silent) {
  if (!wUrl() || !S.gh) return;
  try {
    const d = await ib('/api/clients');
    clients = d.clients || []; clientsErr = '';
    if (tab === 'clients') render();
  } catch (e) {
    clientsErr = e.status === 404 ? 'old-worker' : (e.status === 401 || e.status === 429 || e.status === 503) ? 'auth' : 'net';
    if (tab === 'clients' && !silent) render();
  }
}
async function copyText(t, btn) {
  try { await navigator.clipboard.writeText(t); if (btn) { const o = btn.textContent; btn.textContent = 'اتنسخ ✓'; setTimeout(() => { btn.textContent = o; }, 1500); } }
  catch (_) { prompt('انسخ الرابط:', t); }
}
function viewClients() {
  const root = el('div');
  const msg = el('p', { class: 'msg', id: 'cl-msg', text: clientMsg }); clientMsg = '';
  if (!wUrl()) {
    root.append(el('div', { class: 'card', style: 'max-width:none' }, el('h2', { text: 'صفحات متابعة العملاء' }),
      el('p', { class: 'muted', text: 'الخاصية دي بتشتغل عن طريق صندوق الرسائل (الـ Worker). فعّله الأول من تبويب الرسائل وبعدين ارجع هنا.' })));
    return root;
  }
  root.append(el('div', { class: 'row', style: 'margin-bottom:10px' }, el('h2', { class: 'grow', text: 'العملاء' }),
    el('button', { class: 'btn sm', type: 'button', onclick: () => { clients = null; loadClients(false); } }, 'تحديث'),
    el('button', { class: 'btn sm primary', type: 'button', onclick: () => { clients = clients || []; clients.unshift(newClient()); openClient = 0; render(); } }, '+ عميل جديد')),
    el('p', { class: 'hint', text: 'كل عميل ليه رابط خاص يشوف فيه مرحلة مشروعه وملفاته وفواتيره. الحفظ هنا فوري، مش محتاج نشر.' }), msg);
  if (clientsErr === 'old-worker') {
    root.append(el('div', { class: 'card', style: 'max-width:none' }, el('h3', { text: 'الـ Worker محتاج تحديث' }),
      el('p', { class: 'muted', text: 'خاصية العملاء محتاجة آخر نسخة من كود الـ Worker (portfolio-inbox). لو الـ Worker مربوط بالريبو هيتحدث لوحده بعد أي نشر. لو مش مربوط: افتح Cloudflare ثم Workers ثم portfolio-inbox واعمل نشر لمجلد worker من الريبو.' })));
    return root;
  }
  if (clientsErr === 'auth') { root.append(el('p', { class: 'muted', text: 'الـ Worker رفض التوكن أو مش متاح دلوقتي. نفس مشكلة تبويب الرسائل لو ظهرت هناك.' })); return root; }
  if (clients === null) { root.append(el('p', { class: 'muted', text: 'بنجيب العملاء...' })); loadClients(false); return root; }
  if (clientsErr === 'net') root.append(el('p', { class: 'muted', text: 'تعذّر الاتصال، جرّب تحديث.' }));
  if (!clients.length) root.append(el('p', { class: 'muted', text: 'مفيش عملاء بعد. دوس "+ عميل جديد" وهيطلعلك رابط خاص تبعته له.' }));
  clients.forEach((cl, i) => {
    const done = (cl.stages || []).filter((x) => x.done).length, total = (cl.stages || []).length;
    const head = el('div', { class: 'proj-head' },
      el('div', { class: 'num', text: cl.active === false ? '⏸' : '●' }),
      el('div', { class: 't', text: (cl.name || 'بدون اسم') + (cl.project ? ' — ' + cl.project : '') }),
      cl.key ? null : el('span', { class: 'hid', text: 'جديد' }),
      el('button', { class: 'btn sm', type: 'button', onclick: () => { openClient = openClient === i ? -1 : i; render(); } }, openClient === i ? 'إغلاق' : 'تعديل'));
    const card = el('div', { class: 'proj' }, head);
    if (cl.key) {
      const link = trackLink(cl.key);
      card.append(el('div', { class: 'row', style: 'padding:0 12px 10px' },
        total ? el('span', { class: 'muted', text: `${done}/${total} مرحلة` }) : null,
        el('button', { class: 'btn sm', type: 'button', onclick: (e) => copyText(link, e.target) }, 'نسخ الرابط'),
        el('a', { class: 'btn sm', href: link, target: '_blank', rel: 'noopener', text: 'فتح' })));
    }
    if (openClient === i) card.append(clientForm(cl, i));
    root.append(card);
  });
  return root;
}
function clientForm(cl, i) {
  const b = el('div', { class: 'proj-body' });
  b.append(field('اسم العميل', cl.name, (v) => { cl.name = v; }),
    field('اسم المشروع', cl.project, (v) => { cl.project = v; }),
    field('ملاحظة تظهر للعميل (اختياري)', cl.note, (v) => { cl.note = v; }, 'area'),
    field('الصفحة شغالة (اقفلها لما المشروع يخلص)', cl.active !== false, (v) => { cl.active = v; }, 'bool'));

  // stages
  const stBox = el('div'); const drawStages = () => {
    stBox.replaceChildren(el('h3', { style: 'margin-top:16px', text: 'مراحل الشغل' }));
    (cl.stages = cl.stages || []).forEach((st, k) => {
      const done = el('input', { type: 'checkbox', title: 'اتعملت' }); done.checked = !!st.done;
      done.addEventListener('change', () => { st.done = done.checked; });
      stBox.append(el('div', { class: 'row', style: 'margin-bottom:8px;flex-wrap:nowrap' }, done,
        el('input', { value: st.t || '', placeholder: 'اسم المرحلة', class: 'grow', oninput: (e) => { st.t = e.target.value; } }),
        el('input', { value: st.date || '', placeholder: 'التاريخ', style: 'width:110px', oninput: (e) => { st.date = e.target.value; } }),
        el('button', { class: 'btn sm', type: 'button', onclick: () => { move(cl.stages, k, -1); drawStages(); } }, '↑'),
        el('button', { class: 'btn sm', type: 'button', onclick: () => { move(cl.stages, k, 1); drawStages(); } }, '↓'),
        el('button', { class: 'btn sm danger', type: 'button', onclick: () => { cl.stages.splice(k, 1); drawStages(); } }, '×')));
    });
    stBox.append(el('button', { class: 'btn sm', type: 'button', onclick: () => { cl.stages.push({ t: '', done: false, date: '' }); drawStages(); } }, '+ مرحلة'));
  }; drawStages(); b.append(stBox);

  // files
  const fBox = el('div'); const drawFiles = () => {
    fBox.replaceChildren(el('h3', { style: 'margin-top:16px', text: 'ملفات ولينكات للعميل' }));
    (cl.files = cl.files || []).forEach((f, k) => {
      fBox.append(el('div', { class: 'row', style: 'margin-bottom:8px' },
        el('input', { value: f.t || '', placeholder: 'اسم الملف أو اللينك', class: 'grow', oninput: (e) => { f.t = e.target.value; } }),
        el('input', { value: f.u || '', placeholder: 'https://...', dir: 'ltr', class: 'grow', oninput: (e) => { f.u = e.target.value; } }),
        el('button', { class: 'btn sm danger', type: 'button', onclick: () => { cl.files.splice(k, 1); drawFiles(); } }, '×')));
    });
    fBox.append(el('button', { class: 'btn sm', type: 'button', onclick: () => { cl.files.push({ t: '', u: '' }); drawFiles(); } }, '+ ملف أو لينك'));
  }; drawFiles(); b.append(fBox);

  // invoices
  const iBox = el('div'); const drawInvs = () => {
    iBox.replaceChildren(el('h3', { style: 'margin-top:16px', text: 'الفواتير' }));
    (cl.invoices = cl.invoices || []).forEach((v, k) => {
      const sel = el('select', { style: 'width:110px' },
        el('option', { value: 'due', text: 'مستحقة' }), el('option', { value: 'paid', text: 'مدفوعة' }));
      sel.value = v.status === 'paid' ? 'paid' : 'due';
      sel.addEventListener('change', () => { v.status = sel.value; });
      iBox.append(el('div', { class: 'row', style: 'margin-bottom:8px' },
        el('input', { value: v.t || '', placeholder: 'البند (مثال: الدفعة الأولى)', class: 'grow', oninput: (e) => { v.t = e.target.value; } }),
        el('input', { value: v.amount || '', placeholder: 'المبلغ', style: 'width:110px', oninput: (e) => { v.amount = e.target.value; } }),
        sel,
        el('button', { class: 'btn sm danger', type: 'button', onclick: () => { cl.invoices.splice(k, 1); drawInvs(); } }, '×')));
    });
    iBox.append(el('button', { class: 'btn sm', type: 'button', onclick: () => { cl.invoices.push({ t: '', amount: '', status: 'due' }); drawInvs(); } }, '+ فاتورة'));
  }; drawInvs(); b.append(iBox);

  // actions
  const saveBtn = el('button', { class: 'btn primary', type: 'button' }, cl.key ? 'حفظ التعديلات' : 'حفظ وإنشاء الرابط');
  const out = el('p', { class: 'msg' });
  saveBtn.addEventListener('click', async () => {
    if (!String(cl.name || '').trim()) { toast(out, 'اكتب اسم العميل الأول.'); return; }
    saveBtn.disabled = true; toast(out, 'جاري الحفظ...', true);
    try {
      const data = { name: cl.name, project: cl.project, note: cl.note, active: cl.active !== false, stages: cl.stages || [], files: cl.files || [], invoices: cl.invoices || [] };
      const r = await ib('/api/client/save', { method: 'POST', body: JSON.stringify({ key: cl.key || undefined, data }) });
      cl.key = r.key; cl.active = data.active;
      toast(out, 'اتحفظ.', true);
      const link = trackLink(r.key);
      const linkBox = el('div', { class: 'row', style: 'margin-top:10px' },
        el('input', { value: link, dir: 'ltr', readonly: true, class: 'grow', onclick: (e) => e.target.select() }),
        el('button', { class: 'btn sm', type: 'button', onclick: (e) => copyText(link, e.target) }, 'نسخ'));
      const old = b.querySelector('.saved-link'); if (old) old.remove();
      const wrap = el('div', { class: 'saved-link' }, el('label', { text: 'رابط العميل (ابعته له على واتساب):' }), linkBox);
      b.append(wrap);
    } catch (e) { toast(out, 'تعذّر الحفظ' + (e.status === 404 ? ' — الـ Worker محتاج تحديث.' : '. جرّب تاني.')); }
    saveBtn.disabled = false;
  });
  const delBtn = el('button', { class: 'btn danger', type: 'button', onclick: async () => {
    if (!confirm(`حذف صفحة "${cl.name}" نهائيًا؟ الرابط هيقفل.`)) return;
    try { if (cl.key) await ib('/api/client/delete', { method: 'POST', body: JSON.stringify({ key: cl.key }) }); clients.splice(i, 1); openClient = -1; render(); } catch (_) { toast(out, 'تعذّر الحذف.'); }
  } }, cl.key ? 'حذف العميل' : 'إلغاء');
  b.append(el('div', { class: 'row', style: 'margin-top:14px' }, saveBtn, delBtn), out);
  if (cl.key) {
    const link = trackLink(cl.key);
    b.append(el('div', { class: 'saved-link' }, el('label', { text: 'رابط العميل:' }),
      el('div', { class: 'row' }, el('input', { value: link, dir: 'ltr', readonly: true, class: 'grow', onclick: (e) => e.target.select() }),
        el('button', { class: 'btn sm', type: 'button', onclick: (e) => copyText(link, e.target) }, 'نسخ'))));
  }
  return b;
}

// ---------------- publish ----------------
function changeList() {
  const out = [];
  if (JSON.stringify(content) !== original) out.push('تعديلات في المحتوى/الألوان/المشاريع');
  if (files.size) out.push(`${files.size} صورة جديدة`);
  return out;
}
function viewPublish() {
  const root = el('div'); const card = el('div', { class: 'card', style: 'max-width:none' });
  const list = changeList();
  card.append(el('h2', { text: 'نشر التعديلات' }));
  if (!list.length) card.append(el('p', { class: 'muted', text: 'مفيش تعديلات جديدة للنشر.' }));
  else card.append(el('ul', { class: 'changes' }, list.map((x) => el('li', { text: x }))));
  const steps = el('ul', { class: 'steps', id: 'steps' });
  const out = el('p', { class: 'msg', id: 'pub-msg' });
  if (lastPub) { if (lastPub.steps) setSteps(steps, lastPub.steps); if (lastPub.msg) toast(out, lastPub.msg, lastPub.ok); }
  const btn = el('button', { class: 'btn primary', type: 'button', disabled: !list.length }, 'نشر الآن');
  const discard = el('button', { class: 'btn danger', type: 'button', disabled: !list.length, onclick: () => { if (confirm('تجاهل كل التعديلات اللي لسه ما اتنشرتش؟')) { content = JSON.parse(original); files.clear(); render(); refreshBar(); } } }, 'تجاهل التعديلات');
  btn.addEventListener('click', () => publish(btn, steps, out, discard));
  card.append(el('div', { class: 'row', style: 'margin-top:8px' }, btn, discard), steps, out);
  root.append(card, el('div', { class: 'card', style: 'max-width:none' }, el('h3', { text: 'ملاحظات' }), el('p', { class: 'muted', text: 'النشر يحفظ التعديلات في GitHub ثم يبني الموقع تلقائيًا (دقيقة تقريبًا). التعديلات القديمة محفوظة في سجل الريبو ويمكن الرجوع لها.' })));
  return root;
}
let lastPub = null;
const setSteps = (ul, items) => { lastPub = lastPub || {}; lastPub.steps = items.map((x) => [x[0], x[1]]); ul.replaceChildren(...items.map(([t, s]) => el('li', { class: s, text: t }))); };
async function blobB64(blob) { return b64(new Uint8Array(await blob.arrayBuffer())); }
async function publish(btn, stepsUl, out, discardBtn) {
  lastPub = {}; btn.disabled = true; discardBtn.disabled = true; toast(out, '');
  const st = [['يرفع الملفات إلى GitHub', 'now'], ['ينتظر بناء الموقع ونشره', ''], ['الموقع محدّث', '']];
  setSteps(stepsUl, st);
  try {
    const normalized = JSON.parse(JSON.stringify(content)); normalized.version = (normalized.version || 1) + 1;
    const ref = await gh(`/repos/${REPO}/git/ref/heads/${BRANCH}`); const baseSha = ref.object.sha;
    // Never drop keys this panel does not know: fill any key missing here from the latest content.json on the branch.
    try {
      const cur = await gh(`/repos/${REPO}/contents/${CONTENT_PATH}?ref=${baseSha}`);
      const remote = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(cur.content.replace(/\n/g, '')), (ch) => ch.charCodeAt(0))));
      const fill = (l, r) => { for (const k of Object.keys(r || {})) { if (!(k in l)) l[k] = r[k]; else if (l[k] && r[k] && typeof l[k] === 'object' && typeof r[k] === 'object' && !Array.isArray(l[k])) fill(l[k], r[k]); } };
      fill(normalized, remote);
    } catch (_) { /* best effort */ }
    const baseCommit = await gh(`/repos/${REPO}/git/commits/${baseSha}`);
    const entries = [];
    const cj = await gh(`/repos/${REPO}/git/blobs`, { method: 'POST', body: JSON.stringify({ content: JSON.stringify(normalized, null, 2) + '\n', encoding: 'utf-8' }) });
    entries.push({ path: CONTENT_PATH, mode: '100644', type: 'blob', sha: cj.sha });
    for (const [path, f] of files) {
      const b = await gh(`/repos/${REPO}/git/blobs`, { method: 'POST', body: JSON.stringify({ content: await blobB64(f.blob), encoding: 'base64' }) });
      entries.push({ path, mode: '100644', type: 'blob', sha: b.sha });
    }
    const tree = await gh(`/repos/${REPO}/git/trees`, { method: 'POST', body: JSON.stringify({ base_tree: baseCommit.tree.sha, tree: entries }) });
    const commit = await gh(`/repos/${REPO}/git/commits`, { method: 'POST', body: JSON.stringify({ message: 'Update site content from admin panel', tree: tree.sha, parents: [baseSha] }) });
    await gh(`/repos/${REPO}/git/refs/heads/${BRANCH}`, { method: 'PATCH', body: JSON.stringify({ sha: commit.sha, force: false }) });
    content = normalized; original = JSON.stringify(content); files.forEach((f) => URL.revokeObjectURL(f.url));
    // keep image previews working: switch to site paths (they are live after deploy)
    files.clear(); refreshBar();
    st[0][1] = 'done'; st[1][1] = 'now'; setSteps(stepsUl, st);
    const target = commit.sha; const t0 = Date.now(); let live = false;
    while (Date.now() - t0 < 6 * 60 * 1000) {
      await new Promise((r) => setTimeout(r, 6000));
      try { const r = await fetch(`../build.json?t=${Date.now()}`, { cache: 'no-store' }); if (r.ok) { const j = await r.json(); if (j.sha === target) { live = true; break; } } } catch (_) {}
      try { const runs = await gh(`/repos/${REPO}/actions/runs?head_sha=${target}&per_page=1`); const run = runs.workflow_runs && runs.workflow_runs[0]; if (run && run.conclusion && run.conclusion !== 'success') { throw Object.assign(new Error('build failed'), { build: run.html_url }); } } catch (e) { if (e.build) throw e; }
    }
    if (!live) { st[1][1] = 'fail'; setSteps(stepsUl, st); toast(out, 'اتحفظ التعديل، لكن البناء أخد وقت أطول من المتوقع. افتح الموقع بعد دقيقة.'); }
    else { st[1][1] = 'done'; st[2][1] = 'done'; setSteps(stepsUl, st); toast(out, 'تم النشر. الموقع محدّث دلوقتي.', true); }
  } catch (e) {
    st.forEach((x) => { if (x[1] === 'now') x[1] = 'fail'; }); setSteps(stepsUl, st);
    let m = 'فشل النشر.';
    if (e.build) m = 'اتحفظ التعديل لكن بناء الموقع فشل: ' + e.build;
    else if (e.status === 401 || e.status === 403 || e.status === 404) m = 'التوكن مالوش صلاحية الكتابة على الريبو (محتاج Contents: Read and write).';
    else if (e.status === 422 || e.status === 409) m = 'الريبو اتغيّر من مكان تاني. أعد تحميل الصفحة وجرّب تاني.';
    toast(out, m);
  }
  btn.disabled = false; discardBtn.disabled = false; if (tab === 'publish') render();
}

// ---------------- shell ----------------
const ICON = {
  home: 'M4 11l8-7 8 7 M6 10v10h12V10 M10 20v-5h4v5',
  content: 'M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z M14 3v5h5 M9 13h6 M9 17h6',
  projects: 'M4 4h7v7H4z M13 4h7v7h-7z M4 13h7v7H4z M13 13h7v7h-7z',
  theme: 'M12 3s6 6.5 6 11a6 6 0 0 1-12 0c0-4.5 6-11 6-11z',
  images: 'M4 5h16v14H4z M4 16l5-5 4 4 3-3 4 4 M9 9.5h.01',
  inbox: 'M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12Z',
  clients: 'M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2 M3 7h18v13H3z M3 12h18 M12 12v3',
  publish: 'M12 16V4 M7 9l5-5 5 5 M5 20h14',
  more: 'M5 12h.01 M12 12h.01 M19 12h.01',
  cleaner: 'M7 21l-4.3-4.3a2.4 2.4 0 0 1 0-3.4l9.6-9.6a2.4 2.4 0 0 1 3.4 0l5.6 5.6a2.4 2.4 0 0 1 0 3.4L13 21 M22 21H7 M5 11l9 9',
};
const svgIcon = (k) => {
  const NS = 'http://www.w3.org/2000/svg';
  const sv = document.createElementNS(NS, 'svg');
  sv.setAttribute('viewBox', '0 0 24 24'); sv.setAttribute('width', '24'); sv.setAttribute('height', '24'); sv.setAttribute('aria-hidden', 'true');
  sv.setAttribute('fill', 'none'); sv.setAttribute('stroke', 'currentColor'); sv.setAttribute('stroke-width', '1.8'); sv.setAttribute('stroke-linecap', 'round'); sv.setAttribute('stroke-linejoin', 'round');
  const p = document.createElementNS(NS, 'path'); p.setAttribute('d', ICON[k]); sv.append(p);
  return sv;
};
const TABS = [['home', 'الرئيسية'], ['projects', 'المشاريع'], ['inbox', 'الرسائل'], ['content', 'المحتوى'], ['images', 'الصور'], ['theme', 'الشكل'], ['clients', 'العملاء'], ['publish', 'نشر']];
const MAIN_TABS = ['home', 'projects', 'inbox'];
const MORE_TABS = ['content', 'images', 'theme', 'clients', 'publish'];
let sheetOpen = false;
function refreshBar() {
  const d = $('#dirty'); if (d) d.hidden = !dirty();
  const has = $('#pubbar');
  if (dirty() && tab !== 'publish' && !has && $('#app')) $('#app').append(pubBar());
  else if (has && (!dirty() || tab === 'publish')) has.remove();
}
function pubBar() { return el('div', { class: 'pubbar', id: 'pubbar' }, el('span', { text: 'عندك تعديلات غير منشورة' }), el('button', { class: 'btn sm', type: 'button', onclick: () => go('publish') }, 'نشر')); }
function tabBtn(k, lb) {
  return el('button', { role: 'tab', 'aria-selected': String(k === tab), onclick: () => go(k) }, el('b', {}, svgIcon(k)), lb,
    k === 'inbox' ? el('span', { class: 'badge', id: 'badge', text: String(unread), hidden: !unread }) : null);
}
function moreSheet() {
  const close = () => { sheetOpen = false; render(); };
  return el('div', { class: 'sheet-wrap' },
    el('div', { class: 'sheet-bg', onclick: close }),
    el('div', { class: 'sheet', role: 'dialog', 'aria-label': 'المزيد' },
      el('div', { class: 'grip' }),
      el('h2', {}, 'المزيد'),
      MORE_TABS.map((k) => {
        const lb = (TABS.find((x) => x[0] === k) || [])[1];
        return el('button', { type: 'button', 'aria-current': String(k === tab), onclick: () => go(k) },
          el('i', {}, svgIcon(k)), el('span', { class: 'lb', text: lb }), el('span', { class: 'chev' }, '‹'));
      })));
}
function render() {
  const app = $('#app'); const keep = window.scrollY;
  const views = { home: viewHome, content: viewContent, projects: viewProjects, theme: viewTheme, images: viewImages, inbox: viewInbox, clients: viewClients, publish: viewPublish };
  const title = (TABS.find((x) => x[0] === tab) || [])[1] || '';
  app.replaceChildren(
    el('div', { class: 'top' }, el('div', { class: 'mark' }, svgIcon('content')), el('h1', {}, 'لوحة التحكم', el('small', { text: title })), el('span', { class: 'dirty', id: 'dirty', text: 'غير منشور', hidden: !dirty() }),
      el('button', { class: 'btn sm ghost', type: 'button', onclick: doLogout }, 'خروج')),
    el('div', { class: 'wrap' }, views[tab]()),
    ...(dirty() && tab !== 'publish' ? [pubBar()] : []),
    el('nav', { class: 'tabs', role: 'tablist' },
      el('div', { class: 'brand' }, el('div', { class: 'mark' }, svgIcon('content')), el('div', { class: 'brand-t' }, el('b', { text: 'لوحة التحكم' }), el('span', { text: content.brand?.name || '' }))),
      TABS.filter(([k]) => MAIN_TABS.includes(k)).map(([k, lb]) => tabBtn(k, lb)),
      el('button', { class: 'more-btn', 'aria-selected': String(MORE_TABS.includes(tab)), 'aria-haspopup': 'dialog', onclick: () => { sheetOpen = true; render(); } }, el('b', {}, svgIcon('more')), 'المزيد'),
      el('div', { class: 'nav-label', text: 'الأقسام' }),
      TABS.filter(([k]) => MORE_TABS.includes(k)).map(([k, lb]) => { const b = tabBtn(k, lb); b.classList.add('extra'); return b; }),
      el('div', { class: 'rail-foot' }, el('button', { class: 'btn sm ghost', type: 'button', onclick: doLogout }, 'خروج'))),
    ...(sheetOpen ? [moreSheet()] : []));
  if (keep && tab !== 'theme') window.scrollTo(0, keep);
}
window.addEventListener('beforeunload', (e) => { if (dirty()) { e.preventDefault(); e.returnValue = ''; } });

let pollOn = false; let booting = false;
async function enter() {
  const msg = $('#login-msg');
  try {
    let repo;
    try { repo = await gh(`/repos/${REPO}`); }
    catch (e) {
      if (e.status === 401) throw Object.assign(new Error('bad'), { fa: 'التوكن غير صحيح أو منتهي (GitHub رفضه). تأكد إنك نسخت توكن GitHub كامل. ' + HINT_GH });
      if (e.status === 404 || e.status === 403) throw Object.assign(new Error('noaccess'), { fa: 'التوكن سليم لكن مالوش وصول للريبو portfolio-mohammed. افتح التوكن في GitHub واختار الريبو ده في Repository access.' });
      throw e;
    }
    if (!repo.permissions || !repo.permissions.push) throw Object.assign(new Error('nopush'), { fa: 'التوكن شايف الريبو لكن مالوش صلاحية الكتابة. فعّل Contents: Read and write (وPull requests لو محتاج) في التوكن.' });
    const f = await gh(`/repos/${REPO}/contents/${CONTENT_PATH}?ref=${BRANCH}`);
    content = JSON.parse(b64ToUtf8(f.content)); original = JSON.stringify(content);
    content.theme = content.theme || {}; content.theme.light = { ...DEF.light, ...content.theme.light }; content.theme.dark = { ...DEF.dark, ...content.theme.dark };
    content.theme.font = content.theme.font || 'Alexandria'; original = JSON.stringify(content);
    $('#login').hidden = true; $('#app').hidden = false; render();
    loadInbox(true); loadClients(true); if (!pollOn) { pollOn = true; setInterval(() => { if (!document.hidden) loadInbox(true); }, 12000); }
    return true;
  } catch (e) {
    // GitHub said no (bad/expired/no access): wipe it. Network trouble or GitHub 5xx: keep the saved token so a retry works.
    const rejected = !!e.fa;
    if (rejected) { forget(); } else if (!booting) { S.gh = ''; }
    toast(msg, e.fa || (e.status ? `GitHub رجّع خطأ (${e.status}). التوكن لسه محفوظ، حدّث الصفحة بعد شوية.` : 'تعذّر الاتصال بـ GitHub. التوكن لسه محفوظ على الجهاز، راجع الإنترنت وحدّث الصفحة.'));
    return false;
  }
}
async function boot() {
  const form = $('#login-form'); const msg = $('#login-msg'); const tokEl = $('#token'); const btn = $('#login-btn');
  const go = async () => {
    const v = tokEl.value.trim();
    if (!v) { toast(msg, 'اكتب توكن GitHub الأول.'); return; }
    if (!looksGh(v)) { toast(msg, 'ده شكله مش توكن GitHub (توكن GitHub بيبدأ بـ github_pat_).'); return; }
    btn.disabled = true; toast(msg, 'جاري التحقق من التوكن...', true);
    S.gh = v;
    try { if (await enter()) { saveToken($('#remember') ? $('#remember').checked : true); tokEl.value = ''; } } finally { btn.disabled = false; }
  };
  form.addEventListener('submit', (e) => { e.preventDefault(); go(); });
  btn.addEventListener('click', (e) => { e.preventDefault(); go(); });
  $('#login').hidden = false;
  const rem = $('#remember'); if (rem) rem.checked = wantRemember();
  if (loadToken()) { booting = true; toast(msg, 'جاري تسجيل الدخول...', true); const ok = await enter(); booting = false; if (ok) return; }
}
boot();
})();
