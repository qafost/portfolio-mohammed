/* Private per-client project tracking page. Reads ?k=<long random key> and renders
   the client's project state from the owner's worker. The key is the only access. */
(() => {
'use strict';
const WORKER = '__WORKER_URL__';
const WA = '__WA_NUMBER__';
const $ = (s) => document.querySelector(s);
const esc = (v) => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

if (WA) {
  const waMsg = encodeURIComponent('السلام عليكم يا محمد، بكلمك بخصوص المشروع.');
  $('#wa').href = 'https://wa.me/' + WA + '?text=' + waMsg;
  $('#waerr').href = 'https://wa.me/' + WA;
} else { $('#wa').hidden = true; $('#waerr').hidden = true; }

const key = new URLSearchParams(location.search).get('k') || '';

function showErr() {
  $('#load').hidden = true;
  $('#page').hidden = true;
  $('#err').hidden = false;
}

function fmtDate(ts) {
  try { return new Date(ts).toLocaleDateString('ar-EG', { day: 'numeric', month: 'long', year: 'numeric' }); } catch (_) { return ''; }
}

function render(c, updated) {
  $('#load').hidden = true;
  document.title = (c.project || 'متابعة المشروع') + ' | __BRAND__';
  $('#cname').textContent = c.name || '';
  $('#cproj').textContent = c.project || '';

  const stages = Array.isArray(c.stages) ? c.stages : [];
  if (stages.length) {
    const done = stages.filter((s) => s.done).length;
    const pct = Math.round((done / stages.length) * 100);
    $('#prog').hidden = false;
    $('#pbar').style.width = pct + '%';
    $('#ppct').textContent = pct + '%';
    const curIdx = stages.findIndex((s) => !s.done);
    $('#stages').innerHTML = stages.map((s, i) => {
      const cls = s.done ? 'done' : (i === curIdx ? 'cur' : 'next');
      return '<li class="' + cls + '"><span class="dot">' + (s.done ? '&#10003;' : '') + '</span><div><b>' + esc(s.t) + '</b>' +
        (s.date ? '<small>' + esc(s.date) + '</small>' : '') + '</div></li>';
    }).join('');
    $('#stagessc').hidden = false;
  }

  const files = (Array.isArray(c.files) ? c.files : []).filter((f) => f.t && f.u);
  if (files.length) {
    $('#files').innerHTML = files.map((f) =>
      '<a class="file" href="' + esc(f.u) + '" target="_blank" rel="noopener noreferrer"><span>' + esc(f.t) + '</span><i>&#8599;</i></a>').join('');
    $('#filesc').hidden = false;
  }

  const invs = (Array.isArray(c.invoices) ? c.invoices : []).filter((x) => x.t);
  if (invs.length) {
    $('#invs').innerHTML = invs.map((x) =>
      '<div class="inv"><div><b>' + esc(x.t) + '</b>' + (x.amount ? '<small>' + esc(x.amount) + '</small>' : '') + '</div>' +
      '<span class="chip ' + (x.status === 'paid' ? 'paid' : 'due') + '">' + (x.status === 'paid' ? 'مدفوعة' : 'مستحقة') + '</span></div>').join('');
    $('#invsc').hidden = false;
  }

  if (c.note) { $('#note').textContent = c.note; $('#notesc').hidden = false; }
  if (updated) $('#upd').textContent = 'آخر تحديث: ' + fmtDate(updated);
  $('#page').hidden = false;
}

async function boot() {
  if (!WORKER || !/^[A-Za-z0-9_-]{24,64}$/.test(key)) { showErr(); return; }
  try {
    const r = await fetch(WORKER + '/api/client?key=' + encodeURIComponent(key), { cache: 'no-store' });
    if (!r.ok) { showErr(); return; }
    const j = await r.json();
    if (!j || !j.client) { showErr(); return; }
    render(j.client, j.updated);
  } catch (_) {
    showErr();
  }
}
boot();
})();
