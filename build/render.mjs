// Builds the static site: content/content.json + src/template.html + Client/  ->  dist/
// No dependencies. Run: node build/render.mjs   (CI runs it before every deploy)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const EN = process.env.SITE_LANG === 'en';
const OUT = path.join(ROOT, process.env.OUT_DIR || (EN ? 'dist/en' : 'dist'));
const UP = EN ? '../' : '';
const HTML_TAG = EN ? '<html lang="en" dir="ltr">' : '<html lang="ar" dir="rtl">';
const c = JSON.parse(fs.readFileSync(path.join(ROOT, process.env.CONTENT_FILE || (EN ? 'content/content.en.json' : 'content/content.json')), 'utf8'));
const HAS_EN = fs.existsSync(path.join(ROOT, 'content/content.en.json'));
let tpl = fs.readFileSync(path.join(ROOT, 'src/template.html'), 'utf8');

const esc = (v) => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;').replace(/'/g, '&#39;').replace(/\r?\n/g, '<br>');
const escRich = (v) => esc(v).replace(/&lt;span dir=&quot;ltr&quot;&gt;/g, '<span dir="ltr">').replace(/&lt;\/span&gt;/g, '</span>');
const attr = (v) => esc(v).replace(/<br>/g, ' ');
const url = (v) => {
  const x = String(v ?? '').trim();
  if (!x) return '';
  if (/^(https?:\/\/|mailto:|#)/i.test(x)) return x;
  if (/^assets\/[A-Za-z0-9_\-\.\/\u0600-\u06FF]+$/.test(x) && !x.includes('..')) return x;
  return '';
};
const hex = (v, d) => (/^#[0-9a-f]{6}$/i.test(String(v)) ? String(v).toLowerCase() : d);
const pad = (n) => String(n).padStart(2, '0');
const ICONS = new Set(['i-code', 'i-layers', 'i-braces', 'i-devices', 'i-git', 'i-pen', 'i-asterisk', 'i-grid', 'i-user', 'i-home', 'i-mail']);

// ---- derived values
const items = (c.projects?.items || []).filter((p) => p.visible !== false);
const skills = c.skills?.items || [];
const wa = String(c.contact?.whatsapp || '').replace(/\D/g, '');
const waOk = /^\d{8,15}$/.test(wa);
const arrow = '<svg class="icon" aria-hidden="true" focusable="false"><use href="#i-arrow-up-right"/></svg>';
const gh = '<svg class="icon" aria-hidden="true" focusable="false"><use href="#i-github"/></svg>';
const P = c.projects || {};
// Absolute base URL for canonical / og:url tags (content holds it with a trailing slash).
const SITE = (c.site?.url || '').replace(/\/*$/, '/');
const OG_IMG = SITE + 'assets/IMAGES/og-image.jpg';

const slugOf = (p, i) => (/^[a-z0-9-]{2,40}$/.test(String(p.slug || '')) ? p.slug : 'project-' + (i + 1));
const projectsHtml = items.map((p, i) => {
  const shots = (p.shots || []).map(url).filter(Boolean).slice(0, 2);
  const phone = url(p.phone);
  const demo = url(p.demo), code = url(p.github);
  const href = demo || code;
  const label = `${P.previewAria || 'معاينة'} ${p.name || ''}`;
  const cls = ['project-visual', 'pv'];
  if (!shots.length) cls.push('pv-phone-only');
  if (shots.length <= 1) cls.push('pv-single');
  const host = p.host || String(demo || '').replace(/^https?:\/\//, '').replace(/\/$/, '');
  const imgs = shots.map((s, k) => `<img class="pv-${k ? 'b' : 'a'}" src="${attr(s)}" alt="${attr(label)}" width="1920" height="1020" loading="lazy" decoding="async">`).join('');
  const browser = shots.length ? `<div class="pv-browser"><div class="device-bar"><i></i><i></i><i></i><span>${esc(host)}</span></div><div class="pv-screen">${imgs}</div></div>` : '';
  const ph = phone ? `<div class="pv-phone"><span class="phone-notch"></span><img src="${attr(phone)}" alt="" width="${+p.phoneW || 780}" height="${+p.phoneH || 1520}" loading="lazy" decoding="async"></div>` : '';
  const tag = href ? 'a' : 'div';
  const hrefAttr = href ? ` href="${attr(href)}" target="_blank" rel="noopener noreferrer"` : '';
  const slug = slugOf(p, i);
  const links = `<a class="project-link" href="p/${slug}/">${esc(P.detailLabel || 'التفاصيل')} ${arrow}</a>` + (demo ? `<a class="project-link" href="${attr(demo)}" target="_blank" rel="noopener noreferrer">${esc(P.siteLabel || 'الموقع')} ${arrow}</a>` : '')
    + (code ? `<a class="project-link project-link-quiet" href="${attr(code)}" target="_blank" rel="noopener noreferrer">${esc(P.codeLabel || 'الكود')} ${gh}</a>` : '');
  return `        <article class="project-card" data-technologies="${attr((p.tech || []).join(' '))}">
          <div class="pc-inner">
            <${tag} class="${cls.join(' ')}"${hrefAttr} aria-label="${attr(label)}">
              ${browser}${ph}
              <span class="project-open" aria-hidden="true">${arrow}</span>
              <span class="pv-badge">${esc(p.badge || '')}</span>
              <span class="project-visual-label">${esc(P.projectWord || 'مشروع')} ${pad(i + 1)}</span>
            </${tag}>
            <div class="project-body">
              <div class="project-info"><div><span class="project-type">${esc(p.type || '')}</span><h3>${esc(p.name || '')}</h3></div></div>
              <p class="project-description">${escRich(p.desc || '')}</p>
              <div class="project-bottom">
                <div class="tag-list">${(p.tags || []).map((t) => `<span${/\+/.test(t) ? ' dir="ltr"' : ''}>${esc(t)}</span>`).join('')}</div>
                <div class="project-links">${links}</div>
              </div>
            </div>
          </div>
        </article>`;
}).join('\n\n');

const skillsHtml = skills.map((s) => `        <article class="skill-card">
          <span class="skill-icon"><svg class="icon" aria-hidden="true" focusable="false"><use href="#${ICONS.has(s.icon) ? s.icon : 'i-code'}"/></svg></span>
          <h3>${esc(s.name)}</h3>
          <p>${esc(s.desc)}</p>
        </article>`).join('\n\n');

const filtersHtml = (P.filters || []).map((f) => `<button class="filter-button" type="button" data-filter="${attr(f.key)}"${/\+/.test(f.label) ? ' dir="ltr"' : ''}>${esc(f.label)}</button>`).join('\n        ');

const social = c.social || {};
const socialHtml = [
  social.github && `<a href="${attr(url(social.github))}" target="_blank" rel="noopener noreferrer" aria-label="GitHub"><svg class="icon" aria-hidden="true" focusable="false"><use href="#i-github"/></svg><span>GitHub</span></a>`,
  social.linkedin && `<a href="${attr(url(social.linkedin))}" target="_blank" rel="noopener noreferrer" aria-label="LinkedIn"><svg class="icon" aria-hidden="true" focusable="false"><use href="#i-linkedin"/></svg><span>LinkedIn</span></a>`,
  c.contact?.email && `<a href="mailto:${attr(c.contact.email)}" aria-label="البريد الإلكتروني"><svg class="icon" aria-hidden="true" focusable="false"><use href="#i-mail"/></svg><span>${esc(c.footer?.emailLabel || 'Email')}</span></a>`,
  waOk && `<a href="https://wa.me/${wa}" target="_blank" rel="noopener noreferrer" aria-label="WhatsApp"><svg class="icon" aria-hidden="true" focusable="false"><use href="#i-chat"/></svg><span>WhatsApp</span></a>`,
].filter(Boolean).join('\n      ');

// ---- theme
const FONTS = {
  'Alexandria': '200;300;400;500;600', 'Cairo': '300;400;500;600', 'Tajawal': '300;400;500;700',
  'Almarai': '300;400;700', 'IBM Plex Sans Arabic': '300;400;500;600', 'Noto Kufi Arabic': '300;400;500;600',
};
const T = c.theme || {};
const font = FONTS[T.font] ? T.font : 'Alexandria';
const fontUrl = `https://fonts.googleapis.com/css2?family=${font.replace(/ /g, '+')}:wght@${FONTS[font]}&family=Instrument+Serif:ital@0;1&display=swap`;
const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)).join(', ');
const DEF = {
  light: { bg: '#f4f1ea', bg2: '#ebe7dd', text: '#161815', muted: '#5d6159', accent: '#2c5a45', onAccent: '#f4f1ea' },
  dark: { bg: '#121311', bg2: '#1a1c19', text: '#efede6', muted: '#a3a69d', accent: '#a6d6bb', onAccent: '#0f1a14' },
};
const themeVars = (mode, a) => {
  const t = Object.fromEntries(Object.keys(DEF[mode]).map((k) => [k, hex(T[mode]?.[k], DEF[mode][k])]));
  c.theme = c.theme || {}; c.theme[mode] = t;
  return `--bg:${t.bg};--bg-2:${t.bg2};--text:${t.text};--muted:${t.muted};--accent:${t.accent};--on-accent:${t.onAccent};--accent-soft:rgba(${rgb(t.accent)},${a});--line:rgba(${rgb(t.text)},.13);`;
};
const themeCss = `:root{--font-ar:'${font}',system-ui,sans-serif;${themeVars('dark', '.12')}}:root[data-theme='light']{${themeVars('light', '.09')}}`;

// ---- context + render
const ctx = JSON.parse(JSON.stringify(c));
// Worker URL must be a real https URL; anything else counts as "not configured" (chat hidden, form uses mail).
const cleanWorker = (v) => {
  try { const u = new URL(String(v || '').trim()); return u.protocol === 'https:' && u.hostname.includes('.') ? u.origin : ''; } catch (_) { return ''; }
};
if (ctx.contact) ctx.contact.workerUrl = cleanWorker(ctx.contact.workerUrl);
ctx.projects = { ...ctx.projects, count: pad(items.length) };
ctx.skills = { ...ctx.skills, count: pad(skills.length) };
ctx.contact = { ...ctx.contact, hintShown: ctx.contact?.workerUrl ? (ctx.contact.hintWorker || '') : (ctx.contact?.hint || '') };
ctx.chat = { ...ctx.chat, on: !!(ctx.contact?.workerUrl && ctx.chat?.enabled !== false) };
ctx.site = { ...ctx.site, url: ctx.site?.url || '' };
const B = c.blog || {};
const posts = (B.items || []).filter((b) => b && b.title && b.visible !== false)
  .map((b, i) => ({ ...b, slug: /^[a-z0-9-]{2,60}$/.test(String(b.slug || '')) ? b.slug : 'post-' + (i + 1) }))
  .sort((x, y) => String(y.date || '').localeCompare(String(x.date || '')));
const blogOn = !EN && B.enabled !== false; // shown even with no posts yet (empty state)
// ---- services section (hidden when disabled or empty)
const S = c.services || {};
const svcItems = (S.items || []).filter((s) => s && s.name);
const svcOn = S.enabled !== false && svcItems.length > 0;
const servicesSection = svcOn ? `    <section class="services section-wrap section-block" id="services">
      <div class="section-heading heading-row">
        <div>
          <p class="eyebrow"><span class="section-number">04</span> ${esc(S.eyebrow)}</p>
          <h2>${esc(S.title1)} <span class="muted-heading">${esc(S.title2)}</span></h2>
        </div>
        <p class="section-side-copy">${esc(S.side)}</p>
      </div>
      <div class="svc-grid">
${svcItems.map((s) => `        <article class="svc-card"><h3>${esc(s.name)}</h3><p>${esc(s.desc)}</p><div class="svc-foot"><span class="svc-price"><small>${esc(S.priceLabel || 'السعر')}</small> ${esc(String(s.price || '').trim() || S.priceOnRequest || 'حسب المشروع')}</span><a class="text-link" href="#contact">${esc(S.cta || 'اطلب عرض سعر')}</a></div></article>`).join('\n')}
      </div>
    </section>` : '';
const blogSection = blogOn && posts.length ? `    <section class="blog-home section-wrap section-block" id="blog">
      <div class="section-heading heading-row">
        <div>
          <p class="eyebrow">${esc(B.title || 'المدونة')}</p>
          <h2>${esc(B.homeTitle1 || 'آخر')} <span class="muted-heading">${esc(B.homeTitle2 || 'المقالات.')}</span></h2>
        </div>
        <a class="text-link" href="blog/">${esc(B.allLabel || 'كل المقالات')}</a>
      </div>
      <div class="svc-grid">
${posts.slice(0, 3).map((b) => `        <a class="svc-card blog-card" href="blog/${b.slug}/"><span class="svc-price"><small>${esc(b.date || '')}</small></span><h3>${esc(b.title)}</h3>${b.summary ? `<p>${esc(b.summary)}</p>` : ''}</a>`).join('\n')}
      </div>
    </section>` : '';
// ---- free audit tool (standalone Arabic page under /audit/, promo + links on the AR site)
const A = c.audit || {};
const auditEnabled = A.enabled !== false;
const auditNav = auditEnabled ? `<a class="nav-link" href="audit/">${esc(c.nav?.audit || (EN ? 'Free audit' : 'فحص مجاني'))}</a>` : '';
const auditTab = auditEnabled ? `<a class="sheet-link" href="audit/"><svg class="icon" aria-hidden="true" focusable="false"><use href="#i-gauge"/></svg><span>${esc(c.nav?.audit || A.tabLabel || (EN ? 'Audit' : 'فحص مجاني'))}</span></a>` : '';
const auditFooter = auditEnabled && !EN ? `<p><a href="audit/">${esc(c.nav?.audit || 'فحص مجاني')}</a></p>` : '';
const auditPromo = auditEnabled && !EN ? `    <section class="audit-promo section-wrap section-block" id="audit">
      <div class="section-heading heading-row">
        <div>
          <p class="eyebrow">${esc(A.eyebrow || 'أداة مجانية')}</p>
          <h2>${esc(A.title1 || 'موقعك بطيء؟')} <span class="muted-heading">${esc(A.title2 || 'اعرف ليه.')}</span></h2>
        </div>
        <p class="section-side-copy">${esc(A.lead || '')}</p>
      </div>
      <a class="button button-primary" href="audit/">${esc(A.button || 'افحص موقعك مجانًا')} <svg class="icon" aria-hidden="true" focusable="false"><use href="#i-arrow-up-right"/></svg></a>
    </section>` : '';
const waMsg = encodeURIComponent(String(c.contact?.waMessage || '').slice(0, 400));
// Each language declares itself as canonical and lists the other as an alternate.
const canonicalUrl = SITE + (EN ? 'en/' : '');
ctx.ogLocale = EN ? 'en_US' : 'ar_EG';
ctx.hasEn = HAS_EN;
const waFloat = waOk && c.contact?.waFloat !== false ? `<a class="wa-float" href="https://wa.me/${wa}${waMsg ? '?text=' + waMsg : ''}" target="_blank" rel="noopener noreferrer" aria-label="${attr(c.contact.waFloatLabel || 'واتساب')}"><svg class="icon" aria-hidden="true" focusable="false"><use href="#i-wa"/></svg><span>${esc(c.contact.waFloatLabel || 'واتساب')}</span></a>` : '';
// Visible site version: content.site.version wins, else the VERSION file (the admin app can overwrite content without this key).
const fileVersion = fs.existsSync(path.join(ROOT, 'VERSION')) ? fs.readFileSync(path.join(ROOT, 'VERSION'), 'utf8').trim() : '';
ctx.site = { ...ctx.site, version: ctx.site?.version || fileVersion };
ctx.contact.number = svcOn ? '05' : '04';
const raw = {
  servicesSection, blogSection, langToggle: HAS_EN ? (EN ? '<a class="lang-toggle" href="../" hreflang="ar" lang="ar" aria-label="العربية">عربي</a>' : '<a class="lang-toggle" href="en/" hreflang="en" lang="en" aria-label="English">EN</a>') : '', blogHeroBtn: blogOn ? `<a class="button button-quiet blog-btn" href="blog/">${esc(B.title || 'المدونة')} <svg class="icon" aria-hidden="true" focusable="false"><use href="#i-pen"/></svg></a>` : '', blogTab: blogOn ? `<a class="sheet-link" href="blog/"><svg class="icon" aria-hidden="true" focusable="false"><use href="#i-pen"/></svg><span>${esc(B.title || 'المدونة')}</span></a>` : '', blogFooter: blogOn ? `<p><a href="blog/">${esc(B.title || 'المدونة')}</a></p>` : '', blogNav: blogOn ? `<a class="nav-link" href="blog/">${esc(B.title || 'المدونة')}</a>` : '', servicesNav: svcOn ? `<a class="nav-link" href="#services">${esc(c.nav?.services || 'خدماتي')}</a>` : '', waFloat,
  auditNav, auditTab, auditFooter, auditPromo,
  projects: projectsHtml, skills: skillsHtml, filters: filtersHtml, social: socialHtml, fontUrl, themeCss,
  whatsappBtn: waOk ? `<a class="contact-email contact-wa" href="https://wa.me/${wa}" target="_blank" rel="noopener noreferrer">${esc(c.contact.whatsappLabel || 'واتساب')}${arrow}</a>` : '',
  canonicalUrl,
};
const get = (o, k) => k.split('.').reduce((a, b) => (a == null ? a : a[b]), o);

tpl = tpl.replace(/\{\{#if ([\w.]+)\}\}([\s\S]*?)\{\{\/if\}\}/g, (_, k, body) => (get(ctx, k) ? body : ''));
tpl = tpl.replace(/\{\{\{([\w.]+)\}\}\}/g, (_, k) => { if (!(k in raw)) throw new Error('unknown raw key ' + k); return raw[k]; });
tpl = tpl.replace(/\{\{([\w.]+)\}\}/g, (_, k) => {
  const v = get(ctx, k);
  if (v === undefined || v === null) throw new Error('missing content key ' + k);
  if (/^images\.(logo|portrait)$/.test(k) && /[^\u0000-\u007f]|assets/.test(String(v)) && k.indexOf('Alt') < 0) return attr(url(v));
  if (k === 'site.url') return attr(url(v));
  return esc(v);
});
if (/\{\{|\}\}/.test(tpl)) throw new Error('unresolved placeholder left in template');

// ---- write dist
const BUST = Date.now().toString(36);
tpl = tpl.replace(/(assets\/(?:STYLING|APPS)\/[\w.-]+\.(?:css|js))/g, `$1?v=${BUST}`);
if (EN) {
  tpl = tpl.replace('<html lang="ar" dir="rtl">', HTML_TAG).replace('أنا <b>', "I'm <b>").replace('</b>،', '</b>,').replace('aria-label="تفعيل الوضع الليلي"', 'aria-label="Toggle dark mode"').replace('aria-label="العودة إلى الأعلى"', 'aria-label="Back to top"').replace('aria-label="خلفية"', 'aria-label="Background"').replace(/(["'(])(assets\/|site\.webmanifest|audit\/)/g, '$1../$2');
  fs.rmSync(OUT, { recursive: true, force: true }); fs.mkdirSync(OUT, { recursive: true });
} else {
  fs.rmSync(OUT, { recursive: true, force: true });
  fs.cpSync(path.join(ROOT, 'Client'), OUT, { recursive: true });
  fs.rmSync(path.join(OUT, 'index.html'), { force: true });
}
fs.writeFileSync(path.join(OUT, 'index.html'), tpl);

// ---- project detail pages: dist/p/<slug>/index.html (standalone, no site JS needed)
const detailCss = `*{box-sizing:border-box;margin:0}body{font-family:var(--font-ar);background:var(--bg);color:var(--text);line-height:1.8;-webkit-font-smoothing:antialiased}
a{color:inherit}.wrap{max-width:860px;margin:0 auto;padding:24px 20px 80px}
.top{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:8px 0 28px}
.back{display:inline-flex;align-items:center;gap:8px;text-decoration:none;border:1px solid var(--line);border-radius:999px;padding:10px 18px;font-size:15px}
.brand-s{font-weight:500;text-decoration:none}
.type{color:var(--muted);font-size:15px}h1{font-size:clamp(30px,6vw,52px);font-weight:300;line-height:1.3;margin:8px 0 16px}
.lead{font-size:18px;color:var(--muted);max-width:60ch}
.shots{display:grid;gap:16px;margin:32px 0}.shots img{width:100%;height:auto;border-radius:16px;border:1px solid var(--line);display:block}
.blk{border-top:1px solid var(--line);padding:24px 0}.blk h2{font-size:15px;font-weight:500;color:var(--muted);margin-bottom:8px}.blk p{font-size:17px;max-width:65ch}
.tags{display:flex;flex-wrap:wrap;gap:8px}.tags span{border:1px solid var(--line);border-radius:999px;padding:4px 14px;font-size:14px}
.acts{display:flex;flex-wrap:wrap;gap:12px;margin-top:28px}.btn{display:inline-flex;align-items:center;min-height:48px;padding:0 24px;border-radius:999px;text-decoration:none;font-weight:500;border:1px solid var(--line)}
.btn.p{background:var(--accent);color:var(--on-accent);border-color:var(--accent)}`;
const detailPage = (p, i) => {
  const shots = (p.shots || []).map(url).filter(Boolean).slice(0, 2);
  const demo = url(p.demo), code = url(p.github);
  const block = (label, text) => (String(text || '').trim() ? `<section class="blk"><h2>${esc(label)}</h2><p>${esc(text)}</p></section>` : '');
  const title = `${p.name || ''} | ${c.brand?.name || ''}`;
  const desc = String(p.desc || '').replace(/<[^>]+>/g, '').slice(0, 200);
  return `<!doctype html>
${HTML_TAG}<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title><meta name="description" content="${attr(desc)}">
<meta property="og:title" content="${attr(title)}"><meta property="og:description" content="${attr(desc)}">
<meta property="og:type" content="article"><meta property="og:image" content="${OG_IMG}"><meta property="og:url" content="${SITE}${EN ? 'en/' : ''}p/${slugOf(p, i)}/">
<meta name="twitter:card" content="summary_large_image"><meta name="twitter:image" content="${OG_IMG}">
<link rel="canonical" href="${SITE}${EN ? 'en/' : ''}p/${slugOf(p, i)}/">
<link rel="stylesheet" href="${fontUrl}"><script>try{document.documentElement.dataset.theme=localStorage.getItem('portfolio-theme')==='dark'?'dark':'light'}catch(e){document.documentElement.dataset.theme='light'}</script>
<style>${themeCss}${detailCss}</style></head><body><div class="wrap">
<div class="top"><a class="back" href="../../#projects">&rarr; ${esc(P.backLabel || 'كل الأعمال')}</a><a class="brand-s" href="../../">${esc(c.brand?.name || '')}</a></div>
<p class="type">${esc(p.type || '')}</p><h1>${esc(p.name || '')}</h1><p class="lead">${escRich(p.desc || '')}</p>
<div class="shots">${shots.map((s) => `<img src="${UP}../../${attr(s)}" alt="${attr(p.name || '')}" loading="lazy">`).join('')}</div>
${block(P.problemLabel || 'المشكلة', p.problem)}${block(P.roleLabel || 'اللي عملته', p.role)}${block(P.resultLabel || 'النتيجة', p.result)}
${(p.tags || []).length ? `<section class="blk"><h2>${esc(P.techLabel || 'التقنيات')}</h2><div class="tags">${(p.tags || []).map((t) => `<span${/\+/.test(t) ? ' dir="ltr"' : ''}>${esc(t)}</span>`).join('')}</div></section>` : ''}
<div class="acts">${demo ? `<a class="btn p" href="${attr(demo)}" target="_blank" rel="noopener noreferrer">${esc(P.siteLabel || 'الموقع')} &#8599;</a>` : ''}${code ? `<a class="btn" href="${attr(code)}" target="_blank" rel="noopener noreferrer">${esc(P.codeLabel || 'الكود')}</a>` : ''}<a class="btn" href="../../#contact">${esc(c.hero?.contactBtn || 'تواصل')}</a></div>
</div></body></html>`;
};
for (const [i, p] of items.entries()) {
  const dir = path.join(OUT, 'p', slugOf(p, i));
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'index.html'), detailPage(p, i));
}
// ---- blog: dist/blog/index.html + dist/blog/<slug>/index.html (hidden until there is at least one published post)
const blogCss = detailCss + `.head{padding-bottom:24px;border-bottom:1px solid var(--line);margin-bottom:32px}.head h1{margin:0 0 12px}.head .lead{margin:0}
.post{position:relative;display:block;text-decoration:none;border:1px solid var(--line);border-radius:22px;padding:24px;margin-bottom:16px;transition:border-color .25s}
.post:hover{border-color:var(--accent)}.post:hover h2{color:var(--accent)}
.post h2{font-size:24px;font-weight:400;margin:8px 0 8px;transition:color .25s}.post p{color:var(--muted);margin:0;max-width:58ch}
.post .go{position:absolute;inset-inline-end:24px;top:26px;color:var(--subtle);font-size:18px;line-height:1}.post .go{display:none}@media(max-width:640px){.post .go{display:block}}
.date{color:var(--muted);font-size:14px}.body p{font-size:18px;max-width:65ch;margin-bottom:18px}`;
const blogShell = (title, desc, back, inner, canonical = '') => `<!doctype html>
<html lang="ar" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title><meta name="description" content="${attr(desc)}"><meta property="og:title" content="${attr(title)}">
<meta property="og:description" content="${attr(desc)}"><meta property="og:type" content="article"><meta property="og:image" content="${OG_IMG}">
<meta name="twitter:card" content="summary_large_image"><meta name="twitter:image" content="${OG_IMG}">
${canonical ? `<meta property="og:url" content="${attr(canonical)}"><link rel="canonical" href="${attr(canonical)}">` : ''}
<link rel="stylesheet" href="${fontUrl}"><script>try{document.documentElement.dataset.theme=localStorage.getItem('portfolio-theme')==='dark'?'dark':'light'}catch(e){document.documentElement.dataset.theme='light'}</script>
<style>${themeCss}${blogCss}</style></head><body><div class="wrap">
<div class="top"><a class="back" href="${back[0]}">&rarr; ${esc(back[1])}</a><a class="brand-s" href="${back[2]}">${esc(c.brand?.name || '')}</a></div>
${inner}</div></body></html>`;
if (blogOn) {
  const emptyMsg = `<p class="lead" style="margin-top:8px">${esc(B.empty || 'لسه مفيش مقالات. أول مقال جاي قريبًا.')}</p>`;
  const list = !posts.length ? emptyMsg : posts.map((b) => `<a class="post" href="${b.slug}/"><span class="date">${esc(b.date || '')}</span><h2>${esc(b.title)}</h2>${b.summary ? `<p>${esc(b.summary)}</p>` : ''}<span class="go" aria-hidden="true">&larr;</span></a>`).join('');
  fs.mkdirSync(path.join(OUT, 'blog'), { recursive: true });
  fs.writeFileSync(path.join(OUT, 'blog', 'index.html'), blogShell(`${B.title || 'المدونة'} | ${c.brand?.name || ''}`, B.intro || '', ['../', 'الرئيسية', '../'],
    `<div class="head"><h1>${esc(B.title || 'المدونة')}</h1>${B.intro ? `<p class="lead">${esc(B.intro)}</p>` : ''}</div><div class="list">${list}</div>`, SITE + 'blog/'));
  for (const b of posts) {
    const dir = path.join(OUT, 'blog', b.slug); fs.mkdirSync(dir, { recursive: true });
    const paras = String(b.body || '').split(/\n\s*\n/).map((t) => t.trim()).filter(Boolean).map((t) => `<p>${esc(t).replace(/\n/g, '<br>')}</p>`).join('');
    const postDesc = String(b.summary || b.body || '').replace(/\s+/g, ' ').trim().slice(0, 180);
    fs.writeFileSync(path.join(dir, 'index.html'), blogShell(`${b.title} | ${c.brand?.name || ''}`, postDesc, ['../', B.title || 'المدونة', '../../'],
      `<p class="date">${esc(b.date || '')}</p><h1>${esc(b.title)}</h1><div class="body" style="margin-top:24px">${paras}</div>`, `${SITE}blog/${b.slug}/`));
  }
}
// ---- audit tool + client tracking: inject build-time values into the standalone pages copied from Client/
if (!EN) {
  if (!auditEnabled) fs.rmSync(path.join(OUT, 'audit'), { recursive: true, force: true });
  const inject = { __WORKER_URL__: ctx.contact.workerUrl || '', __WA_NUMBER__: waOk ? wa : '', __PSI_KEY__: /^AIza[\w-]{20,}$/.test(String(A.psiKey || '')) ? String(A.psiKey) : '', __FONT_URL__: fontUrl, __THEME_CSS__: themeCss, __BRAND__: c.brand?.name || '', __BUST__: BUST };
  for (const rel of ['audit/index.html', 'audit/audit.js', 'track/index.html', 'track/track.js']) {
    const pp = path.join(OUT, rel);
    if (!fs.existsSync(pp)) continue;
    let txt = fs.readFileSync(pp, 'utf8');
    for (const [k, v] of Object.entries(inject)) txt = txt.split(k).join(String(v));
    fs.writeFileSync(pp, txt);
  }
}
if (EN) { console.log('built EN'); process.exit(0); }
const man = JSON.parse(fs.readFileSync(path.join(ROOT, 'Client/site.webmanifest'), 'utf8'));
man.theme_color = c.theme.light.bg; man.background_color = c.theme.light.bg;
man.name = `${c.brand.name} | ${c.brand.role}`; man.short_name = c.brand.name;
fs.writeFileSync(path.join(OUT, 'site.webmanifest'), JSON.stringify(man, null, 2));
fs.writeFileSync(path.join(OUT, 'build.json'), JSON.stringify({ sha: process.env.GITHUB_SHA || 'local', built: new Date().toISOString() }));
if (HAS_EN && !EN) { const { execFileSync } = await import('node:child_process'); execFileSync(process.execPath, [fileURLToPath(import.meta.url)], { env: { ...process.env, SITE_LANG: 'en' }, stdio: 'inherit' }); }

// ---- sitemap.xml + robots.txt (single copy at the site root, written after the EN pages exist)
{
  const urls = [''];
  if (HAS_EN) urls.push('en/');
  if (auditEnabled) urls.push('audit/');
  if (blogOn) { urls.push('blog/'); posts.forEach((b) => urls.push(`blog/${b.slug}/`)); }
  items.forEach((p, i) => { urls.push(`p/${slugOf(p, i)}/`); if (HAS_EN) urls.push(`en/p/${slugOf(p, i)}/`); });
  const today = new Date().toISOString().slice(0, 10);
  const body = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n`
    + urls.map((u) => `  <url><loc>${SITE}${u}</loc><lastmod>${today}</lastmod></url>`).join('\n') + '\n</urlset>\n';
  fs.writeFileSync(path.join(OUT, 'sitemap.xml'), body);
  fs.writeFileSync(path.join(OUT, 'robots.txt'), `User-agent: *\nAllow: /\nDisallow: /manage-e8rim83eyw/\nDisallow: /track/\n\nSitemap: ${SITE}sitemap.xml\n`);
  console.log(`sitemap: ${urls.length} urls`);
}
console.log(`built ${items.length} projects, ${skills.length} skills -> ${path.relative(ROOT, OUT)}`);
