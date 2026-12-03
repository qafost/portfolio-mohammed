/* Product image cleaner for the admin panel.
   Upload a photo with a logo/frame/text -> auto-detect + crop the frame, paint over
   logo/text with a brush, erase with a real inpainting neural net (MI-GAN by Picsart
   AI Research, ONNX, runs fully in the browser via onnxruntime-web - no server, no API),
   export PNG at full working resolution. Falls back to a classic diffusion fill if the
   model can't load. Brand presets remember a factory's frame crop + logo mask and
   re-apply them to later photos (synced through the inbox worker, mirrored locally). */
(() => {
'use strict';
const $ = (s, c) => (c || document).querySelector(s);

function clampN(v, a, b) { return Math.max(a, Math.min(b, v)); }

// ---------- neural model ----------
let sessionP = null;
async function getSession(onProgress) {
  if (sessionP) return sessionP;
  sessionP = (async () => {
    if (!window.ort) throw new Error('ort missing');
    ort.env.wasm.wasmPaths = '/portfolio-mohammed/manage-e8rim83eyw/vendor/';
    ort.env.wasm.numThreads = 1; // GitHub Pages has no cross-origin isolation; threads need it
    const r = await fetch('vendor/migan.onnx');
    if (!r.ok) throw new Error('model fetch ' + r.status);
    const total = +r.headers.get('content-length') || 29546882; // compressed size when Pages gzips; real size is bigger
    const reader = r.body.getReader();
    const chunks = [];
    let got = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(value); got += value.length;
      if (onProgress) onProgress(Math.min(1, got / total));
    }
    const buf = new Uint8Array(got);
    let off = 0;
    for (const c of chunks) { buf.set(c, off); off += c.length; }
    return ort.InferenceSession.create(buf.buffer, { executionProviders: ['wasm'] });
  })();
  sessionP.catch(() => { sessionP = null; }); // a failed load may be retried
  return sessionP;
}

// run MI-GAN: image uint8 [1,3,H,W] RGB, mask uint8 [1,1,H,W] with 255=keep 0=fill
async function neuralErase(imgData, mask) {
  const w = imgData.width, h = imgData.height, d = imgData.data;
  const n = w * h;
  const img = new Uint8Array(3 * n), mk = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    img[i] = d[i * 4]; img[n + i] = d[i * 4 + 1]; img[2 * n + i] = d[i * 4 + 2];
    mk[i] = mask[i] ? 0 : 255;
  }
  const sess = await getSession();
  const feeds = {
    image: new ort.Tensor('uint8', img, [1, 3, h, w]),
    mask: new ort.Tensor('uint8', mk, [1, 1, h, w]),
  };
  const out = await sess.run(feeds);
  const res = out[sess.outputNames[0]].data;
  for (let i = 0; i < n; i++) {
    if (!mask[i]) continue; // keep original pixels outside the mask byte-for-byte
    d[i * 4] = res[i]; d[i * 4 + 1] = res[n + i]; d[i * 4 + 2] = res[2 * n + i]; d[i * 4 + 3] = 255;
  }
}

// ---------- fallback: seed masked pixels from nearest unmasked boundary (BFS), then smooth inside the mask
function inpaint(imgData, mask) {
  const w = imgData.width, h = imgData.height, d = imgData.data;
  const idx = new Int32Array(w * h).fill(-1);
  const qx = new Int32Array(w * h), qy = new Int32Array(w * h);
  let qs = 0, qe = 0;
  const col = new Float32Array(w * h * 3);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x, o = i * 4;
    col[i * 3] = d[o]; col[i * 3 + 1] = d[o + 1]; col[i * 3 + 2] = d[o + 2];
  }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x;
    if (!mask[i]) {
      const nearMask = (x > 0 && mask[i - 1]) || (x < w - 1 && mask[i + 1]) || (y > 0 && mask[i - w]) || (y < h - 1 && mask[i + w]);
      if (nearMask) { idx[i] = -2; qx[qe] = x; qy[qe] = y; qe++; }
    }
  }
  const DX = [1, -1, 0, 0], DY = [0, 0, 1, -1];
  while (qs < qe) {
    const x = qx[qs], y = qy[qs]; qs++;
    const i = y * w + x;
    for (let k = 0; k < 4; k++) {
      const nx = x + DX[k], ny = y + DY[k];
      if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
      const ni = ny * w + nx;
      if (mask[ni] && idx[ni] === -1) {
        idx[ni] = i;
        col[ni * 3] = col[i * 3]; col[ni * 3 + 1] = col[i * 3 + 1]; col[ni * 3 + 2] = col[i * 3 + 2];
        if (qe < qx.length) { qx[qe] = nx; qy[qe] = ny; qe++; }
      }
    }
  }
  let count = 0; for (let i = 0; i < mask.length; i++) if (mask[i]) count++;
  const passes = clampN(Math.round(Math.sqrt(count)), 40, 260);
  let cur = col, tmp = new Float32Array(col);
  for (let p = 0; p < passes; p++) {
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = y * w + x;
      if (!mask[i]) continue;
      let r = 0, g = 0, b = 0, n = 0;
      if (x > 0) { r += cur[(i - 1) * 3]; g += cur[(i - 1) * 3 + 1]; b += cur[(i - 1) * 3 + 2]; n++; }
      if (x < w - 1) { r += cur[(i + 1) * 3]; g += cur[(i + 1) * 3 + 1]; b += cur[(i + 1) * 3 + 2]; n++; }
      if (y > 0) { r += cur[(i - w) * 3]; g += cur[(i - w) * 3 + 1]; b += cur[(i - w) * 3 + 2]; n++; }
      if (y < h - 1) { r += cur[(i + w) * 3]; g += cur[(i + w) * 3 + 1]; b += cur[(i + w) * 3 + 2]; n++; }
      tmp[i * 3] = r / n; tmp[i * 3 + 1] = g / n; tmp[i * 3 + 2] = b / n;
    }
    const sw = cur; cur = tmp; tmp = sw;
  }
  for (let i = 0; i < w * h; i++) {
    if (!mask[i]) continue;
    const o = i * 4;
    d[o] = cur[i * 3]; d[o + 1] = cur[i * 3 + 1]; d[o + 2] = cur[i * 3 + 2]; d[o + 3] = 255;
  }
}

// detect near-uniform border bands (frames) from each edge; returns {t,b,l,r} fractions
function detectFrame(cv, ctx) {
  const w = cv.width, h = cv.height;
  const d = ctx.getImageData(0, 0, w, h).data;
  const uniform = (offset, stride, n) => {
    let r = 0, g = 0, b = 0, m = 0;
    for (let i = 0; i < n; i++) { const o = (offset + i * stride) * 4; r += d[o]; g += d[o + 1]; b += d[o + 2]; m++; }
    r /= m; g /= m; b /= m;
    let varr = 0;
    for (let i = 0; i < n; i++) { const o = (offset + i * stride) * 4; const dd = Math.abs(d[o] - r) + Math.abs(d[o + 1] - g) + Math.abs(d[o + 2] - b); varr += dd; }
    return varr / m < 24;
  };
  const maxBand = 0.18;
  const count = (horizontal, fromStart) => {
    const n = Math.floor((horizontal ? h : w) * maxBand);
    let c = 0;
    for (let k = 0; k < n; k++) {
      const line = fromStart ? k : (horizontal ? h - 1 - k : w - 1 - k);
      const ok = horizontal ? uniform(line * w, 1, w) : uniform(line, w, h);
      if (!ok) break;
      c++;
    }
    return c;
  };
  return { t: count(true, true) / h, b: count(true, false) / h, l: count(false, true) / w, r: count(false, false) / w };
}

// ---------- brand presets ----------
const PRESET_KEY = 'cleaner.presets.v1';
const loadLocalPresets = () => { try { return JSON.parse(localStorage.getItem(PRESET_KEY) || '[]'); } catch (_) { return []; } };
const saveLocalPresets = (p) => { try { localStorage.setItem(PRESET_KEY, JSON.stringify(p)); } catch (_) { /* full */ } };
async function syncPresets(list) {
  try {
    const w = String(window.__contentWorkerUrl || '').replace(/\/+$/, '');
    const tok = window.__adminToken || '';
    if (!w || !tok) return;
    await fetch(w + '/api/cleaner/presets', { method: 'POST', headers: { Authorization: 'Bearer ' + tok, 'Content-Type': 'application/json' }, body: JSON.stringify({ presets: list }) });
  } catch (_) { /* offline or worker down; local copy is the fallback */ }
}
async function fetchPresets() {
  try {
    const w = String(window.__contentWorkerUrl || '').replace(/\/+$/, '');
    const tok = window.__adminToken || '';
    if (!w || !tok) return null;
    const r = await fetch(w + '/api/cleaner/presets', { headers: { Authorization: 'Bearer ' + tok }, cache: 'no-store' });
    if (!r.ok) return null;
    return (await r.json()).presets || [];
  } catch (_) { return null; }
}

window.CleanerTool = function mount(host) {
  const MAXDIM = 2600;
  let bmp = null, W = 0, H = 0;
  let base = null;
  let crop = { t: 0, b: 0, l: 0, r: 0 };
  let brush = 40, painting = false, last = null;
  let maskCv = null, maskCtx = null;
  let presets = loadLocalPresets();
  const undoStack = [];

  host.replaceChildren();
  const card = el2('div', { class: 'card cleaner', style: 'max-width:none' });
  card.append(el2('h2', { text: 'تنضيف صور المنتجات بالذكاء الاصطناعي' }));
  card.append(el2('p', { class: 'hint', text: 'ارفع صورة فيها لوجو أو إطار أو كتابة: اقص الإطار، ظلل اللوجو أو الكلام بالفرشاة، ودوس "امسح المحدد". المسح بيشتغل بموديل ذكاء اصطناعي حقيقي (MI-GAN) بييجهز الصورة جوّه المتصفح، مفيش سيرفر ولا اشتراك. أول استخدام بيحمّل الموديل (~30MB مرة واحدة وبعدين بيتحفظ في الكاش). القص نضيف دايمًا؛ المسح ممتاز على الخلفيات الهادية، وعلى خلفية فيها تفاصيل كتير ممكن يبان فرق بسيط مكان المسح. احفظ إعداد الماركة (القص + مكان اللوجو) مرة واحدة وطبّقه على كل صورها بعد كده.' }));

  const upBtn = el2('button', { class: 'btn sm primary', type: 'button', text: 'رفع صورة' });
  const fileIn = el2('input', { type: 'file', accept: 'image/*', hidden: true });
  upBtn.addEventListener('click', () => fileIn.click());

  const stage = el2('div', { class: 'cl-stage', hidden: true });
  const view = el2('canvas', { class: 'cl-view' });
  stage.append(view);

  const ctl = el2('div', { class: 'cl-ctl', hidden: true });
  const mkRange = (label, min, max, val, on) => {
    const inp = el2('input', { type: 'range', min, max, value: val, dir: 'ltr' });
    inp.addEventListener('input', () => on(+inp.value));
    return el2('label', { class: 'cl-range' }, el2('span', { text: label }), inp);
  };
  const cropSliders = {
    t: mkRange('قص من فوق', 0, 40, 0, (v) => { crop.t = v / 100; draw(); }),
    b: mkRange('قص من تحت', 0, 40, 0, (v) => { crop.b = v / 100; draw(); }),
    l: mkRange('قص من الشمال', 0, 40, 0, (v) => { crop.l = v / 100; draw(); }),
    r: mkRange('قص من اليمين', 0, 40, 0, (v) => { crop.r = v / 100; draw(); }),
    brush: mkRange('حجم الفرشاة', 6, 160, brush, (v) => { brush = v; }),
  };
  const btnCrop = el2('button', { class: 'btn sm', type: 'button', text: 'تطبيق القص' });
  const btnErase = el2('button', { class: 'btn sm primary', type: 'button', text: 'امسح المحدد' });
  const btnUndo = el2('button', { class: 'btn sm', type: 'button', text: 'تراجع' });
  const btnDl = el2('button', { class: 'btn sm primary', type: 'button', text: 'تنزيل النتيجة PNG' });
  const btnNew = el2('button', { class: 'btn sm ghost', type: 'button', text: 'صورة تانية' });
  const msg = el2('p', { class: 'msg' });

  // presets UI
  const presetName = el2('input', { type: 'text', placeholder: 'اسم الماركة / المصنع', style: 'max-width:200px' });
  const btnSavePreset = el2('button', { class: 'btn sm', type: 'button', text: 'حفظ كإعداد ماركة' });
  const presetSel = el2('select', { style: 'max-width:200px' });
  const btnApplyPreset = el2('button', { class: 'btn sm', type: 'button', text: 'تطبيق الإعداد' });
  const btnDelPreset = el2('button', { class: 'btn sm ghost', type: 'button', text: 'مسح الإعداد' });
  const presetBox = el2('details', { class: 'cl-presets' },
    el2('summary', { text: 'إعدادات الماركات (قص + مكان اللوجو محفوظين لكل مصنع)' }),
    el2('div', { class: 'row', style: 'margin-top:8px;flex-wrap:wrap' }, presetName, btnSavePreset, presetSel, btnApplyPreset, btnDelPreset));

  ctl.append(
    el2('div', { class: 'cl-grid' }, cropSliders.t, cropSliders.b, cropSliders.l, cropSliders.r, cropSliders.brush),
    el2('div', { class: 'row', style: 'margin-top:10px;flex-wrap:wrap' }, btnCrop, btnErase, btnUndo, btnDl, btnNew),
    presetBox, msg);
  card.append(el2('div', { class: 'row' }, upBtn, fileIn), stage, ctl);
  host.append(card);

  function el2(tag, props, ...kids) {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(props || {})) {
      if (k === 'class') n.className = v;
      else if (k === 'text') n.textContent = v;
      else if (v === true) n.setAttribute(k, '');
      else if (v !== false && v != null) n.setAttribute(k, v);
    }
    for (const k of kids.flat()) if (k != null) n.append(k.nodeType ? k : document.createTextNode(String(k)));
    return n;
  }

  function refreshPresetSel() {
    presetSel.replaceChildren(el2('option', { value: '', text: presets.length ? 'اختار ماركة...' : 'لسه مفيش إعدادات' }));
    for (const p of presets) presetSel.append(el2('option', { value: p.id, text: p.name }));
  }
  refreshPresetSel();
  fetchPresets().then((remote) => {
    if (!remote) return;
    const byId = new Map(presets.map((p) => [p.id, p]));
    for (const p of remote) byId.set(p.id, p); // remote wins on conflict
    presets = [...byId.values()].sort((a, b) => b.ts - a.ts);
    saveLocalPresets(presets); refreshPresetSel();
  });

  btnSavePreset.addEventListener('click', () => {
    const name = presetName.value.trim();
    if (!name) { msg.classList.remove('ok'); msg.textContent = 'اكتب اسم الماركة الأول.'; return; }
    if (!maskCv) { msg.classList.remove('ok'); msg.textContent = 'ارفع صورة وظبط القص/التظليل الأول.'; return; }
    const small = document.createElement('canvas'); small.width = 256; small.height = 256;
    small.getContext('2d').drawImage(maskCv, 0, 0, 256, 256);
    const p = { id: 'p' + Date.now().toString(36), name, crop: { ...crop }, mask: small.toDataURL('image/png'), ts: Date.now() };
    presets = [p, ...presets.filter((x) => x.name !== name)].slice(0, 40);
    saveLocalPresets(presets); syncPresets(presets); refreshPresetSel();
    presetSel.value = p.id;
    msg.textContent = 'اتحفظ إعداد "' + name + '" ✓ هيشتغل على أي صورة تانية من نفس المصنع.'; msg.classList.add('ok');
  });

  btnApplyPreset.addEventListener('click', () => {
    const p = presets.find((x) => x.id === presetSel.value);
    if (!p) { msg.classList.remove('ok'); msg.textContent = 'اختار ماركة من القايمة.'; return; }
    if (!base) { msg.classList.remove('ok'); msg.textContent = 'ارفع الصورة الأول.'; return; }
    crop = { ...p.crop };
    for (const k of ['t', 'b', 'l', 'r']) cropSliders[k].querySelector('input').value = Math.round(crop[k] * 100);
    if (p.mask) {
      const im = new Image();
      im.onload = () => {
        maskCtx.clearRect(0, 0, W, H);
        maskCtx.drawImage(im, 0, 0, W, H);
        // mask image stored white-on-transparent? it is red strokes; force red paint style
        draw();
        msg.textContent = 'اتطبق إعداد "' + p.name + '" ✓ راجع التظليل ودوس "امسح المحدد".'; msg.classList.add('ok');
      };
      im.src = p.mask;
    } else { draw(); }
  });

  btnDelPreset.addEventListener('click', () => {
    const p = presets.find((x) => x.id === presetSel.value);
    if (!p) return;
    presets = presets.filter((x) => x.id !== p.id);
    saveLocalPresets(presets); syncPresets(presets); refreshPresetSel();
    msg.textContent = 'اتمسح إعداد "' + p.name + '".'; msg.classList.remove('ok');
  });

  function cropRect() {
    const x = Math.round(crop.l * W), y = Math.round(crop.t * H);
    return { x, y, w: Math.max(8, W - x - Math.round(crop.r * W)), h: Math.max(8, H - y - Math.round(crop.b * H)) };
  }

  function draw() {
    if (!base) return;
    const r = cropRect();
    const scale = Math.min(1, view.parentElement.clientWidth / r.w || 1);
    view.width = Math.round(r.w * scale); view.height = Math.round(r.h * scale);
    const c = view.getContext('2d');
    c.imageSmoothingEnabled = true;
    c.drawImage(base, r.x, r.y, r.w, r.h, 0, 0, view.width, view.height);
    if (maskCv) {
      c.save(); c.globalAlpha = 0.45;
      c.drawImage(maskCv, r.x, r.y, r.w, r.h, 0, 0, view.width, view.height);
      c.restore();
    }
  }

  function pointerPos(e) {
    const rect = view.getBoundingClientRect();
    const r = cropRect();
    return { x: (e.clientX - rect.left) / rect.width * r.w + r.x, y: (e.clientY - rect.top) / rect.height * r.h + r.y };
  }
  function paintTo(p) {
    maskCtx.strokeStyle = '#e5484d'; maskCtx.fillStyle = '#e5484d';
    maskCtx.lineWidth = brush; maskCtx.lineCap = 'round'; maskCtx.lineJoin = 'round';
    if (last) { maskCtx.beginPath(); maskCtx.moveTo(last.x, last.y); maskCtx.lineTo(p.x, p.y); maskCtx.stroke(); }
    else { maskCtx.beginPath(); maskCtx.arc(p.x, p.y, brush / 2, 0, 7); maskCtx.fill(); }
    last = p;
  }
  view.addEventListener('pointerdown', (e) => { if (!base) return; painting = true; last = null; view.setPointerCapture(e.pointerId); paintTo(pointerPos(e)); draw(); e.preventDefault(); });
  view.addEventListener('pointermove', (e) => { if (!painting) return; paintTo(pointerPos(e)); draw(); e.preventDefault(); });
  view.addEventListener('pointerup', () => { painting = false; last = null; });

  function snapshot() {
    try { undoStack.push(base.getContext('2d').getImageData(0, 0, W, H)); if (undoStack.length > 5) undoStack.shift(); } catch (_) { /* memory */ }
  }

  btnUndo.addEventListener('click', () => {
    const prev = undoStack.pop();
    if (!prev) { msg.classList.remove('ok'); msg.textContent = 'مفيش حاجة للتراجع عنها.'; return; }
    base.getContext('2d').putImageData(prev, 0, 0);
    msg.textContent = ''; draw();
  });

  btnCrop.addEventListener('click', () => {
    if (!base) return;
    const r = cropRect();
    if (r.w === W && r.h === H) { msg.classList.remove('ok'); msg.textContent = 'مفيش قص متظبط.'; return; }
    snapshot();
    const nc = document.createElement('canvas'); nc.width = r.w; nc.height = r.h;
    nc.getContext('2d').drawImage(base, r.x, r.y, r.w, r.h, 0, 0, r.w, r.h);
    base = nc; W = r.w; H = r.h; crop = { t: 0, b: 0, l: 0, r: 0 };
    for (const k of ['t', 'b', 'l', 'r']) cropSliders[k].querySelector('input').value = 0;
    maskCv = document.createElement('canvas'); maskCv.width = W; maskCv.height = H; maskCtx = maskCv.getContext('2d');
    msg.textContent = 'اتقص ✓'; msg.classList.add('ok'); draw();
  });

  btnErase.addEventListener('click', () => {
    if (!base || !maskCv) return;
    msg.classList.remove('ok');
    const md = maskCtx.getImageData(0, 0, W, H).data;
    const mask = new Uint8Array(W * H);
    let any = false;
    for (let i = 0; i < W * H; i++) { if (md[i * 4 + 3] > 40) { mask[i] = 1; any = true; } }
    if (!any) { msg.textContent = 'ظلل على اللوجو أو الكلام بالفرشاة الأول.'; return; }
    msg.textContent = 'بيجهّز الموديل... (أول مرة بتحمّل ~30MB)';
    btnErase.disabled = true;
    setTimeout(async () => {
      try {
        snapshot();
        const img = base.getContext('2d').getImageData(0, 0, W, H);
        try {
          await getSession((frac) => { msg.textContent = 'بيحمّل الموديل... ' + Math.round(frac * 100) + '%'; });
          msg.textContent = 'الموديل بيمسح المحدد...';
          await new Promise((res) => setTimeout(res, 30));
          await neuralErase(img, mask);
          msg.textContent = 'اتمسح بالذكاء الاصطناعي ✓ لو مش عاجبك دوس تراجع.';
        } catch (e) {
          msg.textContent = 'الموديل مش متاح دلوقتي، بيمسح بالطريقة الكلاسيكية...';
          await new Promise((res) => setTimeout(res, 30));
          inpaint(img, mask);
          msg.textContent = 'اتمسح (وضع احتياطي بدون الموديل) ✓ لو مش عاجبك دوس تراجع.';
        }
        base.getContext('2d').putImageData(img, 0, 0);
        maskCtx.clearRect(0, 0, W, H);
        msg.classList.add('ok');
        draw();
      } catch (e2) {
        msg.classList.remove('ok');
        msg.textContent = 'حصل خطأ أثناء المسح. جرّب مساحة أصغر.';
      } finally { btnErase.disabled = false; }
    }, 30);
  });

  btnDl.addEventListener('click', () => {
    if (!base) return;
    const r = cropRect();
    const out = document.createElement('canvas'); out.width = r.w; out.height = r.h;
    out.getContext('2d').drawImage(base, r.x, r.y, r.w, r.h, 0, 0, r.w, r.h);
    out.toBlob((blob) => {
      if (!blob) return;
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob); a.download = 'clean.png';
      a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    }, 'image/png');
  });

  btnNew.addEventListener('click', () => { base = null; bmp = null; undoStack.length = 0; stage.hidden = true; ctl.hidden = true; msg.textContent = ''; });

  fileIn.addEventListener('change', async () => {
    const f = fileIn.files[0]; fileIn.value = '';
    if (!f) return;
    try {
      bmp = await createImageBitmap(f);
      const scale = Math.min(1, MAXDIM / Math.max(bmp.width, bmp.height));
      W = Math.round(bmp.width * scale); H = Math.round(bmp.height * scale);
      base = document.createElement('canvas'); base.width = W; base.height = H;
      base.getContext('2d').drawImage(bmp, 0, 0, W, H);
      maskCv = document.createElement('canvas'); maskCv.width = W; maskCv.height = H; maskCtx = maskCv.getContext('2d');
      undoStack.length = 0;
      crop = detectFrame(base, base.getContext('2d'));
      for (const k of ['t', 'b', 'l', 'r']) cropSliders[k].querySelector('input').value = Math.round(crop[k] * 100);
      stage.hidden = false; ctl.hidden = false;
      msg.classList.add('ok');
      const found = crop.t || crop.b || crop.l || crop.r;
      msg.textContent = found ? 'لقيت إطار حوالين الصورة وظبطت القص تلقائيًا. راجعه ودوس "تطبيق القص".' : 'الصورة جاهزة. لو فيها إطار ظبط القص من السلايدرز، أو ظلل اللوجو بالفرشاة على طول.';
      draw();
    } catch (e) { msg.textContent = 'تعذّر قراءة الصورة.'; }
  });

  window.addEventListener('resize', () => { if (base) draw(); });
};
})();
