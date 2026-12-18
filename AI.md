# AI.md — Guide for AI agents working on portfolio-mohammed

> **⚠️ This file is out of date (Nov 2026 snapshot).** The site is no longer one
> hand-written `Client/index.html`. It is generated: `node build/render.mjs` reads
> `content/content.json` (Arabic), `content/content.en.json` (English) and
> `src/template.html`, copies the standalone pages from `Client/` (`audit/`,
> `track/`, `manage-*/`), and writes `dist/`. GitHub Actions
> (`.github/workflows/pages.yml`) runs that on every push to `main` and deploys
> `dist/` to Pages. So: edit **content JSON for copy/data**, `src/template.html`
> for markup, `build/render.mjs` for anything structural, `Client/assets/**` for
> CSS/JS. Never edit `dist/`. The file map, line numbers and "no build step"
> claims below describe the Nov 2026 version and will mislead you.

Read this file before you change anything in this repository. It explains what the
project is, how every file and section works, where each value lives, what is
already broken or unfinished, and the rules to follow so your edits stay
consistent with the rest of the code.

- Repository: `qafost/portfolio-mohammed` (public)
- Branch: `main` only. No other branches, no tags, no releases.
- Snapshot this file describes: commit `24c82c3` ("update responsive mobile",
  2026-11-26). Line numbers below refer to that commit.
- Site language: Arabic, RTL. Owner: Mohammed Khaled (محمد خالد), front-end developer.

---

## ملخص بالعربي

- الموقع صفحة واحدة ثابتة (HTML + CSS + JavaScript عادي)، مفيش أي مكتبات خارجية،
  ومفيش `package.json` ولا خطوة build.
- الملفات المهمة: `Client/index.html` (المحتوى)، `Client/assets/STYLING/main.css`
  (المتغيرات والتصميم الأساسي)، `Client/assets/STYLING/responsive.css` (مقاسات
  الشاشات)، `Client/assets/APPS/app.js` (كل التفاعلات).
- التشغيل: افتح `Client/index.html` أو شغّل `python3 -m http.server` جوّه مجلد `Client`.
- قبل النشر لازم تتبدل البيانات التجريبية: `your@email.com`، `github.com/username`،
  `linkedin.com/in/username`، و`https://your-domain.com/` في وسوم SEO.
- مشاكل معروفة: رابط GitHub Pages الرئيسي بيعرض الـ README بدل الموقع (لأن
  `index.html` جوّه `Client/`)، وصورة `og-image.png` مش موجودة، وصورة `personal.png`
  حجمها كبير (524KB)، واسم صورة الشعار فيه أرقام عربية.
- قواعد التعديل: ممنوع تضيف مكتبات أو أدوات build، والنصوص العربية تتعدل في
  `index.html` مش في JavaScript، ومتألّفش بيانات حقيقية (إيميل، أسعار، حسابات)
  من عندك.

---

## 1. What this project is

A single-page static portfolio for a front-end developer. One HTML file, two CSS
files, one JavaScript file, two images. No framework, no bundler, no package
manager, no build step, no server code, no tests, no CI.

Everything the visitor sees is hard-coded in `Client/index.html`. The JavaScript
adds behavior only: theme switching, mobile menu, scroll effects, project
filtering, and a contact form that opens the visitor's mail app. There is no
backend and no database, so the contact form never stores or sends anything by
itself.

Intended deployment: any static host, with `Client/` as the published root.

## 2. Repository map

```
portfolio-mohammed/
├── README.md                          Arabic project description (rendered by GitHub Pages)
├── AI.md                              This file
├── .vscode/
│   ├── extensions.json                Recommends the Live Server extension
│   └── settings.json                  One TypeScript setting, unrelated to the site
└── Client/                            The website. This folder is the site root.
    ├── index.html                     654 lines. All page content and markup
    └── assets/
        ├── APPS/app.js                162 lines. All interactions (one IIFE)
        ├── IMAGES/
        │   ├── personal.png           Portrait, 1489x1404 PNG, 524 KB
        │   └── ٢٠٢٥٠٩٠٢_١٤٥٧٥٧.jpg   Logo/mark, 1280x1280 JPEG, 72 KB (Arabic-Indic digits in the name)
        ├── STYLING/main.css           424 lines. Design tokens + desktop layout
        ├── STYLING/responsive.css     262 lines. Media queries only
        └── project.json               339 bytes. Unused metadata (see note below)
```

Notes:

- `Client/assets/project.json` exists in the repo as metadata for a separate
  gallery (`name`, `desc`, `keyword`, `github`, `demo`, `urlImage`). **No code in
  this site reads it.** Treat it as unused data, not as a data source. If you add
  a project card, edit `index.html`, not this file.
- There is no `.gitignore`, no `LICENSE`, no `favicon`, no `robots.txt`, no sitemap.
- History is short (14 commits) with generic messages ("update"), so `git log` is
  not a reliable guide to intent. Read the code.

## 3. How the page is put together

Load order in `Client/index.html` head:

1. `main.css`, then `responsive.css` (order matters: responsive overrides win).
2. `app.js` with `defer`, so the DOM is ready when it runs.

One page, five anchor sections plus header and footer:

| Section | `id` | Nav label | Purpose |
|---|---|---|---|
| Header | `home-header` (class `site-header`) | — | Sticky bar: brand, theme toggle, menu button, nav, CTA |
| Hero | `home` | الرئيسية | Name, headline, availability badge, portrait art |
| About | `about` | عني | Short bio and three stats |
| Skills | `skills` | مهاراتي | Six skill cards with level bars |
| Projects | `projects` | أعمالي | Filter buttons, one project card, one "coming next" card |
| Contact | `contact` | تواصل | Contact copy, email link, contact form |
| Footer | — | — | Brand, tagline, social links, copyright |

Global structure: `a.skip-link` → `header.site-header` → `main#main` (contains two
`div.page-glow` decorations plus the five sections) → `footer.site-footer` →
`button#back-to-top`.

### Header (`index.html` ~53-112)

- `a.brand` with `img.brand-logo` (the JPEG mark) and `span.brand-name`
  ("محمد خالد" + `small` "مطوّر واجهات أمامية").
- `button#menu.menu-toggle`: two `<span>` bars, `aria-expanded`, `aria-controls="primary-nav"`.
  Hidden on desktop (`display:none`), becomes a flex button at `max-width: 820px`.
- `button#theme-toggle.theme-toggle` with `span.theme-toggle-icon` (☀ / ☾).
- `nav#primary-nav.primary-nav` with five `a.nav-link`; the first has
  `class="nav-link active"` and `aria-current="page"` in the HTML.
- `a.header-cta` ("لنعمل معًا") linking to `#contact`, hidden below 820px.

### Hero (`#home`, ~119-245)

Left column `.hero-copy`: `.availability` badge with `.availability-dot`, `.eyebrow`
greeting with `.wave`, `h1` with a `.gradient-text` span, `.hero-description`,
`.hero-actions` with `.button-primary` and `.button-quiet`, `.hero-footnote`.

Right column `.hero-art`: two decorative `.art-orbit` rings, a `.card-back`
fake code card (`.code-dot` x3, `.code-lines` x5), `.portrait-frame` holding
`.portrait-topline` ("MK / 2025", "● ONLINE"), `img.portrait` (`personal.png`,
inline `onerror` adds `.portrait-fallback`), `.portrait-caption`, `.portrait-spark`;
two `.floating-chip` cards (`.chip-code`, `.chip-responsive`); `.art-index`.
`.scroll-cue` sits at the bottom of the section and links to `#about`.

### About (`#about`, ~248-307)

`.section-heading` with `.eyebrow` + `.section-number` "01", `h2` with
`.muted-heading`; `.about-content` with `.about-lead`, `.about-copy`, `.text-link`;
`.about-stats` with three `.stat` blocks (`01+` مشروع معروض, `100%` اهتمام بالتفاصيل,
and a `.stat-note` with `.stat-star`).

### Skills (`#skills`, ~310-386)

`.heading-row` (title + `.section-side-copy`), then `.skills-grid` with six
`article.skill-card`. Each card: `.skill-icon` (plus a variant class such as
`.html-icon`, `.css-icon`, `.js-icon`, `.responsive-skill`, `.git-icon`,
`.design-icon`), `h3`, `p`, and `.skill-level` containing
`<i style="--level:92%">`. The bar width comes from the inline `--level`
custom property, so changing a level means changing that inline style only.
Section numbers: about = 01, skills = 02, projects = 03, contact = 04.

### Projects (`#projects`, ~389-513)

- `.project-counter` shows `<b id="project-count">01</b> / مشاريع`.
- `.project-filters` with four `.filter-button` buttons: `data-filter="all"`
  (contains a `<span>01</span>`), `html`, `css`, `js`.
- `#projects-grid.projects-grid` with `aria-live="polite"` holds one
  `article.project-card` plus one `div.project-coming`.
- The project card carries `data-technologies="html css js"`. The filter script
  splits that attribute on whitespace and matches it against `data-filter`.
  A card is visible when the filter is `all` or when the token list includes the
  filter value.
- Card internals: `a.project-visual` (links to the full Cloudinary image, opens in
  a new tab, inline `onerror` adds `.project-image-fallback`), `.project-open`,
  `.project-visual-label`, `.project-info` (`.project-type`, `h3`, `.project-year`),
  `.project-description`, `.project-bottom` (`.tag-list` chips + `.project-link`
  that scrolls to `#contact`).
- `.project-coming` is a decorative "next project" panel. It is **not** filtered,
  so it stays visible under every filter. Keep that behavior unless asked otherwise.

### Contact (`#contact`, ~516-591)

`.contact-panel` is a two-column grid: `.contact-copy` (eyebrow, `h2`, paragraph,
`a.contact-email` with `href="mailto:your@email.com"`) and `form#contact-form`
with `#contact-name`, `#contact-email`, `#contact-message`, a submit button, and
`p#form-hint` (`aria-live="polite"`). The form has no `action` or `method`; it is
handled entirely in JavaScript.

### Footer (~596-641)

`a.brand.footer-brand`, a tagline with `.footer-heart`, `.social-links` (GitHub,
LinkedIn, Email), and `.copyright` with `<span id="year">2025</span>` that
JavaScript overwrites with the current year.

## 4. Design system (`main.css`)

All colors, fonts and measurements come from custom properties on `:root`.
The dark theme is the default; the light theme overrides the same names under
`:root[data-theme='light']`.

| Token | Dark (default) | Light |
|---|---|---|
| `--bg` | `#0b0d0d` | `#f5f7f2` |
| `--surface` | `#111514` | `#fff` |
| `--surface-raised` | `#171c1a` | `#edf1e9` |
| `--text` | `#f2f5f1` | `#19211b` |
| `--muted` | `#a0aaa4` | `#59665d` |
| `--subtle` | `#738078` | `#77847b` |
| `--line` | `rgba(222,239,228,.12)` | `rgba(33,51,38,.14)` |
| `--accent` | `#c6f36a` (lime) | `#648d18` |
| `--accent-strong` | `#d5ff82` | `#527810` |
| `--purple` | `#a995ff` | `#715bd0` |

Other tokens: `--font-ar: 'Cairo'`, `--font-en: 'Space Grotesk'`,
`--page-width: 1160px`, `--gutter: clamp(22px, 5vw, 64px)`,
`--ease: cubic-bezier(.2,.75,.25,1)`.

Rules that keep the design coherent:

- Use the tokens. Hard-coded hex values are acceptable only for one-off effects
  that must not change with the theme (for example the gradient stops in
  `.gradient-text`, the portrait gradient, and the small traffic-light dots).
  Every new themed color needs a light-theme override.
- The accent is lime; the secondary accent is purple, used only by the
  `.project-coming` panel.
- Layout width comes from `.section-wrap`
  (`width: min(var(--page-width), calc(100% - var(--gutter) * 2))`), vertical
  rhythm from `.section-block` (`padding-block: 112px` plus a top border).
- Fonts: Cairo for Arabic text and body copy, Space Grotesk for Latin words,
  numbers, labels and icon glyphs (`font: ... var(--font-en)` shorthand).
- Icon glyphs are characters (✳, ▣, ◈, ⌘, ↗, ↙, ↓, ☀, ☾, ●), not images or SVG
  files. Keep using `aria-hidden="true"` on decorative ones.
- Two decorative layers: `body::before` (fixed SVG noise, `opacity:.13` dark /
  `.035` light) and `.page-glow-one/.page-glow-two` (blurred colored circles
  inside `main`).
- Focus is always visible: `:focus-visible` gets a 2px `--accent` outline with 4px
  offset. Do not remove it.
- Modern CSS in use: `color-mix()`, `backdrop-filter`, `100svh`, logical
  properties (`padding-inline`, `margin-inline`, `inset`), `overflow-x: clip`.
  Target current evergreen browsers; do not add polyfills or a build step for them.

## 5. Responsive behavior (`responsive.css`)

Breakpoints are max-width based, defined in this file only:

| Breakpoint | What changes |
|---|---|
| `1024px` | `--gutter: 30px`, tighter header gaps and hero gap, hero art scaled to .92, project grid rebalanced |
| `820px` | `--gutter: 26px`; header becomes compact and left-aligned; menu button appears; nav becomes an absolutely positioned dropdown (`.primary-nav.is-open`); `.header-cta` hidden; hero becomes one column; about, projects and contact become one column |
| `600px` | `--gutter: 20px`; smaller type across all sections; hero actions become a 2-column grid; skills grid becomes 2 columns; contact form becomes one column; footer wraps |
| `380px` | `--gutter: 16px`; brand subtitle hidden; portrait and orbits shrink; chip subtitles hidden; project bottom stacks |

Also: `html { scroll-padding-top }` is 96px on desktop, 76px at 820, 70px at 600,
which compensates for the sticky header when jumping to an anchor. If you change
header height, update `scroll-padding-top` in the same breakpoint.

The mobile menu closes when: a nav link is clicked, the user presses Escape, the
user clicks outside `.site-header`, or the window is wider than 860px (see the
JavaScript note in section 6). The nav dropdown is positioned with
`right/left: var(--gutter)` under the header, so it follows the gutter token.

## 6. JavaScript (`app.js`)

One IIFE with `'use strict'`. No modules, no imports, no globals leaked. Elements
are looked up once at the top; every later use is guarded with `?.` or an `if`, so
the script keeps working if a block is removed from the HTML.

Behavior, in order:

1. **Config**: `const CONTACT_EMAIL = 'your@email.com'` (line 4). This is the
   single source of truth for the contact address.
2. **Copyright year**: `#year` is set to `new Date().getFullYear()`.
3. **Mailto rewrite**: every `a[href="mailto:your@email.com"]` gets its `href`
   replaced with `mailto:${CONTACT_EMAIL}`, and `.contact-email` also gets its
   visible text replaced. Consequence: once you put a real address in
   `CONTACT_EMAIL`, the placeholder links in the HTML are rewritten at runtime, but
   the HTML itself still shows `your@email.com` in view-source and to crawlers.
   When you set a real address, change it in both places.
4. **Theme**: `setTheme(theme, save)` sets `documentElement.dataset.theme`, updates
   the toggle's `aria-label`/`title` and icon (☀ when dark, ☾ when light), updates
   `meta[name="theme-color"]` (`#0b0d0d` / `#f5f7f2`), and stores the choice in
   `localStorage` under `portfolio-theme`. Default is dark. Every `localStorage`
   call is wrapped in `try/catch`, because storage can throw in private modes.
5. **Mobile menu**: toggles `aria-expanded`, `aria-label` and `.is-open` on the nav.
   `closeMenu()` resets all three. Listeners: nav link click, outside click,
   Escape, and `resize` above 860px.
6. **Scroll UI**: on scroll (passive), toggles `.is-scrolled` on the header above
   24px and `.visible` on `#back-to-top` above 520px. Back-to-top scrolls smoothly
   to 0.
7. **Nav highlighting**: an `IntersectionObserver` with
   `rootMargin: '-32% 0px -58% 0px'` marks the nav link whose section is in the
   middle band as `.active` and sets `aria-current="location"` on it.
8. **Scroll reveals**: a second `IntersectionObserver` adds `.reveal` to
   `.section-heading`, `.about-content`, `.about-stats`, `.skill-card`,
   `.project-card`, `.project-coming` and `.contact-panel`, then adds
   `.is-visible` when they enter the viewport (threshold .12). Skill cards get a
   staggered `transitionDelay` of `(index % 6) * 45ms`. Both observers are inside
   an `if ('IntersectionObserver' in window)` guard, so without support the content
   simply appears without animation. Keep that guard: `.reveal` starts at
   `opacity: 0`, so applying it without the observer would hide content.
9. **Project filter**: `applyProjectFilter(filter)` hides cards via the `hidden`
   attribute, updates `#project-count` and the count inside the `all` button,
   toggles `.active` and `aria-pressed` on the buttons. It runs once on load so
   the counters match the actual number of cards.
10. **Contact form**: `preventDefault()`, `reportValidity()`, then builds a
    `mailto:` URL with subject `رسالة جديدة من ${name}` and a body containing
    name, email and message. If `CONTACT_EMAIL` is still the placeholder it shows
    an Arabic hint in `#form-hint` and does nothing else. The email address is
    never stored, and there is no spam protection because there is no server.

Conventions if you edit this file: keep the IIFE and `'use strict'`, keep vanilla
JS with no dependencies, prefer `const`, guard DOM lookups, keep Arabic UI strings
here only for runtime messages (all page copy belongs in `index.html`), and run
`node --check Client/assets/APPS/app.js` after editing.

## 7. Known issues and unfinished work

These are real as of commit `24c82c3`. Fix them when asked; do not silently
"fix" them by inventing data.

1. **The published GitHub Pages URL does not show the site.** Pages is configured
   with source `main` / root, but `index.html` lives in `Client/`. So
   `https://qafost.github.io/portfolio-mohammed/` renders `README.md` through
   Jekyll, while the actual site is at
   `https://qafost.github.io/portfolio-mohammed/Client/`. Options, in order of
   least disruption: add a small root `index.html` that redirects to `Client/`;
   switch Pages to a GitHub Actions workflow that publishes `Client/`; or move the
   site files to `/docs`. Do not move files without checking that every relative
   path still resolves.
2. **Placeholder identity data.** `your@email.com` (HTML line ~537, footer ~631,
   `app.js` line 4), `https://github.com/username` (~623),
   `https://linkedin.com/in/username` (~627), and `https://your-domain.com/` in
   `og:image` (~19), `twitter:image` (~25) and `canonical` (~28). The site must not
   ship with these. Ask the owner for the real values; never guess an address or a
   profile URL.
3. **Missing `og-image.png`.** `assets/IMAGES/og-image.png` is referenced by the
   Open Graph and Twitter tags but does not exist in the repo, and the URL still
   points at `your-domain.com`, so link previews are broken.
4. **No favicon.** No `<link rel="icon">` and no `favicon.ico`, so browsers request
   a missing `/favicon.ico`.
5. **Heavy portrait.** `personal.png` is 524 KB at 1489x1404 while the markup
   declares `width="500" height="600"`. Compress it and/or ship WebP/AVIF with the
   PNG as fallback, and keep the declared size in step with the real aspect ratio.
6. **Arabic-Indic digits in a filename.** `٢٠٢٥٠٩٠٢_١٤٥٧٥٧.jpg` works in modern
   browsers but breaks in some servers, CDNs, build tools and CLI workflows.
   Renaming it to ASCII (for example `logo-mark.jpg`) and updating the two `src`
   references (~59 and ~602) is the safer long-term fix.
7. **Hard-coded years.** The hero says "MK / 2025" (~189) and the project card says
   `2025` (~465), while the footer year is computed. Keep them consistent when the
   content is refreshed.
8. **`aria-current` inconsistency.** The first nav link ships with
   `aria-current="page"`; the script then sets `aria-current="location"` on the
   active section link. Use one value; `location` is the correct one for in-page
   sections.
9. **Breakpoint mismatch between CSS and JS.** The mobile nav is styled up to
   820px, but `app.js` only force-closes the menu above 860px. Between 821 and
   860px the menu button is hidden by CSS while `aria-expanded` can stay `true`.
   Align the JS number with 820 if you touch this.
10. **Unused `project.json`.** Nothing reads it. Either wire the project grid to it
    or leave it alone; do not treat it as the source of project content.
11. **No analytics, no error reporting, no tests, no CI.** Keep it that way unless
    the owner asks; adding a tracker is a privacy decision for him.
12. **Contact form depends on a mail client.** Visitors without a configured mail
    app see nothing happen after submitting. Any real form needs a third-party
    endpoint (Formspree and similar) and the owner's approval.

## 8. How to run, check and deploy

Run locally (no install step):

```bash
cd Client
python3 -m http.server 8000
# then open http://localhost:8000/
```

Or open `Client/index.html` directly, or use the VS Code Live Server extension
(that is what `.vscode/extensions.json` recommends).

Checks before you push:

```bash
node --check Client/assets/APPS/app.js     # syntax of the only script
```

Then in a browser, verify: both themes (toggle, reload, choice persists); every nav
link scrolls to the right section and the active link updates; the mobile menu
opens and closes with the button, Escape, an outside click and a resize; project
filters show the right card and update both counters; the contact form blocks
empty or invalid input and shows the hint; back-to-top appears after scrolling;
layout at 1440, 1024, 820, 600 and 380 px widths; keyboard Tab reaches the skip
link first.

Deployment: the site is plain static files, so the published root must be the
`Client` folder. GitHub Pages today is set to the repository root (see issue 1).
Netlify, Vercel and Cloudflare Pages work with publish directory `Client` and no
build command. All internal paths are relative (`assets/...`), so the site also
works from a subdirectory.

## 9. Rules for editing

1. **Stay dependency-free.** No npm packages, frameworks, CDNs, build tools or
   preprocessors. This project's value is that it is plain HTML, CSS and JS.
2. **Put content in `index.html`.** Arabic copy, section order and card markup live
   there. JavaScript owns behavior only.
3. **CSS goes in two files.** Tokens and desktop/base styles in `main.css`; every
   media query in `responsive.css`. Do not add a new stylesheet.
4. **RTL first.** The document is `dir="rtl"`. Use logical properties
   (`margin-inline`, `padding-inline`, `inset-inline`) for new layout code. The
   existing absolute positions use physical `right`/`left` deliberately for the
   hero art; match the surrounding code in that block.
5. **Use the tokens** from section 4 and add a light-theme override for any new
   themed value.
6. **Never invent data.** No made-up email addresses, phone numbers, social
   profiles, prices, client names, testimonials or project metrics. If content is
   missing, leave the placeholder and report it.
7. **Keep accessibility intact.** `aria-expanded` on the menu, `aria-hidden` on
   decorative glyphs, `alt` on images, labels tied to inputs by `for`/`id`,
   visible focus, the skip link, and the `prefers-reduced-motion` block.
8. **Match the code style.** Two-space indent in HTML and CSS, single quotes and
   semicolons in JS, CSS rules written as one-liners inside dense blocks in
   `main.css` (that is the existing style; do not reformat whole files),
   alphabetical-ish grouping of related rules under `/* Section */` comments.
9. **Small, reversible commits.** Explain what changed and why in the commit
   message; the existing history ("update") is not a model to copy.
10. **Do not change deployment, analytics, DNS or repository settings** without the
    owner's explicit go-ahead.

## 10. Where to change what

| I want to change | Edit |
|---|---|
| Any Arabic text, section order, card markup | `Client/index.html` |
| Contact address | `CONTACT_EMAIL` in `app.js` **and** the `mailto:` links in `index.html` |
| Colors, fonts, radii, page width | `:root` tokens in `main.css` (plus the light block) |
| Spacing of whole sections | `.section-block`, `.section-wrap` in `main.css` |
| Layout at a given screen size | the matching `@media` block in `responsive.css` |
| Skill percentages | the inline `style="--level:…"` on each `.skill-level > i` |
| Add a project card | copy the `article.project-card` block, set `data-technologies` to the filter keys that apply (`html`, `css`, `js`), update `.project-year`, `.project-visual-label` ("SELECTED WORK / 0N"), `.tag-list`, and the `NEXT / 0N` label in `.project-coming`; counters update themselves |
| Add a filter category | add a `.filter-button` with a new `data-filter` value in `index.html`; the script needs no change |
| Add a nav item | add an `a.nav-link` with `href="#id"`; the observer picks it up from `href` |
| Theme behavior, menu behavior, form flow | `app.js` |
| SEO, social preview, canonical URL | head of `index.html` |

## 11. Glossary of key classes

- Layout: `.section-wrap`, `.section-block`, `.section-heading`, `.heading-row`,
  `.section-number`, `.muted-heading`, `.section-side-copy`, `.eyebrow`.
- Header: `.site-header`, `.is-scrolled`, `.brand`, `.brand-logo`, `.brand-name`,
  `.primary-nav`, `.nav-link`, `.active`, `.header-cta`, `.menu-toggle`,
  `.theme-toggle`.
- Hero: `.hero`, `.hero-copy`, `.availability`, `.hero-actions`, `.hero-art`,
  `.art-orbit`, `.card-back`, `.portrait-frame`, `.portrait`, `.portrait-fallback`,
  `.floating-chip`, `.chip-code`, `.chip-responsive`, `.art-index`, `.scroll-cue`.
- About: `.about`, `.about-content`, `.about-lead`, `.about-copy`, `.about-stats`,
  `.stat`, `.stat-note`.
- Skills: `.skills-grid`, `.skill-card`, `.skill-icon`, `.skill-level`.
- Projects: `.project-counter`, `.project-filters`, `.filter-button`,
  `.projects-grid`, `.project-card`, `.project-visual`, `.project-image-fallback`,
  `.project-info`, `.project-bottom`, `.tag-list`, `.project-link`,
  `.project-coming`.
- Contact and footer: `.contact-panel`, `.contact-copy`, `.contact-email`,
  `.contact-form`, `.form-submit`, `.form-hint`, `.site-footer`, `.social-links`,
  `.copyright`, `.back-to-top`.
- Motion: `.reveal`, `.is-visible` (both added by `app.js`).
- Utilities: `.skip-link`, `.page-glow`, `[hidden]`.

---

If something in this file disagrees with the code, the code wins. Update this file
in the same commit that changes the behavior it describes.
