(() => {
  'use strict';
  const root = document.getElementById('chat');
  if (!root) return;
  const base = (root.dataset.worker || '').replace(/\/+$/, '');
  const fab = document.getElementById('chat-fab'), panel = document.getElementById('chat-panel');
  const log = document.getElementById('chat-log'), form = document.getElementById('chat-form');
  const text = document.getElementById('chat-text'), nameInput = document.getElementById('chat-name');
  const dot = fab.querySelector('.chat-dot');
  const store = {
    get(k) { try { return localStorage.getItem(k) || ''; } catch (_) { return ''; } },
    set(k, v) { try { localStorage.setItem(k, v); } catch (_) { /* no storage */ } },
  };
  let vid = store.get('visitor-id');
  let lastId = Number(store.get('chat-last') || 0);
  let seen = Number(store.get('chat-seen') || 0);
  let open = false, timer = null, busy = false;
  const msgs = [];
  nameInput.value = store.get('chat-name');
  if (nameInput.value) nameInput.hidden = true;

  const draw = () => {
    log.replaceChildren(...msgs.map((m) => {
      const b = document.createElement('div');
      b.className = 'chat-msg ' + (m.from_owner ? 'them' : 'me');
      b.textContent = m.body;
      return b;
    }));
    log.scrollTop = log.scrollHeight;
  };
  const markSeen = () => { const top = msgs.length ? msgs[msgs.length - 1].id : 0; seen = Math.max(seen, top); store.set('chat-seen', String(seen)); dot.hidden = true; };
  const poll = async () => {
    if (!vid || busy) return;
    try {
      const res = await fetch(`${base}/api/thread?vid=${encodeURIComponent(vid)}&after=${lastId}`, { cache: 'no-store' });
      if (!res.ok) return;
      const data = await res.json();
      const fresh = (data.messages || []).filter((m) => !msgs.some((x) => x.id === m.id));
      if (!fresh.length) return;
      fresh.forEach((m) => { msgs.push(m); lastId = Math.max(lastId, m.id); });
      store.set('chat-last', String(lastId));
      draw();
      if (open) markSeen();
      else if (fresh.some((m) => m.from_owner && m.id > seen)) dot.hidden = false;
    } catch (_) { /* offline: try again next tick */ }
  };
  const schedule = () => {
    clearTimeout(timer);
    if (!vid) return;
    timer = setTimeout(async () => { if (!document.hidden) await poll(); schedule(); }, open ? 5000 : 60000);
  };
  const setOpen = (v) => {
    open = v; panel.hidden = !v; fab.setAttribute('aria-expanded', String(v));
    if (v) { draw(); markSeen(); poll(); text.focus({ preventScroll: true }); }
    schedule();
  };
  fab.addEventListener('click', () => setOpen(!open));
  document.getElementById('chat-x').addEventListener('click', () => setOpen(false));
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && open) setOpen(false); });
  text.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); form.requestSubmit(); } });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const body = text.value.trim();
    if (!body || busy) return;
    busy = true;
    const name = nameInput.value.trim();
    if (!vid) { vid = crypto.randomUUID ? crypto.randomUUID() : (Date.now().toString(16) + Math.random().toString(16).slice(2) + '0000000000000000'); store.set('visitor-id', vid); }
    try {
      const res = await fetch(`${base}/api/message`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name, contact: '', message: body, vid, website: '' }) });
      if (!res.ok) throw new Error(String(res.status));
      const data = await res.json();
      if (data.vid && data.vid !== vid) { vid = data.vid; store.set('visitor-id', vid); }
      if (name) { store.set('chat-name', name); nameInput.hidden = true; }
      text.value = '';
      msgs.push({ id: data.id || (lastId + 1), body, from_owner: 0 });
      lastId = Math.max(lastId, data.id || 0); store.set('chat-last', String(lastId));
      draw(); markSeen();
    } catch (_) {
      const b = document.createElement('div'); b.className = 'chat-msg err'; b.textContent = root.dataset.err || ''; log.append(b); log.scrollTop = log.scrollHeight;
    } finally { busy = false; schedule(); }
  });

  // Returning visitor: load the conversation once, then poll slowly.
  if (vid) { lastId = 0; poll().then(() => { if (msgs.some((m) => m.from_owner && m.id > seen)) dot.hidden = false; }); schedule(); }
})();
