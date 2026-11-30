(() => {
  'use strict';
  // Extra GSAP layer: shapes, split headings, device mockups, typing code, big bands, cursor glow.
  const root = document.documentElement;
  if (!window.gsap || !window.ScrollTrigger) return;
  const { gsap, ScrollTrigger } = window;
  gsap.registerPlugin(ScrollTrigger);
  const lite = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const fine = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  const q = (s, c = document) => c.querySelector(s);
  const qa = (s, c = document) => [...c.querySelectorAll(s)];

  // Lazy images change page height after load: keep ScrollTrigger positions fresh.
  let rt; const refresh = () => { clearTimeout(rt); rt = setTimeout(() => ScrollTrigger.refresh(), 150); };
  qa('img[loading="lazy"]').forEach((im) => { if (!im.complete) im.addEventListener('load', refresh, { once: true }); });
  window.addEventListener('resize', refresh);

  // ---- Split headings by word (Arabic letters must stay joined, so never split by letter) ----
  qa('.split-words, .section-heading h2').forEach((h) => {
    if (h.dataset.split) return; h.dataset.split = '1';
    const walk = (node) => [...node.childNodes].forEach((n) => {
      if (n.nodeType === 3) {
        const frag = document.createDocumentFragment();
        n.textContent.split(/(\s+)/).forEach((t) => {
          if (!t.trim()) { frag.append(t); return; }
          const w = document.createElement('span'); w.className = 'w';
          const i = document.createElement('span'); i.textContent = t; w.append(i); frag.append(w);
        });
        n.replaceWith(frag);
      } else if (n.nodeType === 1) walk(n);
    });
    walk(h);
    const inner = qa('.w > span', h);
    if (lite) { gsap.set(inner, { opacity: 0 }); ScrollTrigger.create({ trigger: h, start: 'top 88%', once: true, onEnter: () => gsap.to(inner, { opacity: 1, duration: .6, stagger: .06 }) }); return; }
    gsap.set(inner, { yPercent: 110 });
    ScrollTrigger.create({ trigger: h, start: 'top 88%', once: true,
      onEnter: () => gsap.to(inner, { yPercent: 0, duration: .9, ease: 'power4.out', stagger: .08 }) });
  });

  // ---- Typing code card (runs in lite mode too, it is short and not moving layout) ----
  const code = q('#typed-code');
  if (code) {
    const text = code.dataset.text; const o = { n: 0 };
    if (lite) code.textContent = text;
    else ScrollTrigger.create({ trigger: '.code-card', start: 'top 85%', once: true,
      onEnter: () => gsap.to(o, { n: text.length, duration: 3.2, ease: 'none', onUpdate: () => { code.textContent = text.slice(0, Math.round(o.n)); } }) });
  }

  // ---- Lazy video: play only while visible ----
  const vid = q('.loop-video');
  if (vid) {
    ScrollTrigger.create({ trigger: vid, start: 'top bottom', end: 'bottom top',
      onToggle: (s) => { if (s.isActive) { if (vid.preload === 'none') vid.preload = 'auto'; const p = vid.play(); if (p && p.catch) p.catch(() => {}); } else vid.pause(); } });
  }

  if (lite) {
    gsap.from('.device, .code-card, .chip', { opacity: 0, y: 16, duration: .7, stagger: .08, scrollTrigger: { trigger: '.show-stage', start: 'top 85%', once: true } });
    return;
  }

  // ---- Hero shapes ----
  qa('.shape').forEach((el, i) => {
    gsap.to(el, { y: i % 2 ? 22 : -22, x: i % 2 ? -12 : 14, rotation: i % 2 ? -25 : 30, duration: 4 + i, ease: 'sine.inOut', yoyo: true, repeat: -1 });
    gsap.to(el, { yPercent: (i + 1) * -40, ease: 'none', scrollTrigger: { trigger: '.hero', start: 'top top', end: 'bottom top', scrub: true } });
  });
  gsap.from('.shape', { scale: 0, opacity: 0, duration: 1, stagger: .12, ease: 'back.out(2)', delay: .8 });

  // ---- Device mockups: 3D rise on scroll + continuous screen pans ----
  const st = { trigger: '.show-stage', start: 'top 85%', end: 'bottom 40%', scrub: 1 };
  gsap.fromTo('.browser', { rotationY: -22, rotationX: 10, y: 120, opacity: .2 }, { rotationY: 0, rotationX: 0, y: 0, opacity: 1, ease: 'none', scrollTrigger: st });
  gsap.fromTo('.phone', { y: 220, rotationZ: 8, opacity: 0 }, { y: 0, rotationZ: 0, opacity: 1, ease: 'none', scrollTrigger: st });
  gsap.fromTo('.clip', { y: 260, x: 60, opacity: 0 }, { y: 0, x: 0, opacity: 1, ease: 'none', scrollTrigger: st });
  gsap.fromTo('.chip', { scale: 0, rotation: -30 }, { scale: 1, rotation: 0, ease: 'back.out(2)', stagger: .12, scrollTrigger: { trigger: '.show-stage', start: 'top 70%', toggleActions: 'play none none reverse' } });
  qa('.chip').forEach((c, i) => gsap.to(c, { y: i % 2 ? 14 : -14, duration: 2.2 + i * .4, ease: 'sine.inOut', yoyo: true, repeat: -1 }));
  gsap.fromTo('.browser .pan-img', { scale: 1.25, xPercent: -6, yPercent: -4 }, { scale: 1.05, xPercent: 6, yPercent: 4, duration: 7, ease: 'sine.inOut', yoyo: true, repeat: -1 });
  gsap.fromTo('.phone .pan-img', { scale: 2.4, xPercent: 30 }, { scale: 2.4, xPercent: -30, duration: 6, ease: 'sine.inOut', yoyo: true, repeat: -1 });
  gsap.to('.show-stage .device', { y: '-=18', duration: 3.4, ease: 'sine.inOut', yoyo: true, repeat: -1, stagger: .5, overwrite: false, delay: 1.5 });
  gsap.from('.code-card', { y: 60, opacity: 0, duration: 1, ease: 'power3.out', scrollTrigger: { trigger: '.code-card', start: 'top 90%', once: true } });

  // ---- Big bands: opposite directions, skew and speed follow scroll velocity ----
  const bandA = gsap.to('.band-a .band-track', { xPercent: -50, duration: 40, ease: 'none', repeat: -1 });
  const bandB = gsap.fromTo('.band-b .band-track', { xPercent: -50 }, { xPercent: 0, duration: 46, ease: 'none', repeat: -1 });
  const skew = gsap.quickTo('.bands', 'skewX', { duration: .4, ease: 'power3.out' });
  ScrollTrigger.create({ onUpdate: (self) => {
    const v = self.getVelocity();
    skew(gsap.utils.clamp(-6, 6, v / -300));
    gsap.to([bandA, bandB], { timeScale: 1 + Math.min(Math.abs(v) / 300, 6), duration: .2, overwrite: true });
    gsap.to([bandA, bandB], { timeScale: 1, duration: 1.2, delay: .2, overwrite: false });
  } });

  // ---- Photo bands: parallax + slow zoom, text rises ----
  qa('.photo-band').forEach((b) => {
    gsap.fromTo(q('.photo-img', b), { yPercent: -9, scale: 1.12 }, { yPercent: 9, scale: 1, ease: 'none', scrollTrigger: { trigger: b, start: 'top bottom', end: 'bottom top', scrub: true } });
    gsap.from(qa('.photo-text > *', b), { y: 50, opacity: 0, duration: 1.1, stagger: .15, ease: 'power3.out', scrollTrigger: { trigger: b, start: 'top 65%', once: true } });
  });
  gsap.fromTo('.clip .pan-img', { scale: 1.6, xPercent: 12, yPercent: -8 }, { scale: 1.2, xPercent: -12, yPercent: 8, duration: 5.5, ease: 'sine.inOut', yoyo: true, repeat: -1 });

  // ---- Skills: icon pop + line grow; section numbers; contact ----
  gsap.from('.skill-icon', { scale: 0, rotation: -90, duration: .8, ease: 'back.out(2)', stagger: .1, scrollTrigger: { trigger: '.skills-grid', start: 'top 80%', once: true } });
  ScrollTrigger.batch('.project-card', { start: 'top 90%', once: true, onEnter: (b) => gsap.fromTo(b, { clipPath: 'inset(0 0 100% 0)' }, { clipPath: 'inset(0 0 0% 0)', duration: 1.1, ease: 'power4.out', stagger: .12, clearProps: 'clipPath' }) });
  gsap.from('.contact-panel', { scale: .94, borderRadius: 80, duration: 1.2, ease: 'power3.out', scrollTrigger: { trigger: '.contact-panel', start: 'top 90%', once: true } });
  gsap.from('.contact-email', { backgroundSize: '0% 100%', opacity: 0, y: 20, duration: 1, scrollTrigger: { trigger: '.contact-email', start: 'top 92%', once: true } });
  qa('.eyebrow').forEach((e) => gsap.from(e, { x: 40, opacity: 0, duration: .8, ease: 'power3.out', scrollTrigger: { trigger: e, start: 'top 92%', once: true } }));
  gsap.to('.about-stats', { yPercent: -8, ease: 'none', scrollTrigger: { trigger: '.about-stats', start: 'top bottom', end: 'bottom top', scrub: true } });
  gsap.fromTo('.site-footer', { yPercent: 12 }, { yPercent: 0, ease: 'none', scrollTrigger: { trigger: '.site-footer', start: 'top bottom', end: 'bottom bottom', scrub: true } });

  // ---- Desktop: cursor glow, 3D tilt on devices and skill cards ----
  if (fine) {
    const glow = q('.cursor-glow');
    if (glow) {
      const gx = gsap.quickTo(glow, 'x', { duration: .6, ease: 'power3.out' });
      const gy = gsap.quickTo(glow, 'y', { duration: .6, ease: 'power3.out' });
      window.addEventListener('pointermove', (e) => { glow.classList.add('on'); gx(e.clientX); gy(e.clientY); }, { passive: true });
      document.addEventListener('pointerleave', () => glow.classList.remove('on'));
    }
    qa('.show-stage .device').forEach((d) => {
      d.addEventListener('pointermove', (e) => {
        const r = d.getBoundingClientRect();
        gsap.to(d, { rotationY: ((e.clientX - r.left) / r.width - .5) * 14, rotationX: ((e.clientY - r.top) / r.height - .5) * -10, transformPerspective: 900, duration: .6, overwrite: 'auto' });
      });
      d.addEventListener('pointerleave', () => gsap.to(d, { rotationY: 0, rotationX: 0, duration: .8, overwrite: 'auto' }));
    });
  }
  window.addEventListener('load', () => ScrollTrigger.refresh());
})();
