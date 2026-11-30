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

// ---------------- secrets (GitHub token + inbox token) ----------------
// Kept only in sessionStorage (this tab), with a sliding 10-minute idle timeout. Never in the repo, never logged.
const S = { gh: '', ib: '' };
const SKEY = 'adm.sess'; const IDLE_MS = 10 * 60 * 1000;
const b64 = (u8) => { let s = ''; u8.forEach((b) => { s += String.fromCharCode(b); }); return btoa(s); };
const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
let lastTouch = Date.now();
function persist() {
  try {
    if (!S.gh && !S.ib) sessionStorage.removeItem(SKEY);
    else sessionStorage.setItem(SKEY, JSON.stringify({ gh: S.gh, ib: S.ib, t: lastTouch }));
  } catch (_) { /* storage blocked */ }
}
function loadSession() {
  try {
    sessionStorage.removeItem('adm.sec'); localStorage.removeItem('adm.enc');
    const o = JSON.parse(sessionStorage.getItem(SKEY) || 'null');
    if (!o || Date.now() - (o.t || 0) > IDLE_MS) { sessionStorage.removeItem(SKEY); return false; }
    S.gh = o.gh || ''; S.ib = o.ib || ''; lastTouch = Date.now(); return !!S.gh;
  } catch (_) { return false; }
}
function forget() { try { sessionStorage.removeItem(SKEY); localStorage.removeItem('adm.enc'); } catch (_) {} S.gh = ''; S.ib = ''; }
let touchAt = 0;
function touch() { const n = Date.now(); if (n - touchAt < 5000) return; touchAt = n; lastTouch = n; if (S.gh || S.ib) persist(); }
['pointerdown', 'keydown', 'touchstart', 'scroll', 'input'].forEach((ev) => window.addEventListener(ev, touch, { passive: true, capture: true }));
setInterval(() => { if ((S.gh || S.ib) && Date.now() - lastTouch > IDLE_MS && !(typeof dirty === 'function' && dirty())) { forget(); location.reload(); } }, 15000);
const looksGh = (t) => /^(github_pat_|ghp_|gho_|ghu_|ghs_)/.test(t);
const HINT_GH = 'ملاحظة: هنا بتكتب توكن GitHub (بيبدأ بـ github_pat_) وليس ADMIN_TOKEN بتاع Cloudflare.';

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
let tab = 'content'; let unread = 0; let threads = [];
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
  ['عناوين قسم المشاريع', [['projects.eyebrow', 'عنوان صغير'], ['projects.title1', 'العنوان: الجزء 1'], ['projects.title2', 'العنوان: الجزء 2'], ['projects.counterLabel', 'كلمة العدّاد'], ['projects.allLabel', 'زر "الكل"'], ['projects.nextEyebrow', 'بطاقة "مشروعك القادم": صغير'], ['projects.nextTitle', 'بطاقة "مشروعك القادم": عنوان'], ['projects.siteLabel', 'زر الموقع'], ['projects.codeLabel', 'زر الكود'], ['projects.projectWord', 'كلمة "مشروع"']]],
  ['التواصل', [['contact.email', 'البريد الإلكتروني', 'email'], ['contact.whatsapp', 'رقم واتساب (أرقام فقط مع كود الدولة، مثال 2010xxxxxxx)', 'tel'], ['contact.whatsappLabel', 'نص زر واتساب'], ['contact.eyebrow', 'عنوان صغير'], ['contact.title1', 'العنوان: الجزء 1'], ['contact.title2', 'العنوان: الجزء 2'], ['contact.text', 'النص', 'area'], ['contact.labelName', 'حقل الاسم'], ['contact.phName', 'مثال الاسم'], ['contact.labelEmail', 'حقل البريد'], ['contact.labelMessage', 'حقل الرسالة'], ['contact.phMessage', 'مثال الرسالة'], ['contact.submit', 'زر الإرسال'], ['contact.hint', 'ملاحظة تحت الزر (بدون صندوق الرسائل)'], ['contact.hintWorker', 'ملاحظة تحت الزر (مع صندوق الرسائل)'], ['contact.okMsg', 'رسالة النجاح'], ['contact.errMsg', 'رسالة الخطأ']]],
  ['الفوتر والروابط', [['footer.tagline', 'سطر الفوتر'], ['social.github', 'رابط GitHub', 'url'], ['social.linkedin', 'رابط LinkedIn', 'url']]],
  ['الشات في الموقع', [['chat.enabled', 'إظهار زر الشات في الموقع (يعمل بعد ربط صندوق الرسائل)', 'bool'], ['chat.title', 'عنوان الشات'], ['chat.sub', 'سطر تحت العنوان'], ['chat.placeholder', 'نص خانة الكتابة'], ['chat.send', 'زر الإرسال'], ['chat.nameLabel', 'حقل اسم الزائر'], ['chat.error', 'رسالة الخطأ']]],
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
function viewContent() {
  const root = el('div');
  SCHEMA.forEach(([title, fields], i) => {
    const body = el('div', { class: 'body' }, fields.map(([p, label, type]) => field(label, getp(content, p), (v) => setp(content, p, v), type)));
    if (title === 'الأدوات') body.append(skillsEditor());
    if (title === 'عناوين قسم المشاريع') body.append(filtersEditor());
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
        el('div', { class: 't', text: `${String(i + 1).padStart(2, '0')}  ${p.name || 'بدون اسم'}` }),
        p.visible === false ? el('span', { class: 'hid', text: 'مخفي' }) : null,
        el('button', { class: 'btn sm', type: 'button', 'aria-label': 'فوق', onclick: () => { move(content.projects.items, i, -1); openProj = -1; draw(); refreshBar(); } }, '↑'),
        el('button', { class: 'btn sm', type: 'button', 'aria-label': 'تحت', onclick: () => { move(content.projects.items, i, 1); openProj = -1; draw(); refreshBar(); } }, '↓'),
        el('button', { class: 'btn sm', type: 'button', onclick: () => { openProj = openProj === i ? -1 : i; draw(); } }, openProj === i ? 'إغلاق' : 'تعديل'));
      const card = el('div', { class: 'proj' }, head);
      if (openProj === i) card.append(projectForm(p, i, draw));
      root.append(card);
    });
    root.append(el('button', { class: 'btn primary', type: 'button', onclick: () => {
      content.projects.items.push({ name: 'مشروع جديد', type: 'نوع المشروع', desc: 'وصف المشروع', tags: [], tech: [], demo: '', github: '', badge: 'لقطة من الموقع المنشور', host: '', shots: [], phone: '', phoneW: 780, phoneH: 1520, visible: true });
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
  return root;
}

// ---------------- inbox ----------------
const wUrl = () => String(content?.contact?.workerUrl || '').replace(/\/+$/, '');
async function ib(path, opts = {}, tok) {
  const r = await fetch(wUrl() + path, { ...opts, headers: { Authorization: `Bearer ${tok || S.ib}`, ...(opts.body ? { 'Content-Type': 'application/json' } : {}) }, cache: 'no-store' });
  if (!r.ok) { const e = new Error(String(r.status)); e.status = r.status; throw e; }
  return r.json();
}
async function loadInbox(silent) {
  if (!wUrl() || !S.ib) return;
  try {
    const d = await ib('/api/messages');
    const by = new Map();
    d.messages.forEach((m) => { if (!by.has(m.vid)) by.set(m.vid, []); by.get(m.vid).push(m); });
    threads = [...by.values()].map((ms) => ms.sort((a, b) => a.ts - b.ts)).sort((a, b) => b[b.length - 1].ts - a[a.length - 1].ts);
    unread = d.unread; updateBadge(); if (tab === 'inbox') { const a = document.activeElement; if (!silent || !(a && a.tagName === 'TEXTAREA')) render(); }
  } catch (e) {
    if (e.status === 401 || e.status === 429) { S.ib = ''; persist(); inboxErr = e.status === 429 ? 'محاولات كتير غلط. استنى ربع ساعة.' : 'الرمز غير صحيح.'; if (tab === 'inbox') render(); }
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
  if (!S.ib) {
    const inp = el('input', { type: 'text', class: 'secret', dir: 'ltr', autocomplete: 'off', autocapitalize: 'off', autocorrect: 'off', spellcheck: 'false', name: 'inbox-admin-code', id: 'ib-token', 'aria-label': 'رمز ADMIN_TOKEN بتاع صندوق الرسائل' });
    const submit = async () => {
      const v = inp.value.trim(); const m = $('#ib-msg');
      if (!v) { toast(m, 'اكتب ADMIN_TOKEN الأول.'); return; }
      if (looksGh(v)) { toast(m, 'ده توكن GitHub مش ADMIN_TOKEN. هنا بتكتب الرمز السري اللي حطيته في Cloudflare للـ Worker.'); return; }
      btn.disabled = true; toast(m, 'جاري التحقق...', true);
      try { await ib('/api/messages', {}, v); S.ib = v; lastTouch = Date.now(); persist(); await loadInbox(true); render(); }
      catch (e) {
        toast(m, e.status === 401 ? 'الرمز غير صحيح. لازم يكون نفس ADMIN_TOKEN المحفوظ كـ Secret على الـ Worker في Cloudflare.' : e.status === 429 ? 'محاولات كتير غلط. استنى ربع ساعة وجرّب تاني.' : e.status === 503 ? 'الـ Worker مفيهوش ADMIN_TOKEN كـ Secret (أو أقل من 16 حرف). ضيفه من Settings > Variables and Secrets (نوع Secret، مش Build variable) وبعدين اعمل Deploy.' : e.status === 404 ? 'الـ Worker ده مش بيرد على /api/messages. راجع رابط الـ Worker.' : e.status ? `الـ Worker رجّع خطأ (${e.status}).` : 'تعذّر الاتصال بالـ Worker. راجع الإنترنت ورابط الـ Worker.');
        btn.disabled = false;
      }
    };
    const btn = el('button', { class: 'btn primary', style: 'margin-top:10px', type: 'button', onclick: submit }, 'تحقّق وافتح');
    inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); submit(); } });
    root.append(el('div', { class: 'card', style: 'max-width:none' }, el('h2', { text: 'فتح الرسائل' }),
      el('label', { for: 'ib-token', text: 'رمز صندوق الرسائل (ADMIN_TOKEN)' }),
      el('p', { class: 'muted', text: 'ده الرمز السري اللي حطيته على الـ Worker في Cloudflare. مش توكن GitHub. مش بيتحفظ في الريبو، وبيفضل 10 دقايق من آخر نشاط.' }), inp, btn, msg));
    return root;
  }
  root.append(el('div', { class: 'row', style: 'margin-bottom:10px' }, el('h2', { class: 'grow', text: `الرسائل (${unread} جديدة)` }),
    el('button', { class: 'btn sm', type: 'button', onclick: () => loadInbox(false) }, 'تحديث'),
    el('button', { class: 'btn sm ghost', type: 'button', onclick: async () => { S.ib = ''; await persist(); threads = []; unread = 0; updateBadge(); render(); } }, 'قفل')), msg);
  if (!threads.length) root.append(el('p', { class: 'muted', text: 'لا توجد رسائل بعد.' }));
  threads.forEach((ms) => {
    const last = ms[ms.length - 1]; const first = ms[0]; const un = ms.filter((m) => !m.read && !m.from_owner).length; const vid = first.vid;
    const name = ms.map((m) => m.name).find(Boolean) || 'زائر'; const contact = ms.map((m) => m.contact).find(Boolean) || '';
    const t = el('div', { class: 'thread' });
    const head = el('div', { class: 'thread-head', role: 'button', tabindex: '0' }, un ? el('span', { class: 'dot' }) : null,
      el('div', { class: 'who' }, el('b', { text: name }), el('small', { text: (contact ? contact + ' · ' : '') + (last.from_owner ? 'ردك: ' : '') + new Date(last.ts).toLocaleString('ar-EG') })), el('span', { class: 'muted', text: `${ms.length}` }));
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
  content: 'M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z M14 3v5h5 M9 13h6 M9 17h6',
  projects: 'M4 4h7v7H4z M13 4h7v7h-7z M4 13h7v7H4z M13 13h7v7h-7z',
  theme: 'M12 3s6 6.5 6 11a6 6 0 0 1-12 0c0-4.5 6-11 6-11z',
  images: 'M4 5h16v14H4z M4 16l5-5 4 4 3-3 4 4 M9 9.5h.01',
  inbox: 'M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12Z',
  publish: 'M12 16V4 M7 9l5-5 5 5 M5 20h14',
};
const svgIcon = (k) => {
  const NS = 'http://www.w3.org/2000/svg';
  const sv = document.createElementNS(NS, 'svg');
  sv.setAttribute('viewBox', '0 0 24 24'); sv.setAttribute('width', '24'); sv.setAttribute('height', '24'); sv.setAttribute('aria-hidden', 'true');
  sv.setAttribute('fill', 'none'); sv.setAttribute('stroke', 'currentColor'); sv.setAttribute('stroke-width', '1.8'); sv.setAttribute('stroke-linecap', 'round'); sv.setAttribute('stroke-linejoin', 'round');
  const p = document.createElementNS(NS, 'path'); p.setAttribute('d', ICON[k]); sv.append(p);
  return sv;
};
const TABS = [['content', 'المحتوى'], ['projects', 'المشاريع'], ['theme', 'الشكل'], ['images', 'الصور'], ['inbox', 'الرسائل'], ['publish', 'نشر']];
function refreshBar() { const d = $('#dirty'); if (d) d.hidden = !dirty(); }
function render() {
  const app = $('#app'); const keep = window.scrollY;
  const views = { content: viewContent, projects: viewProjects, theme: viewTheme, images: viewImages, inbox: viewInbox, publish: viewPublish };
  app.replaceChildren(
    el('div', { class: 'top' }, el('h1', { text: 'لوحة التحكم' }), el('span', { class: 'dirty', id: 'dirty', text: 'تعديلات غير منشورة', hidden: !dirty() }),
      el('a', { class: 'btn sm', href: '../', target: '_blank', rel: 'noopener', text: 'الموقع' }),
      el('button', { class: 'btn sm ghost', type: 'button', onclick: () => { if (!dirty() || confirm('فيه تعديلات غير منشورة. تسجيل الخروج؟')) { forget(); location.reload(); } } }, 'خروج')),
    el('div', { class: 'wrap' }, views[tab]()),
    el('nav', { class: 'tabs', role: 'tablist' }, TABS.map(([k, lb]) => el('button', { role: 'tab', 'aria-selected': String(k === tab), onclick: () => { tab = k; render(); window.scrollTo(0, 0); } }, el('b', {}, svgIcon(k)), lb, k === 'inbox' ? el('span', { class: 'badge', id: 'badge', text: String(unread), hidden: !unread }) : null))));
  if (keep && tab !== 'theme') window.scrollTo(0, keep);
}
window.addEventListener('beforeunload', (e) => { if (dirty()) { e.preventDefault(); e.returnValue = ''; } });

let pollOn = false;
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
    loadInbox(true); if (!pollOn) { pollOn = true; setInterval(() => { if (!document.hidden) loadInbox(true); }, 12000); }
    return true;
  } catch (e) {
    S.gh = '';
    toast(msg, e.fa || (e.status ? `GitHub رجّع خطأ (${e.status}). جرّب تاني.` : 'تعذّر الاتصال بـ GitHub. راجع الإنترنت وجرّب تاني.'));
    return false;
  }
}
async function boot() {
  const form = $('#login-form'); const msg = $('#login-msg'); const tokEl = $('#token'); const btn = $('#login-btn');
  const go = async () => {
    const v = tokEl.value.trim();
    if (!v) { toast(msg, 'اكتب توكن GitHub الأول.'); return; }
    if (!looksGh(v)) { toast(msg, 'ده شكله مش توكن GitHub (توكن GitHub بيبدأ بـ github_pat_). ' + (v.length < 80 ? 'لو ده ADMIN_TOKEN فهو بتاع الرسائل وبيتكتب في تبويب "الرسائل" بعد الدخول.' : '')); return; }
    btn.disabled = true; toast(msg, 'جاري التحقق من التوكن...', true);
    S.gh = v;
    try { if (await enter()) { lastTouch = Date.now(); persist(); tokEl.value = ''; } } finally { btn.disabled = false; }
  };
  form.addEventListener('submit', (e) => { e.preventDefault(); go(); });
  btn.addEventListener('click', (e) => { e.preventDefault(); go(); });
  $('#login').hidden = false;
  if (loadSession()) { toast(msg, 'جاري استعادة الجلسة...', true); if (await enter()) return; persist(); }
}
boot();
})();
