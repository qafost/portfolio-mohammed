// Visitor inbox for the portfolio. Cloudflare Worker + D1.
// Public:  POST /api/message           (visitor sends a message, rate limited, spam-trapped)
//          GET  /api/thread?vid=&after=  (visitor reads their own conversation; the random vid is the key)
// Private: GET  /api/messages          (needs Authorization: Bearer <ADMIN_TOKEN>)
//          POST /api/reply | /api/read | /api/delete | GET /api/ping   (same token)
// ADMIN_TOKEN is a Worker secret that only the owner knows. It is never in the repo.

const MAX = { name: 80, contact: 120, message: 2000 };
let ready = false;

const json = (data, status, cors) => new Response(JSON.stringify(data), {
  status,
  headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...cors },
});

async function sha(text) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return new Uint8Array(buf);
}
function toHex(u8) { return [...u8].map((b) => b.toString(16).padStart(2, '0')).join(''); }

async function safeEqual(a, b) {
  const [x, y] = await Promise.all([sha(a), sha(b)]);
  return crypto.subtle.timingSafeEqual(x, y);
}

async function init(db) {
  if (ready) return;
  await db.batch([
    db.prepare('CREATE TABLE IF NOT EXISTS messages (id INTEGER PRIMARY KEY AUTOINCREMENT, vid TEXT NOT NULL, name TEXT, contact TEXT, body TEXT NOT NULL, ts INTEGER NOT NULL, read INTEGER NOT NULL DEFAULT 0, from_owner INTEGER NOT NULL DEFAULT 0)'),
    db.prepare('CREATE INDEX IF NOT EXISTS idx_messages_vid ON messages (vid, ts)'),
    db.prepare('CREATE TABLE IF NOT EXISTS hits (kind TEXT NOT NULL, key TEXT NOT NULL, ts INTEGER NOT NULL)'),
    db.prepare('CREATE INDEX IF NOT EXISTS idx_hits ON hits (kind, key, ts)'),
  ]);
  try { await db.prepare('ALTER TABLE messages ADD COLUMN from_owner INTEGER NOT NULL DEFAULT 0').run(); } catch (_) { /* column already there */ }
  ready = true;
}

async function count(db, kind, key, since) {
  const r = await db.prepare('SELECT COUNT(*) AS n FROM hits WHERE kind = ?1 AND key = ?2 AND ts > ?3').bind(kind, key, since).first();
  return r ? r.n : 0;
}
const hit = (db, kind, key, ts) => db.prepare('INSERT INTO hits (kind, key, ts) VALUES (?1, ?2, ?3)').bind(kind, key, ts).run();

function corsFor(request, env) {
  const allowed = String(env.ALLOWED_ORIGINS || '').split(',').map((s) => s.trim()).filter(Boolean);
  const origin = request.headers.get('Origin') || '';
  const ok = allowed.includes(origin);
  return {
    ok,
    headers: ok ? {
      'Access-Control-Allow-Origin': origin,
      'Access-Control-Allow-Headers': 'Content-Type, Authorization',
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
      'Access-Control-Max-Age': '86400',
      Vary: 'Origin',
    } : { Vary: 'Origin' },
  };
}

async function isOwner(request, env, db, ipKey) {
  const now = Date.now();
  if (await count(db, 'authfail', ipKey, now - 15 * 60 * 1000) >= 10) return 'locked';
  const m = /^Bearer (.+)$/.exec(request.headers.get('Authorization') || '');
  const secret = String(env.ADMIN_TOKEN || '');
  if (secret.length < 16) return 'unconfigured';
  if (secret.length >= 16 && m && await safeEqual(m[1], secret)) return 'ok';
  await hit(db, 'authfail', ipKey, now);
  return 'no';
}

async function notify(env, row) {
  if (!env.RESEND_API_KEY || !env.NOTIFY_EMAIL || !env.FROM_EMAIL) return;
  try {
    await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from: env.FROM_EMAIL,
        to: [env.NOTIFY_EMAIL],
        subject: `رسالة جديدة من ${row.name || 'زائر'}`,
        text: `${row.name || ''}\n${row.contact || ''}\n\n${row.body}`,
      }),
    });
  } catch (_) { /* notification is best effort */ }
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const cors = corsFor(request, env);
    if (request.method === 'OPTIONS') return new Response(null, { status: cors.ok ? 204 : 403, headers: cors.headers });
    if (!env.DB) return json({ error: 'DB binding missing' }, 500, cors.headers);
    await init(env.DB);
    const db = env.DB;
    const ip = request.headers.get('CF-Connecting-IP') || 'unknown';
    const ipKey = toHex(await sha(`${ip}|${env.ADMIN_TOKEN || 'x'}`)).slice(0, 32);
    const now = Date.now();

    // ---- public: visitor message
    if (url.pathname === '/api/message' && request.method === 'POST') {
      if (!cors.ok) return json({ error: 'forbidden' }, 403, cors.headers);
      let b;
      try { b = await request.json(); } catch (_) { return json({ error: 'bad json' }, 400, cors.headers); }
      if (b && b.website) return json({ ok: true }, 200, cors.headers); // honeypot filled: pretend success
      const message = String(b?.message || '').trim();
      const name = String(b?.name || '').trim().slice(0, MAX.name);
      const contact = String(b?.contact || '').trim().slice(0, MAX.contact);
      if (message.length < 2 || message.length > MAX.message) return json({ error: 'invalid message' }, 400, cors.headers);
      if (await count(db, 'msg', ipKey, now - 3600e3) >= 5 || await count(db, 'msg', ipKey, now - 86400e3) >= 20 || await count(db, 'msgall', 'all', now - 86400e3) >= 300) {
        return json({ error: 'rate limited' }, 429, cors.headers);
      }
      const vid = /^[\w-]{16,64}$/.test(String(b?.vid || '')) ? String(b.vid) : crypto.randomUUID();
      const ins = await db.batch([
        db.prepare('INSERT INTO messages (vid, name, contact, body, ts) VALUES (?1, ?2, ?3, ?4, ?5)').bind(vid, name, contact, message, now),
        db.prepare('INSERT INTO hits (kind, key, ts) VALUES (\'msg\', ?1, ?2)').bind(ipKey, now),
        db.prepare('INSERT INTO hits (kind, key, ts) VALUES (\'msgall\', \'all\', ?1)').bind(now),
        db.prepare('DELETE FROM hits WHERE ts < ?1').bind(now - 2 * 86400e3),
      ]);
      ctx.waitUntil(notify(env, { name, contact, body: message }));
      return json({ ok: true, vid, id: ins[0].meta.last_row_id }, 200, cors.headers);
    }

    // ---- public: visitor reads their own thread (owner replies included)
    if (url.pathname === '/api/thread' && request.method === 'GET') {
      if (!cors.ok) return json({ error: 'forbidden' }, 403, cors.headers);
      const vid = String(url.searchParams.get('vid') || '');
      if (!/^[\w-]{16,64}$/.test(vid)) return json({ messages: [] }, 200, cors.headers);
      if (await count(db, 'poll', ipKey, now - 60e3) >= 30) return json({ error: 'rate limited' }, 429, cors.headers);
      await hit(db, 'poll', ipKey, now);
      const after = Math.max(0, parseInt(url.searchParams.get('after') || '0', 10) || 0);
      const { results } = await db.prepare('SELECT id, body, ts, from_owner FROM messages WHERE vid = ?1 AND id > ?2 ORDER BY id ASC LIMIT 200').bind(vid, after).all();
      return json({ messages: results }, 200, cors.headers);
    }

    // ---- private: owner only
    if (url.pathname.startsWith('/api/')) {
      if (!cors.ok && request.headers.get('Origin')) return json({ error: 'forbidden' }, 403, cors.headers);
      const auth = await isOwner(request, env, db, ipKey);
      if (auth === 'locked') return json({ error: 'too many attempts' }, 429, cors.headers);
      if (auth === 'unconfigured') return json({ error: 'admin token not configured' }, 503, cors.headers);
      if (auth !== 'ok') return json({ error: 'unauthorized' }, 401, cors.headers);

      if (url.pathname === '/api/ping') return json({ ok: true }, 200, cors.headers);

      if (url.pathname === '/api/messages' && request.method === 'GET') {
        const { results } = await db.prepare('SELECT id, vid, name, contact, body, ts, read, from_owner FROM messages ORDER BY ts DESC LIMIT 500').all();
        const unread = results.filter((r) => !r.read && !r.from_owner).length;
        return json({ messages: results, unread }, 200, cors.headers);
      }
      if (url.pathname === '/api/reply' && request.method === 'POST') {
        let b;
        try { b = await request.json(); } catch (_) { return json({ error: 'bad json' }, 400, cors.headers); }
        const vid = /^[\w-]{16,64}$/.test(String(b?.vid || '')) ? String(b.vid) : null;
        const body = String(b?.body || '').trim();
        if (!vid || body.length < 1 || body.length > MAX.message) return json({ error: 'invalid' }, 400, cors.headers);
        const r = await db.prepare('INSERT INTO messages (vid, name, contact, body, ts, read, from_owner) VALUES (?1, \'\', \'\', ?2, ?3, 1, 1)').bind(vid, body, now).run();
        await db.prepare('UPDATE messages SET read = 1 WHERE vid = ?1').bind(vid).run();
        return json({ ok: true, id: r.meta.last_row_id }, 200, cors.headers);
      }
      if ((url.pathname === '/api/read' || url.pathname === '/api/delete') && request.method === 'POST') {
        let b;
        try { b = await request.json(); } catch (_) { return json({ error: 'bad json' }, 400, cors.headers); }
        const vid = /^[\w-]{16,64}$/.test(String(b?.vid || '')) ? String(b.vid) : null;
        const ids = Array.isArray(b?.ids) ? b.ids.map(Number).filter(Number.isInteger).slice(0, 500) : [];
        if (!vid && !ids.length) return json({ error: 'nothing selected' }, 400, cors.headers);
        const del = url.pathname === '/api/delete';
        const stmts = [];
        if (vid) stmts.push(db.prepare(del ? 'DELETE FROM messages WHERE vid = ?1' : 'UPDATE messages SET read = 1 WHERE vid = ?1').bind(vid));
        for (const id of ids) stmts.push(db.prepare(del ? 'DELETE FROM messages WHERE id = ?1' : 'UPDATE messages SET read = 1 WHERE id = ?1').bind(id));
        await db.batch(stmts);
        return json({ ok: true }, 200, cors.headers);
      }
    }
    return json({ error: 'not found' }, 404, cors.headers);
  },
};
