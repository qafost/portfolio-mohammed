// Builds the static site: content/content.json + src/template.html + Client/  ->  dist/
// No dependencies. Run: node build/render.mjs   (CI runs it before every deploy)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, process.env.OUT_DIR || 'dist');
const c = JSON.parse(fs.readFileSync(path.join(ROOT, process.env.CONTENT_FILE || 'content/content.json'), 'utf8'));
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
  const links = (demo ? `<a class="project-link" href="${attr(demo)}" target="_blank" rel="noopener noreferrer">${esc(P.siteLabel || 'الموقع')} ${arrow}</a>` : '')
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
  waOk && `<a href="https://wa.me/${wa}" target="_blank" rel="noopener noreferrer" aria-label="WhatsApp"><svg class="icon" aria-hidden="true" focusable="false"><use href="#i-mail"/></svg><span>WhatsApp</span></a>`,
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
const raw = {
  projects: projectsHtml, skills: skillsHtml, filters: filtersHtml, social: socialHtml, fontUrl, themeCss,
  whatsappBtn: waOk ? `<a class="contact-email contact-wa" href="https://wa.me/${wa}" target="_blank" rel="noopener noreferrer">${esc(c.contact.whatsappLabel || 'واتساب')}${arrow}</a>` : '',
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
fs.rmSync(OUT, { recursive: true, force: true });
fs.cpSync(path.join(ROOT, 'Client'), OUT, { recursive: true });
fs.rmSync(path.join(OUT, 'index.html'), { force: true });
fs.writeFileSync(path.join(OUT, 'index.html'), tpl);
const man = JSON.parse(fs.readFileSync(path.join(ROOT, 'Client/site.webmanifest'), 'utf8'));
man.theme_color = c.theme.light.bg; man.background_color = c.theme.light.bg;
man.name = `${c.brand.name} | ${c.brand.role}`; man.short_name = c.brand.name;
fs.writeFileSync(path.join(OUT, 'site.webmanifest'), JSON.stringify(man, null, 2));
fs.writeFileSync(path.join(OUT, 'build.json'), JSON.stringify({ sha: process.env.GITHUB_SHA || 'local', built: new Date().toISOString() }));
console.log(`built ${items.length} projects, ${skills.length} skills -> ${path.relative(ROOT, OUT)}`);
