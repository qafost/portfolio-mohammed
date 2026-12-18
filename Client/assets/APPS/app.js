(() => {
  'use strict';

  const emailLink = document.querySelector('a.contact-email');
  const CONTACT_EMAIL = emailLink ? emailLink.getAttribute('href').replace(/^mailto:/, '') : '';
  const root = document.documentElement;
  const header = document.querySelector('.site-header');
  const navLinks = [...document.querySelectorAll('.nav-link')];
  const tabLinks = [...document.querySelectorAll('a.tab-link')];
  const moreBtn = document.getElementById('tab-more');
  const tabSheet = document.getElementById('tab-sheet');
  const backToTop = document.querySelector('#back-to-top');
  const themeButton = document.querySelector('#theme-toggle');
  const year = document.querySelector('#year');
  const progress = document.querySelector('.scroll-progress');

  if (year) year.textContent = new Date().getFullYear();

  // Keep the portfolio in the visitor's chosen day/night mode between visits.
  const setTheme = (theme, save = true) => {
    const nextTheme = theme === 'light' ? 'light' : 'dark';
    root.dataset.theme = nextTheme;
    if (themeButton) {
      const lightModeIsActive = nextTheme === 'light';
      const enUi = document.documentElement.lang === 'en';
      const themeLabel = enUi ? (lightModeIsActive ? 'Switch to dark mode' : 'Switch to light mode') : (lightModeIsActive ? 'تفعيل الوضع الليلي' : 'تفعيل الوضع النهاري');
      themeButton.setAttribute('aria-label', themeLabel);
      themeButton.title = themeLabel;
    }
    const themeColor = (getComputedStyle(root).getPropertyValue('--bg') || '').trim() || (nextTheme === 'light' ? '#f4f1ea' : '#121311');
    document.querySelectorAll('meta[name="theme-color"]').forEach((meta) => { meta.content = themeColor; });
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

  // Bottom bar: the fourth tab opens a sheet holding the rest of the links.
  const setSheet = (open) => {
    if (!moreBtn || !tabSheet) return;
    tabSheet.hidden = !open;
    moreBtn.setAttribute('aria-expanded', String(open));
  };
  if (moreBtn && tabSheet) {
    moreBtn.addEventListener('click', (event) => { event.stopPropagation(); setSheet(tabSheet.hidden); });
    tabSheet.addEventListener('click', (event) => { if (event.target.closest('a')) setSheet(false); });
    document.addEventListener('click', (event) => {
      if (!tabSheet.hidden && !event.target.closest('#tab-sheet') && !event.target.closest('#tab-more')) setSheet(false);
    });
    document.addEventListener('keydown', (event) => { if (event.key === 'Escape') setSheet(false); });
  }

  // Only in-page links (#section) point at sections. Nav also holds page links
  // ("audit/", "blog/"), which are not valid CSS selectors and used to throw here,
  // killing every script after this point (filters, form, stats).
  const sections = navLinks
    .map((link) => {
      const href = link.getAttribute('href') || '';
      if (!href.startsWith('#')) return null;
      try { return document.querySelector(href); } catch (_) { return null; }
    })
    .filter(Boolean);

  if ('IntersectionObserver' in window) {
    const sectionObserver = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        const activeHref = `#${entry.target.id}`;
        [...navLinks, ...tabLinks].forEach((link) => {
          const active = link.getAttribute('href') === activeHref;
          link.classList.toggle('active', active);
          if (active) link.setAttribute('aria-current', 'location');
          else link.removeAttribute('aria-current');
        });
        // A section that lives in the sheet highlights the "more" tab.
        if (moreBtn && tabSheet) moreBtn.classList.toggle('active', !!tabSheet.querySelector(`a[href="${activeHref}"]`));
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
    document.querySelectorAll('.section-block .section-heading, .about-content > *, .about-stats .stat, .skill-card, .project-filters, .project-coming, .contact-copy > *, .contact-form, .site-footer').forEach((element) => {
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
  const workerUrl = (contactForm?.dataset.worker || '').replace(/\/+$/, '');
  contactForm?.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (!contactForm.reportValidity()) return;

    const formData = new FormData(contactForm);
    const name = String(formData.get('name') || '').trim();
    const email = String(formData.get('email') || '').trim();
    const message = String(formData.get('message') || '').trim();

    if (workerUrl) {
      // Messages go to the owner's private inbox (Cloudflare Worker). No mail app needed.
      const button = contactForm.querySelector('button[type="submit"]');
      let vid = '';
      try { vid = localStorage.getItem('visitor-id') || ''; if (!vid) { vid = (crypto.randomUUID ? crypto.randomUUID() : String(Date.now()) + Math.random().toString(16).slice(2)); localStorage.setItem('visitor-id', vid); } } catch (_) { /* no storage */ }
      if (button) button.disabled = true;
      if (formHint) formHint.textContent = '...';
      try {
        const res = await fetch(`${workerUrl}/api/message`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ name, contact: email, message, vid, website: String(formData.get('website') || '') }),
        });
        if (!res.ok) throw new Error(String(res.status));
        contactForm.reset();
        if (formHint) formHint.textContent = contactForm.dataset.ok || 'تم الإرسال.';
        // The automatic reply lands in the chat panel: open it so the visitor sees it.
        setTimeout(() => { const f = document.getElementById('chat-fab'); if (f && f.getAttribute('aria-expanded') !== 'true') f.click(); }, 2500);
      } catch (_) {
        if (formHint) formHint.textContent = contactForm.dataset.err || 'تعذّر الإرسال.';
      } finally {
        if (button) button.disabled = false;
      }
      return;
    }

    const subject = encodeURIComponent(`رسالة جديدة من ${name}`);
    const body = encodeURIComponent(`الاسم: ${name}\nالبريد الإلكتروني: ${email}\n\nالرسالة:\n${message}`);
    if (!CONTACT_EMAIL) return;
    window.location.href = `mailto:${CONTACT_EMAIL}?subject=${subject}&body=${body}`;
  });
  // Anonymous page-view count for the owner's dashboard (random browser id, no IP or personal data stored).
  try {
    if (workerUrl && !sessionStorage.getItem('pv-sent') && navigator.doNotTrack !== '1') {
      sessionStorage.setItem('pv-sent', '1');
      let id = localStorage.getItem('visitor-id');
      if (!id) { id = crypto.randomUUID ? crypto.randomUUID() : String(Date.now()) + Math.random().toString(16).slice(2) + '0000000000000000'; localStorage.setItem('visitor-id', id); }
      const w = window.innerWidth;
      fetch(`${workerUrl}/api/visit`, { method: 'POST', keepalive: true, headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify({ vid: id, ref: document.referrer || '', dev: w < 700 ? 'm' : w < 1100 ? 't' : 'd', tag: new URLSearchParams(location.search).get('t') || '' }) }).catch(() => {});
    }
  } catch (_) { /* storage blocked */ }
})();
