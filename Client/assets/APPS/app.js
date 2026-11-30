(() => {
  'use strict';

  const CONTACT_EMAIL = 'qafost@gmail.com';
  const root = document.documentElement;
  const header = document.querySelector('.site-header');
  const menuButton = document.querySelector('#menu');
  const navigation = document.querySelector('#primary-nav');
  const navLinks = [...document.querySelectorAll('.nav-link')];
  const backToTop = document.querySelector('#back-to-top');
  const themeButton = document.querySelector('#theme-toggle');
  const year = document.querySelector('#year');
  const progress = document.querySelector('.scroll-progress');

  if (year) year.textContent = new Date().getFullYear();

  document.querySelectorAll('a[href="mailto:qafost@gmail.com"]').forEach((link) => {
    link.href = `mailto:${CONTACT_EMAIL}`;
    if (link.classList.contains('contact-email')) link.firstChild.textContent = CONTACT_EMAIL;
  });

  // Keep the portfolio in the visitor's chosen day/night mode between visits.
  const setTheme = (theme, save = true) => {
    const nextTheme = theme === 'light' ? 'light' : 'dark';
    root.dataset.theme = nextTheme;
    if (themeButton) {
      const lightModeIsActive = nextTheme === 'light';
      themeButton.setAttribute('aria-label', lightModeIsActive ? 'تفعيل الوضع الليلي' : 'تفعيل الوضع النهاري');
      themeButton.title = lightModeIsActive ? 'تفعيل الوضع الليلي' : 'تفعيل الوضع النهاري';
    }
    const themeColor = document.querySelector('meta[name="theme-color"]');
    if (themeColor) themeColor.content = nextTheme === 'light' ? '#f4f1ea' : '#121311';
    if (save) {
      try { localStorage.setItem('portfolio-theme', nextTheme); } catch (_) { /* Storage may be unavailable. */ }
    }
  };

  let savedTheme = null;
  try { savedTheme = localStorage.getItem('portfolio-theme'); } catch (_) { /* Use the default theme. */ }
  setTheme(savedTheme === 'dark' ? 'dark' : 'light', false);
  themeButton?.addEventListener('click', () => {
    setTheme(root.dataset.theme === 'dark' ? 'light' : 'dark');
  });

  const closeMenu = () => {
    if (!menuButton || !navigation) return;
    menuButton.setAttribute('aria-expanded', 'false');
    menuButton.setAttribute('aria-label', 'فتح القائمة');
    navigation.classList.remove('is-open');
  };

  menuButton?.addEventListener('click', () => {
    const isOpen = menuButton.getAttribute('aria-expanded') === 'true';
    menuButton.setAttribute('aria-expanded', String(!isOpen));
    menuButton.setAttribute('aria-label', isOpen ? 'فتح القائمة' : 'إغلاق القائمة');
    navigation?.classList.toggle('is-open', !isOpen);
  });

  navLinks.forEach((link) => link.addEventListener('click', closeMenu));
  document.addEventListener('click', (event) => {
    if (navigation?.classList.contains('is-open') && !event.target.closest('.site-header')) closeMenu();
  });
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') closeMenu();
  });
  window.addEventListener('resize', () => {
    if (window.innerWidth > 820) closeMenu();
  });

  const updateScrollUI = () => {
    const scrolled = window.scrollY > 24;
    header?.classList.toggle('is-scrolled', scrolled);
    backToTop?.classList.toggle('visible', window.scrollY > 520);
    if (progress) {
      const max = document.documentElement.scrollHeight - window.innerHeight;
      progress.style.transform = `scaleX(${max > 0 ? Math.min(window.scrollY / max, 1) : 0})`;
    }
  };
  window.addEventListener('scroll', updateScrollUI, { passive: true });
  updateScrollUI();
  backToTop?.addEventListener('click', () => window.scrollTo({ top: 0, behavior: 'smooth' }));

  const sections = navLinks
    .map((link) => document.querySelector(link.getAttribute('href')))
    .filter(Boolean);

  if ('IntersectionObserver' in window) {
    const sectionObserver = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        navLinks.forEach((link) => {
          const active = link.getAttribute('href') === `#${entry.target.id}`;
          link.classList.toggle('active', active);
          if (active) link.setAttribute('aria-current', 'location');
          else link.removeAttribute('aria-current');
        });
      });
    }, { rootMargin: '-32% 0px -58% 0px', threshold: 0 });
    sections.forEach((section) => sectionObserver.observe(section));

    const revealObserver = new IntersectionObserver((entries, observer) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        entry.target.classList.add('is-visible');
        observer.unobserve(entry.target);
      });
    }, { threshold: 0.12 });
    document.querySelectorAll('.section-block .section-heading, .about-content > *, .about-stats .stat, .skill-card, .project-filters, .project-card, .project-coming, .contact-copy > *, .contact-form, .site-footer').forEach((element) => {
      element.classList.add('reveal');
      const siblings = [...element.parentElement.children].filter((child) => child.classList.contains('reveal') || child === element);
      element.style.transitionDelay = `${Math.min(siblings.indexOf(element), 6) * 80}ms`;
      revealObserver.observe(element);
    });
  }

  // Project filters gracefully work even if the portfolio currently has one item.
  const filterButtons = [...document.querySelectorAll('.filter-button')];
  const projectCards = [...document.querySelectorAll('.project-card')];
  const projectCount = document.querySelector('#project-count');

  const applyProjectFilter = (filter) => {
    let visibleCount = 0;
    projectCards.forEach((card) => {
      const technologies = (card.dataset.technologies || '').toLowerCase().split(/\s+/);
      const visible = filter === 'all' || technologies.includes(filter);
      card.hidden = !visible;
      if (visible) visibleCount += 1;
    });
    const allCount = document.querySelector('[data-filter="all"] span');
    if (allCount) allCount.textContent = String(projectCards.length).padStart(2, '0');
    if (projectCount) projectCount.textContent = String(visibleCount).padStart(2, '0');
    filterButtons.forEach((button) => {
      const active = button.dataset.filter === filter;
      button.classList.toggle('active', active);
      button.setAttribute('aria-pressed', String(active));
    });
  };

  filterButtons.forEach((button) => {
    button.setAttribute('aria-pressed', String(button.classList.contains('active')));
    button.addEventListener('click', () => applyProjectFilter(button.dataset.filter || 'all'));
  });
  applyProjectFilter('all');

  const contactForm = document.querySelector('#contact-form');
  const formHint = document.querySelector('#form-hint');
  contactForm?.addEventListener('submit', (event) => {
    event.preventDefault();
    if (!contactForm.reportValidity()) return;

    const formData = new FormData(contactForm);
    const name = String(formData.get('name') || '').trim();
    const email = String(formData.get('email') || '').trim();
    const message = String(formData.get('message') || '').trim();
    const subject = encodeURIComponent(`رسالة جديدة من ${name}`);
    const body = encodeURIComponent(`الاسم: ${name}\nالبريد الإلكتروني: ${email}\n\nالرسالة:\n${message}`);

    if (!CONTACT_EMAIL || CONTACT_EMAIL === 'your@email.com') {
      if (formHint) formHint.textContent = 'أضف بريدك الحقيقي في ملف app.js لتفعيل إرسال الرسائل.';
      return;
    }

    if (formHint) formHint.textContent = 'يتم الآن فتح تطبيق البريد لإرسال رسالتك.';
    window.location.href = `mailto:${CONTACT_EMAIL}?subject=${subject}&body=${body}`;
  });

  // Portrait stage: gentle pointer / scroll parallax. Skipped for reduced motion.
  const stage = document.querySelector('.hero-stage');
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (stage && !reduceMotion) {
    const parts = [
      ['.stage-grid', 10], ['.stage-orb-a', 28], ['.stage-orb-b', -24],
      ['.stage-word', 16]
    ].map(([sel, depth]) => [stage.querySelector(sel), depth]).filter(([el]) => el);
    let px = 0, py = 0, tx = 0, ty = 0, raf = 0, visible = true;
    const tick = () => {
      px += (tx - px) * 0.08; py += (ty - py) * 0.08;
      const rect = stage.getBoundingClientRect();
      const sy = Math.max(-1, Math.min(1, rect.top / window.innerHeight));
      parts.forEach(([el, d]) => {
        el.style.setProperty('--px', `${px * d}px`);
        el.style.setProperty('--py', `${py * d + sy * d * 2}px`);
      });
      if (visible) raf = requestAnimationFrame(tick);
    };
    stage.addEventListener('pointermove', (e) => {
      const r = stage.getBoundingClientRect();
      tx = (e.clientX - r.left) / r.width - 0.5;
      ty = (e.clientY - r.top) / r.height - 0.5;
    });
    stage.addEventListener('pointerleave', () => { tx = 0; ty = 0; });
    new IntersectionObserver(([en]) => {
      visible = en.isIntersecting;
      if (visible) { cancelAnimationFrame(raf); raf = requestAnimationFrame(tick); }
    }).observe(stage);
    raf = requestAnimationFrame(tick);
  }
})();
