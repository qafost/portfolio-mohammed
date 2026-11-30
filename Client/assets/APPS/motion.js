(() => {
  'use strict';
  // Vanilla motion layer: CSS animations/transitions, IntersectionObserver reveals and one
  // requestAnimationFrame scroll loop for scrubbed effects. No libraries.
  // With prefers-reduced-motion it only splits headings and plays short fades; no scrub, loops or pinning.
  const root = document.documentElement;
  const lite = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const fine = matchMedia('(hover: hover) and (pointer: fine)').matches;
  const q = (s, c = document) => c.querySelector(s);
  const qa = (s, c = document) => [...c.querySelectorAll(s)];
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const io = (cb, opts) => new IntersectionObserver((es, o) => es.forEach((e) => cb(e, o)), opts);

  // ---- Split text by word (Arabic letters must stay joined, so never split by letter) ----
  const splitWords = (el, wrap) => {
    const walk = (node) => [...node.childNodes].forEach((n) => {
      if (n.nodeType === 3) {
        const frag = document.createDocumentFragment();
        n.textContent.split(/(\s+)/).forEach((t) => {
          if (!t.trim()) { frag.append(t); return; }
          const w = document.createElement('span'); w.className = 'w';
          if (wrap) { const i = document.createElement('span'); i.textContent = t; w.append(i); } else w.textContent = t;
          frag.append(w);
        });
        n.replaceWith(frag);
      } else if (n.nodeType === 1) walk(n);
    });
    walk(el);
    return qa('.w', el);
  };

  // Headings: words slide up when they enter.
  const headingObs = io((e, o) => { if (e.isIntersecting) { e.target.classList.add('in'); o.unobserve(e.target); } }, { rootMargin: '0px 0px -12% 0px' });
  qa('.split-words, .section-heading h2').forEach((h) => {
    if (h.dataset.split) return; h.dataset.split = '1';
    splitWords(h, true).forEach((w, i) => w.style.setProperty('--d', (i * 0.07).toFixed(2) + 's'));
    h.classList.add('split-ready');
    headingObs.observe(h);
  });

  // Lazy video: play only while visible.
  const vid = q('.loop-video');
  if (vid) io((e) => {
    if (e.isIntersecting) { if (vid.preload === 'none') vid.preload = 'auto'; const p = vid.play(); if (p && p.catch) p.catch(() => {}); } else vid.pause();
  }).observe(vid);

  if (lite) return;
  root.classList.add('js-motion');

  // ---- Simple reveals (opacity + translate, CSS transitions) ----
  const revealObs = io((e, o) => { if (e.isIntersecting) { e.target.classList.add('in'); o.unobserve(e.target); } }, { rootMargin: '0px 0px -8% 0px' });
  const rv = (sel, vars = {}, stagger = 0) => qa(sel).forEach((el, i) => {
    el.classList.add('rv');
    if (vars.x) el.style.setProperty('--rx', vars.x);
    if (vars.y != null) el.style.setProperty('--ry', vars.y);
    if (stagger) el.style.setProperty('--d', (i % 5 * stagger).toFixed(2) + 's');
    revealObs.observe(el);
  });
  rv('.photo-text > *', { y: '50px' }, 0.15);
  rv('.eyebrow', { x: '40px', y: '0px' });
  rv('.contact-panel', { y: '40px' });
  rv('.contact-email', { y: '20px' });
  const groupObs = io((e, o) => { if (e.isIntersecting) { e.target.classList.add('in'); o.unobserve(e.target); } }, { rootMargin: '0px 0px -15% 0px' });
  qa('.skills-grid').forEach((g) => { qa('.skill-icon', g).forEach((el, i) => el.style.setProperty('--d', (i * 0.1).toFixed(1) + 's')); groupObs.observe(g); });

  // Stat numbers count up.
  qa('.stat strong').forEach((el) => {
    const end = parseInt(el.textContent, 10);
    if (!Number.isFinite(end)) return;
    el.textContent = '00';
    const o = io((e, ob) => {
      if (!e.isIntersecting) return; ob.unobserve(el);
      const t0 = performance.now();
      const step = (t) => {
        const p = clamp((t - t0) / 1400);
        el.textContent = String(Math.round(end * (1 - Math.pow(1 - p, 3)))).padStart(2, '0');
        if (p < 1) requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    }, { rootMargin: '0px 0px -10% 0px' });
    o.observe(el);
  });

  // ---- Scroll-fill text: words light up as you read ----
  const fills = qa('.about-lead, .about-copy, .photo-quote').map((el) => {
    const words = splitWords(el, false); el.classList.add('fill-words'); return { el, words };
  });

  // ---- Scrubbed effects: one rAF loop, reads first then writes ----
  const stage = q('.hero-stage'), portrait = q('.stage-portrait'), stageWord = q('.stage-word');
  const caption = q('.stage-caption');
  const stageVars = [['.stage-grid', '--py', 70, 'px'], ['.stage-orb-a', '--py', -90, 'px'], ['.stage-orb-b', '--py', 80, 'px'], ['.stage-word', '--px', -9, '%']].map(([s, v, a, u]) => [q(s), v, a, u]);
  const ringA = q('.stage-ring-a'), ringB = q('.stage-ring-b');
  const shapes = qa('.shape');
  const bands = q('.bands');
  const bandAnims = [];
  const photoBands = qa('.photo-band').map((b) => ({ b, img: q('.photo-img', b) }));
  const aboutStats = q('.about-stats'), footer = q('.site-footer');
  const cards = () => qa('.project-card').filter((c) => !c.hidden);
  const reel = q('.reel'), track = q('.reel-track');
  let reelDist = 0, reelBar = null, reelPin = null;
  if (reel && track) {
    reel.classList.add('is-pinned');
    reelPin = q('.reel-pin', reel);
    reelBar = document.createElement('div'); reelBar.className = 'reel-bar'; reelBar.innerHTML = '<i></i>'; reelPin.append(reelBar);
  }
  const measureReel = () => {
    if (!reel || !track) return;
    reelDist = Math.max(0, track.scrollWidth - innerWidth + 20);
    reel.style.height = (reelDist + Math.max(reelPin.offsetHeight, innerHeight)) + 'px';
  };

  const cache = new Map();
  const put = (el, key, val, fn) => { if (!el) return; const k = el; const m = cache.get(k) || {}; if (m[key] === val) return; m[key] = val; cache.set(k, m); fn(el, val); };
  const setStyle = (el, prop, val) => put(el, prop, val, (e, v) => { e.style[prop] = v; });
  const setVar = (el, name, val) => put(el, name, val, (e, v) => e.style.setProperty(name, v));
  const r2 = (v) => Math.round(v * 100) / 100;

  let vel = 0, lastY = scrollY, lastT = performance.now(), skewNow = 0;
  const px = { x: 0, tx: 0 };
  let ticking = false;
  const request = () => { if (!ticking) { ticking = true; requestAnimationFrame(tick); } };

  function tick(now) {
    ticking = false;
    const vh = innerHeight, vw = innerWidth;
    const dt = Math.max(1, now - lastT); lastT = now;
    const instV = (scrollY - lastY) / dt * 1000; lastY = scrollY;
    vel = lerp(vel, instV, 0.2);

    // Hero stage opens like a window; parallax layers.
    if (stage) {
      const r = stage.getBoundingClientRect();
      const open = clamp((vh * 0.95 - r.top) / (vh * 0.6));
      setStyle(stage, 'clipPath', `inset(${r2(10 * (1 - open))}% ${r2(5 * (1 - open))}% ${r2(10 * (1 - open))}% ${r2(5 * (1 - open))}% round ${r2(32 * (1 - open))}px)`);
      const p = clamp((vh - r.top) / (vh + r.height));
      setStyle(portrait, 'translate', `0 ${r2(7 * p)}%`);
      stageVars.forEach(([el, v, a, u]) => setVar(el, v, r2(a * p) + u));
      setStyle(ringA, 'scale', r2(lerp(1, 1.25, p)));
      setStyle(ringB, 'scale', r2(lerp(1, 0.9, p)));
      const c = clamp((r.bottom - vh * 0.7) / (vh * -0.5));
      setStyle(caption, 'translate', `0 ${r2(-40 * c)}%`);
      setStyle(caption, 'filter', `opacity(${r2(1 - c)})`);
    }

    // Floating shapes drift up at different speeds.
    const heroR = shapes.length ? q('.hero').getBoundingClientRect() : null;
    if (heroR) {
      const p = clamp(-heroR.top / Math.max(1, heroR.height));
      shapes.forEach((el, i) => setStyle(el, 'translate', `0 ${r2((i + 1) * -40 * p)}%`));
    }

    // Bands and marquee run faster while scrolling; bands skew slightly.
    const speed = 1 + Math.min(Math.abs(vel) / 300, 6);
    bandAnims.forEach((a) => { a.playbackRate = r2(speed); });
    if (bands) {
      const target = clamp(vel / -300, -6, 6);
      skewNow = lerp(skewNow, target, 0.25);
      setStyle(bands, 'transform', `skewX(${r2(skewNow)}deg)`);
    }

    // Photo bands: card opens to full width, image parallax and zoom.
    photoBands.forEach(({ b, img }) => {
      const r = b.getBoundingClientRect();
      const open = clamp((vh * 0.98 - r.top) / (vh * 0.68));
      const o = 1 - open;
      setStyle(b, 'clipPath', `inset(${r2(14 * o)}% ${r2(7 * o)}% round ${r2(30 * o)}px)`);
      const p = clamp((vh - r.top) / (vh + r.height));
      setStyle(img, 'transform', `translate3d(0, ${r2(lerp(-9, 9, p))}%, 0) scale(${r2(lerp(1.12, 1, p))})`);
    });

    // Scroll-fill words.
    fills.forEach(({ el, words }) => {
      const r = el.getBoundingClientRect();
      const n = words.length;
      const prog = clamp((vh * 0.88 - r.top) / Math.max(1, vh * 0.36 + r.height));
      words.forEach((w, i) => setStyle(w, 'opacity', r2(lerp(0.16, 1, clamp(prog * (n + 6) - i, 0, 6) / 6))));
    });

    if (aboutStats) { const r = aboutStats.getBoundingClientRect(); setStyle(aboutStats, 'translate', `0 ${r2(-8 * clamp((vh - r.top) / (vh + r.height)))}%`); }
    if (footer) { const r = footer.getBoundingClientRect(); setStyle(footer, 'translate', `0 ${r2(12 * (1 - clamp((vh - r.top) / Math.max(1, r.height))))}%`); }

    // Project cards: slide in, then sink and dim as the next card slides over.
    const list = cards();
    list.forEach((card, i) => {
      const inner = q('.pc-inner', card), shade = q('.pc-shade', card);
      const a = q('.pv-a', card), b = q('.pv-b', card), ph = q('.pv-phone', card);
      const r = card.getBoundingClientRect();
      const e = clamp((vh * 0.92 - r.top) / (vh * 0.62));
      setStyle(a, 'transform', `scale(${r2(lerp(1.2, 1, e))})`);
      setStyle(ph, 'transform', `translateY(${r2(lerp(28, 0, e))}%) rotate(${r2(lerp(6, 0, e))}deg)`);
      let l = 0;
      const next = list[i + 1];
      if (next) {
        const stuck = parseFloat(getComputedStyle(card).top) || 90;
        l = clamp((vh * 0.88 - next.getBoundingClientRect().top) / Math.max(1, vh * 0.88 - (stuck + 14)));
      }
      setStyle(inner, 'transform', `translateY(${r2(lerp(70, 0, e))}px) scale(${r2(lerp(1, 0.93, l))})`);
      setStyle(inner, 'opacity', r2(lerp(0.2, 1, e)));
      setStyle(shade, 'opacity', r2(l * 0.5));
      if (b) setStyle(b, 'clipPath', `inset(0 0 ${r2(100 * (1 - l))}% 0)`);
    });

    // Reel: sticky section, track slides sideways as you scroll.
    if (reel && track) {
      const r = reel.getBoundingClientRect();
      const p = reelDist ? clamp(-r.top / reelDist) : 0;
      setStyle(track, 'transform', `translate3d(${r2(-p * reelDist)}px,0,0)`);
      setStyle(q('i', reelBar), 'transform', `scaleX(${r2(p)})`);
      qa('.reel-item', track).forEach((it, i) => {
        const ir = it.getBoundingClientRect();
        const t = clamp((vw * 0.98 - ir.left) / (vw * 0.68));
        setStyle(q('img', it), 'transform', `scale(${r2(lerp(1.4, 1, t))})`);
        setStyle(it, 'opacity', r2(lerp(0.25, 1, t)));
        setStyle(it, 'translate', `0 ${r2(lerp(i % 2 ? 10 : -4, 0, t))}%`);
      });
    }

    // Pointer parallax on the hero stage (desktop only), smoothed.
    if (fine) {
      px.x = lerp(px.x, px.tx, 0.08);
      const dx = [['.stage-orb-a', 40], ['.stage-orb-b', -34], ['.stage-grid', 14]];
      dx.forEach(([s, d]) => setVar(q(s), '--px', r2(px.x * d) + 'px'));
      if (Math.abs(px.x - px.tx) > 0.002) request();
    }
    if (Math.abs(vel) > 4 || Math.abs(skewNow) > 0.05) { vel *= 0.9; request(); }
  }

  // Wait for CSS animations to exist before grabbing the band/marquee ones.
  const grabAnims = () => {
    ['.marquee-track', '.band-a .band-track', '.band-b .band-track'].forEach((s) => {
      const el = q(s); if (el && el.getAnimations) el.getAnimations().forEach((a) => bandAnims.push(a));
    });
  };

  addEventListener('scroll', request, { passive: true });
  addEventListener('resize', () => { measureReel(); request(); });
  addEventListener('load', () => { measureReel(); grabAnims(); request(); });
  qa('img[loading="lazy"]').forEach((im) => { if (!im.complete) im.addEventListener('load', () => { measureReel(); request(); }, { once: true }); });
  qa('.filter-button').forEach((btn) => btn.addEventListener('click', () => setTimeout(request, 30)));
  measureReel(); grabAnims(); request();

  if (fine && stage) {
    stage.addEventListener('pointermove', (e) => { const r = stage.getBoundingClientRect(); px.tx = (e.clientX - r.left) / r.width - 0.5; request(); });
    stage.addEventListener('pointerleave', () => { px.tx = 0; request(); });
  }

  // ---- Desktop: magnetic buttons and cursor glow ----
  if (fine) {
    qa('.button-primary, .header-cta').forEach((el) => {
      el.addEventListener('pointermove', (e) => {
        const r = el.getBoundingClientRect();
        el.style.translate = `${(e.clientX - r.left - r.width / 2) * 0.25}px ${(e.clientY - r.top - r.height / 2) * 0.35}px`;
      });
      el.addEventListener('pointerleave', () => { el.style.translate = '0 0'; });
    });
    const glow = q('.cursor-glow');
    if (glow) {
      let gx = 0, gy = 0, tx = 0, ty = 0, run = false;
      const loop = () => {
        gx = lerp(gx, tx, 0.15); gy = lerp(gy, ty, 0.15);
        glow.style.transform = `translate3d(${gx}px,${gy}px,0)`;
        if (Math.abs(gx - tx) + Math.abs(gy - ty) > 0.5) requestAnimationFrame(loop); else run = false;
      };
      addEventListener('pointermove', (e) => { glow.classList.add('on'); tx = e.clientX; ty = e.clientY; if (!run) { run = true; requestAnimationFrame(loop); } }, { passive: true });
      document.addEventListener('pointerleave', () => glow.classList.remove('on'));
    }
  }
})();
