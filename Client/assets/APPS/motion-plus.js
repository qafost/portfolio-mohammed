(() => {
  'use strict';
  // Extra GSAP layer: shapes, split headings, device mockups, typing code, big bands, cursor glow.
  const root = document.documentElement;
  if (!window.gsap || !window.ScrollTrigger) return;
  const { gsap, ScrollTrigger } = window;
  gsap.registerPlugin(ScrollTrigger);
  ScrollTrigger.config({ ignoreMobileResize: true });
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

  // ---- Showcase: pinned stage, devices assemble while you scroll ----
  const stage = q('.show-stage');
  if (stage) {
    const tl = gsap.timeline({ defaults: { ease: 'none' }, scrollTrigger: { trigger: stage, start: 'center 52%', end: '+=110%', pin: true, scrub: 1, anticipatePin: 1 } });
    tl.fromTo('.browser', { rotationY: -24, rotationX: 12, y: 140, opacity: .15 }, { rotationY: 0, rotationX: 0, y: 0, opacity: 1, duration: 1 }, 0)
      .fromTo('.browser .pan-img', { scale: 1.3, yPercent: -6 }, { scale: 1.02, yPercent: 0, duration: 2 }, 0)
      .fromTo('.phone', { y: 240, rotationZ: 9, opacity: 0 }, { y: 0, rotationZ: 0, opacity: 1, duration: 1 }, .3)
      .fromTo('.clip', { y: 280, x: 70, opacity: 0 }, { y: 0, x: 0, opacity: 1, duration: 1 }, .6)
      .fromTo('.clip .pan-img', { scale: 1.4 }, { scale: 1.02, duration: 1.6 }, .6)
      .fromTo('.chip', { scale: 0, rotation: -30 }, { scale: 1, rotation: 0, ease: 'back.out(2)', stagger: .15, duration: .6 }, 1)
      .to({}, { duration: .6 });
    qa('.chip').forEach((c, i) => gsap.to(c, { yPercent: i % 2 ? 25 : -25, duration: 2.2 + i * .4, ease: 'sine.inOut', yoyo: true, repeat: -1 }));
  }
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


  // ---- Projects: stacking cards. Each card sinks and dims as the next one slides over it ----
  let stackTriggers = [];
  const buildStack = () => {
    stackTriggers.forEach((t) => t.kill()); stackTriggers = [];
    const cards = qa('.project-card').filter((c) => !c.hidden);
    cards.forEach((card, i) => {
      const inner = q('.pc-inner', card); gsap.set([inner, q('.pc-shade', card)], { clearProps: 'transform,opacity' });
      const a = q('.pv-a', card), b = q('.pv-b', card), ph = q('.pv-phone', card);
      const enter = { trigger: card, start: 'top 92%', end: 'top 30%', scrub: .8 };
      const add = (tw) => { if (tw.scrollTrigger) stackTriggers.push(tw.scrollTrigger); };
      add(gsap.fromTo(inner, { y: 70, opacity: .2 }, { y: 0, opacity: 1, ease: 'none', scrollTrigger: enter }));
      if (a) add(gsap.fromTo(a, { scale: 1.2 }, { scale: 1, ease: 'none', scrollTrigger: enter }));
      if (ph) add(gsap.fromTo(ph, { yPercent: 28, rotation: 6 }, { yPercent: 0, rotation: 0, ease: 'none', scrollTrigger: enter }));
      const next = cards[i + 1];
      if (!next) return;
      const stuck = () => parseFloat(getComputedStyle(card).top) || 90;
      const leave = { trigger: next, start: 'top 88%', end: () => 'top ' + (stuck() + 14) + 'px', scrub: true, invalidateOnRefresh: true };
      add(gsap.to(inner, { scale: .93, ease: 'none', scrollTrigger: leave }));
      add(gsap.to(q('.pc-shade', card), { opacity: .5, ease: 'none', scrollTrigger: leave }));
      if (b) { gsap.set(b, { clipPath: 'inset(0 0 100% 0)' }); add(gsap.to(b, { clipPath: 'inset(0 0 0% 0)', ease: 'none', scrollTrigger: leave })); }
    });
    ScrollTrigger.refresh();
  };
  buildStack();
  qa('.filter-button').forEach((btn) => btn.addEventListener('click', () => setTimeout(buildStack, 30)));

  // ---- Reel: pinned horizontal scroll of real screenshots ----
  const reel = q('.reel'), track = q('.reel-track');
  if (reel && track) {
    reel.classList.add('is-pinned');
    const bar = document.createElement('div'); bar.className = 'reel-bar'; bar.innerHTML = '<i></i>'; reel.querySelector('.reel-pin').append(bar);
    const dist = () => Math.max(0, track.scrollWidth - window.innerWidth + 20);
    const run = gsap.to(track, { x: () => -dist(), ease: 'none',
      scrollTrigger: { trigger: reel, start: 'top top', end: () => '+=' + dist(), pin: true, scrub: .6, anticipatePin: 1, invalidateOnRefresh: true,
        onUpdate: (self) => { gsap.set(q('i', bar), { scaleX: self.progress }); } } });
    qa('.reel-item', track).forEach((it, i) => {
      const st = { trigger: it, containerAnimation: run, start: 'left 98%', end: 'left 30%', scrub: true };
      gsap.fromTo(q('img', it), { scale: 1.4 }, { scale: 1, ease: 'none', scrollTrigger: st });
      gsap.fromTo(it, { opacity: .25, yPercent: i % 2 ? 10 : -4 }, { opacity: 1, yPercent: 0, ease: 'none', scrollTrigger: st });
    });
  }

  // ---- Scroll-fill text: words light up as you read ----
  qa('.about-lead, .about-copy, .photo-quote').forEach((el) => {
    const walk = (node) => [...node.childNodes].forEach((n) => {
      if (n.nodeType === 3) {
        const frag = document.createDocumentFragment();
        n.textContent.split(/(\s+)/).forEach((t) => { if (!t.trim()) { frag.append(t); return; } const w = document.createElement('span'); w.className = 'w'; w.textContent = t; frag.append(w); });
        n.replaceWith(frag);
      } else if (n.nodeType === 1) walk(n);
    });
    walk(el); el.classList.add('fill-words');
    gsap.to(qa('.w', el), { opacity: 1, ease: 'none', stagger: .12, scrollTrigger: { trigger: el, start: 'top 88%', end: 'bottom 52%', scrub: true } });
  });

  // ---- Photo bands open up from a rounded card to full width ----
  qa('.photo-band').forEach((band) => {
    gsap.fromTo(band, { clipPath: 'inset(14% 7% round 30px)' }, { clipPath: 'inset(0% 0% round 0px)', ease: 'none', scrollTrigger: { trigger: band, start: 'top 98%', end: 'top 30%', scrub: true } });
  });

  // ---- Skills: icon pop + line grow; section numbers; contact ----
  gsap.from('.skill-icon', { scale: 0, rotation: -90, duration: .8, ease: 'back.out(2)', stagger: .1, scrollTrigger: { trigger: '.skills-grid', start: 'top 80%', once: true } });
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
