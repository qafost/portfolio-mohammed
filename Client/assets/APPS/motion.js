(() => {
  'use strict';
  // GSAP + ScrollTrigger motion layer. Does nothing if GSAP failed to load.
  // With prefers-reduced-motion (Android "Remove animations" turns this on) it runs a gentle "lite" mode:
  // short fades and small rises only. No scrub, parallax, clip-path, loops, count-up or hover motion.
  const root = document.documentElement;
  const lite = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (!window.gsap || !window.ScrollTrigger) { root.classList.remove('gsap-pending'); return; }

  const { gsap, ScrollTrigger } = window;
  gsap.registerPlugin(ScrollTrigger);
  root.classList.add('gsap-on');
  if (lite) root.classList.add('gsap-lite');
  root.classList.remove('gsap-pending');

  const q = (s, c = document) => c.querySelector(s);
  const qa = (s, c = document) => [...c.querySelectorAll(s)];
  const fine = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  const mm = gsap.matchMedia();
  const ease = 'power3.out';

  // ---- Hero entrance ----
  const intro = gsap.timeline({ defaults: { ease } });
  if (lite) {
    intro
      .from('.header-bar', { opacity: 0, duration: .6 })
      .fromTo('h1 .line > *', { yPercent: 40, opacity: 0 }, { yPercent: 0, opacity: 1, duration: .8, stagger: .1 }, .1)
      .from('.availability, .hero-lower, .hero-actions .button', { y: 12, opacity: 0, duration: .6, stagger: .08 }, .3)
      .fromTo('.stage-portrait', { opacity: 0, scale: 1.03 }, { opacity: 1, scale: 1, duration: 1.1 }, .4)
      .fromTo('.stage-caption', { y: 14, opacity: 0 }, { y: 0, opacity: 1, duration: .7 }, .9);
  } else intro
    .from('.header-bar', { y: -24, opacity: 0, duration: .8 })
    .from('.availability', { y: 16, opacity: 0, duration: .8 }, .1)
    .fromTo('h1 .line > *', { yPercent: 110, opacity: 1 }, { yPercent: 0, duration: 1.1, stagger: .14 }, .2)
    .from('.hero-lower', { y: 30, opacity: 0, duration: 1 }, .7)
    .from('.hero-actions .button', { y: 20, opacity: 0, duration: .7, stagger: .1 }, 1)
    .fromTo('.stage-portrait', { opacity: 0, scale: 1.12 }, { opacity: 1, scale: 1, duration: 1.8, ease: 'expo.out' }, .6)
    .fromTo('.stage-caption', { y: 30, opacity: 0 }, { y: 0, opacity: 1, duration: .9 }, 1.3);

  // Breathing on the portrait (scale only; scroll parallax uses yPercent).
  if (!lite) intro.add(() => gsap.to('.stage-portrait', { scale: 1.025, duration: 4.5, ease: 'sine.inOut', yoyo: true, repeat: -1 }));

  // ---- Portrait stage: scroll-driven ----
  const stage = q('.hero-stage');
  if (stage && !lite) {
    // Stage opens up like a window as it enters the viewport.
    gsap.fromTo(stage, { clipPath: 'inset(10% 5% 10% 5% round 32px)' }, {
      clipPath: 'inset(0% 0% 0% 0% round 0px)', ease: 'none',
      scrollTrigger: { trigger: stage, start: 'top 95%', end: 'top 35%', scrub: true }
    });
    const scrub = { trigger: stage, start: 'top bottom', end: 'bottom top', scrub: .8 };
    gsap.to('.stage-portrait', { yPercent: 7, ease: 'none', scrollTrigger: scrub });
    gsap.to('.stage-word', { xPercent: -9, ease: 'none', scrollTrigger: scrub });
    gsap.to('.stage-grid', { '--py': '70px', ease: 'none', scrollTrigger: scrub });
    gsap.to('.stage-orb-a', { '--py': '-90px', ease: 'none', scrollTrigger: scrub });
    gsap.to('.stage-orb-b', { '--py': '80px', ease: 'none', scrollTrigger: scrub });
    gsap.to('.stage-ring-a', { scale: 1.25, ease: 'none', scrollTrigger: scrub });
    gsap.to('.stage-ring-b', { scale: .9, ease: 'none', scrollTrigger: scrub });
    gsap.to('.stage-caption', { yPercent: -40, opacity: .0, ease: 'none',
      scrollTrigger: { trigger: stage, start: 'bottom 70%', end: 'bottom 20%', scrub: true } });

    // Pointer parallax and tilt on desktop only.
    if (fine) {
      const layers = [['.stage-orb-a', 40], ['.stage-orb-b', -34], ['.stage-grid', 14]].map(([s, d]) => [q(s), d]);
      const portrait = q('.stage-portrait');
      stage.addEventListener('pointermove', (e) => {
        const r = stage.getBoundingClientRect();
        const nx = (e.clientX - r.left) / r.width - .5;
        layers.forEach(([el, d]) => gsap.to(el, { '--px': `${nx * d}px`, duration: 1.2, ease: 'power2.out', overwrite: 'auto' }));
        gsap.to(portrait, { rotationY: nx * 4, transformPerspective: 900, duration: 1.2, ease: 'power2.out', overwrite: 'auto' });
      });
      stage.addEventListener('pointerleave', () => {
        layers.forEach(([el]) => gsap.to(el, { '--px': '0px', duration: 1.2, overwrite: 'auto' }));
        gsap.to(portrait, { rotationY: 0, duration: 1.2, overwrite: 'auto' });
      });
    }
  }

  // ---- Marquee, speeds up with scroll velocity ----
  const track = q('.marquee-track');
  if (track && !lite) {
    const loop = gsap.to(track, { xPercent: -50, duration: 26, ease: 'none', repeat: -1 });
    ScrollTrigger.create({
      onUpdate: (self) => {
        const v = Math.min(Math.abs(self.getVelocity()) / 400, 6);
        gsap.to(loop, { timeScale: 1 + v, duration: .2, overwrite: true });
        gsap.to(loop, { timeScale: 1, duration: 1, delay: .2, overwrite: false });
      }
    });
  }

  // ---- Section reveals ----
  const set = (sel, vars) => {
    const els = qa(sel);
    if (!els.length) return;
    const from = lite ? { y: 14 } : vars.from;
    gsap.set(els, { opacity: 0, ...from });
    ScrollTrigger.batch(els, {
      start: 'top 88%', once: true,
      onEnter: (b) => gsap.to(b, { opacity: 1, x: 0, y: 0, scale: 1, duration: lite ? .6 : .9, ease, stagger: lite ? .06 : .1, overwrite: true })
    });
  };
  set('.section-heading', { from: { y: 36 } });
  set('.about-content > *', { from: { y: 30 } });
  set('.about-stats .stat', { from: { y: 30 } });
  set('.skill-card', { from: { x: -30 } });
  set('.project-filters, .project-coming', { from: { y: 30 } });
  set('.project-card', { from: { y: 50, scale: .97 } });
  set('.contact-copy > *, .contact-form', { from: { y: 30 } });
  set('.site-footer', { from: { y: 20 } });

  // Stat numbers count up.
  if (!lite) qa('.stat strong').forEach((el) => {
    const end = parseInt(el.textContent, 10);
    if (!Number.isFinite(end)) return;
    const o = { v: 0 };
    el.textContent = '00';
    ScrollTrigger.create({
      trigger: el, start: 'top 90%', once: true,
      onEnter: () => gsap.to(o, { v: end, duration: 1.4, ease: 'power2.out',
        onUpdate: () => { el.textContent = String(Math.round(o.v)).padStart(2, '0'); } })
    });
  });

  // Parallax on project images.
  if (!lite) qa('.project-visual img').forEach((img) => {
    gsap.fromTo(img, { yPercent: -6, scale: 1.12 }, { yPercent: 6, ease: 'none',
      scrollTrigger: { trigger: img.closest('.project-visual') || img, start: 'top bottom', end: 'bottom top', scrub: true } });
  });

  // ---- Hover effects (desktop) ----
  if (fine && !lite) {
    qa('.button-primary, .header-cta').forEach((el) => {
      const x = gsap.quickTo(el, 'x', { duration: .5, ease: 'power3.out' });
      const y = gsap.quickTo(el, 'y', { duration: .5, ease: 'power3.out' });
      el.addEventListener('pointermove', (e) => {
        const r = el.getBoundingClientRect();
        x((e.clientX - r.left - r.width / 2) * .25);
        y((e.clientY - r.top - r.height / 2) * .35);
      });
      el.addEventListener('pointerleave', () => { x(0); y(0); });
    });
    qa('.project-card').forEach((card) => {
      card.addEventListener('pointerenter', () => gsap.to(card, { y: -6, duration: .5, ease }));
      card.addEventListener('pointerleave', () => gsap.to(card, { y: 0, duration: .6, ease }));
    });
  }

  window.addEventListener('load', () => ScrollTrigger.refresh());
})();
