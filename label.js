// Label drawing: everything is in printer dots (203 dpi = 8 dots per mm).
const DPMM = 8, HEAD = 384, FONT = 'system-ui, Roboto, "Segoe UI", sans-serif';

// 24x24 line icons
const ICONS = {
  none:'', cup:'M4 8h12v6a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5zM16 10h2a3 3 0 0 1 0 6h-2M8 2v3M12 2v3M3 22h14',
  icecream:'M7 11a5 5 0 1 1 10 0zM7 11l5 11 5-11',
  milk:'M8 2h8v4l2 4v12H6V10l2-4zM8 6h8M6 13h12',
  snow:'M12 2v20M3 7l18 10M21 7L3 17M9 3l3 3 3-3M9 21l3-3 3 3',
  drop:'M12 2C8 8 5 11.5 5 15a7 7 0 0 0 14 0c0-3.500-3-7-7-13z',
  leaf:'M4 20C4 9 10 4 21 4c0 11-5 17-14 15M4 20L15 9',
  egg:'M12 2C8 2 5 9 5 14a7 7 0 0 0 14 0c0-5-3-12-7-12z',
  nut:'M12 6c5-3 9 1 8 6s-5 10-8 10-7-5-8-10 3-9 8-6zM12 6c0-2 1-3 3-4',
  wheat:'M12 22V4M12 8L8 5M12 8l4-3M12 13L7 10M12 13l5-3M12 18l-5-3M12 18l5-3',
  cake:'M4 21V12h16v9zM4 16c3 3 5-3 8 0s5-3 8 0M12 12V7M12 3v1',
  fruit:'M12 7c-6-4-10 2-8 8s5 8 8 6c3 2 6 0 8-6s-2-12-8-8zM12 7c0-3 1-4 4-5',
  clock:'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zM12 6v6l4 3',
  calendar:'M4 5h16v16H4zM4 10h16M8 2v5M16 2v5',
  warn:'M12 3L2 21h20zM12 10v5M12 18v.5',
  star:'M12 2l3 6.500 7 .800-5 4.700 1.500 7L12 17.500 5.500 21 7 14 2 9.300l7-.800z',
  heart:'M12 21C5 15 2 12 2 8a5 5 0 0 1 10-1 5 5 0 0 1 10 1c0 4-3 7-10 13z',
  box:'M3 7l9-4 9 4v10l-9 4-9-4zM3 7l9 4 9-4M12 11v10'
};
const SIZES = { XL:2.4, L:1.6, M:1, S:.75 };

function drawIcon(ctx, key, x, y, s, img) {
  ctx.save(); ctx.translate(x, y);
  if (key === 'custom' && img) {
    let k = Math.min(s / img.width, s / img.height);
    // tiny pixel art such as a QR code is enlarged in whole steps so its edges stay sharp
    if (img.width < 64 && k >= 1) { k = Math.floor(k); ctx.imageSmoothingEnabled = false; }
    ctx.drawImage(img, (s - img.width * k) / 2, (s - img.height * k) / 2, img.width * k, img.height * k);
  } else if (ICONS[key]) {
    ctx.scale(s / 24, s / 24); ctx.lineWidth = 2; ctx.lineCap = ctx.lineJoin = 'round';
    ctx.strokeStyle = '#000'; ctx.stroke(new Path2D(ICONS[key]));
  }
  ctx.restore();
}

function fillTokens(text, tpl, when) {
  const base = when ? new Date(when) : new Date();
  const use = new Date(base);
  if (tpl.unit === 'h') use.setHours(use.getHours() + (+tpl.shelf || 0));
  else use.setDate(use.getDate() + (+tpl.shelf || 0));
  const date = d => d.toLocaleDateString('en-GB', { day:'2-digit', month:'short', year:'numeric' });
  const time = d => d.toLocaleTimeString('en-US', { hour:'numeric', minute:'2-digit' });
  const day = d => d.toLocaleDateString('en-US', { weekday:'short' }).toUpperCase();
  const map = { today:date(base), time:time(base), day:day(base), useby:date(use), usetime:time(use), useday:day(use) };
  // non-breaking spaces keep a date or time on one line
  return text.replace(/\{(\w+)\}/g, (m, k) => Object.hasOwn(map, k) ? map[k].replace(/\s/g, '\u00a0') : m);
}

const fontOf = (l, base) => `${l.bold ? 800 : 500} ${Math.max(8, Math.round(base * SIZES[l.size]))}px ${FONT}`;

// Word wrap. Returns null if a word is too wide, unless `force` splits it.
function wrap(ctx, text, maxW, force) {
  const out = []; let cur = '';
  for (let word of text.split(/[ \t]+/).filter(Boolean)) {
    const next = cur ? cur + ' ' + word : word;
    if (ctx.measureText(next).width <= maxW) { cur = next; continue; }
    if (cur) out.push(cur);
    cur = '';
    while (ctx.measureText(word).width > maxW) {
      if (!force) return null;
      let n = Math.max(1, word.length - 1);
      while (n > 1 && ctx.measureText(word.slice(0, n)).width > maxW) n--;
      out.push(word.slice(0, n)); word = word.slice(n);
      if (!word) break;
    }
    cur = word;
  }
  if (cur) out.push(cur);
  return out;
}

function measure(ctx, lines, base, maxW, force) {
  const rows = []; let h = 0, w = 0;
  for (const l of lines) {
    ctx.font = fontOf(l, base);
    const size = parseInt(ctx.font.match(/(\d+)px/)[1]);
    const pad = l.inv ? 6 : 0;
    const parts = wrap(ctx, l.text, maxW - pad * 2, force);
    if (!parts) return null;
    for (const t of parts) {
      const rh = Math.ceil(size * 1.18) + (l.inv ? 4 : 0);
      rows.push({ t, l, font:ctx.font, y:h, h:rh }); h += rh;
      w = Math.max(w, ctx.measureText(t).width + pad * 2);
    }
    if (l.inv) rows[rows.length - 1].last = true;
    h += Math.round(base * .12);
  }
  return { rows, h, w:Math.ceil(w), base };
}

// Largest text that fits inside maxW x maxH.
function fit(ctx, lines, maxW, maxH, cap) {
  let lo = 8, hi = cap, best = null;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1, m = measure(ctx, lines, mid, maxW);
    if (m && m.h <= maxH) { best = m; lo = mid + 1; } else hi = mid - 1;
  }
  return best || measure(ctx, lines, 8, maxW, true);
}

// One label, in reading orientation. W or H of 0 means "auto".
function drawCell(tpl, W, H, across, when, img, code) {
  const ctx = document.createElement('canvas').getContext('2d');
  const lines = tpl.lines.map(l => ({ ...l, text:fillTokens(l.text, tpl, when).trim() })).filter(l => l.text);
  const pad = tpl.border === 'none' ? 6 : tpl.border === 'thick' ? 16 : 12;
  const hasIcon = tpl.icon === 'custom' ? !!img : !!ICONS[tpl.icon];
  const left = hasIcon && tpl.iconPos === 'left';
  const autoW = !W, autoH = !H;
  const needW = code ? barModules(code) * BAR_W + 40 : 0; // includes the blank margin scanners need
  const bh = code ? 80 : 0;
  const boxH = autoH ? 2000 : Math.max(10, H - pad * 2 - bh);
  const big = tpl.iconSize === 'large';
  const icon = !hasIcon ? 0 : big ? Math.round(Math.min((W || across * 2) * (left ? .5 : .9), (H || across * 2) * (left ? .9 : .7), 330)) : Math.round(Math.min(left ? (W || across * 2) * .28 : (W || across) * .35, (H || across) * (left ? .8 : .32), 120));
  const gap = hasIcon ? 8 : 0;
  const maxW = (autoW ? 1400 : W - pad * 2) - (left ? icon + gap : 0);
  const maxH = boxH - (hasIcon && !left ? icon + gap : 0);
  const cap = autoH ? Math.round((W || across) * .13) : 90;
  const m = fit(ctx, lines, maxW, Math.max(maxH, 10), cap);
  const textW = autoW ? m.w : maxW;
  const contentW = textW + (left ? icon + gap : 0);
  const contentH = left ? Math.max(icon, m.h) : m.h + (hasIcon ? icon + gap : 0);
  const cw = W || Math.max(Math.max(contentW, icon) + pad * 2, needW);
  const ch = H || contentH + pad * 2 + bh;
  const c = ctx.canvas; c.width = cw; c.height = ch;
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, cw, ch);

  // Content is scaled down as a last resort so nothing is ever clipped.
  const noFit = !!code && (cw < needW || ch < bh + pad * 2 + 20);
  const room = ch - (noFit ? 0 : bh);
  const k = Math.min(1, (cw - pad * 2) / contentW, (room - pad * 2) / contentH);
  ctx.save();
  ctx.translate((cw - contentW * k) / 2, (room - contentH * k) / 2); ctx.scale(k, k);
  if (hasIcon) drawIcon(ctx, tpl.icon, left ? 0 : (contentW - icon) / 2, left ? (contentH - icon) / 2 : 0, icon, img);
  const tx = left ? icon + gap : 0;
  const ty = left ? (contentH - m.h) / 2 : (hasIcon ? icon + gap : 0);
  ctx.textBaseline = 'middle'; ctx.textAlign = tpl.align;
  for (const r of m.rows) {
    ctx.font = r.font; ctx.fillStyle = '#000';
    const y = ty + r.y;
    if (r.l.inv) { ctx.fillRect(tx, y, textW, r.h + (r.last ? 0 : 1)); ctx.fillStyle = '#fff'; }
    const x = tpl.align === 'center' ? tx + textW / 2 : tx + (r.l.inv ? 6 : 0);
    ctx.fillText(r.t, x, y + r.h / 2 + 1);
  }
  ctx.restore();
  if (code && !noFit) drawBarcode(ctx, code, cw / 2, ch - pad - bh + 4, 54);

  if (tpl.border !== 'none') {
    const t = tpl.border === 'thick' ? 8 : 2;
    ctx.strokeStyle = '#000'; ctx.lineWidth = t; ctx.strokeRect(t / 2 + 1, t / 2 + 1, cw - t - 2, ch - t - 2);
  }
  return { canvas:c, noFit, small:lines.some(l => m.base * k * SIZES[l.size] < 14) };
}

// Full print strip: copies tiled across the roll with dashed cut lines.
function renderStrip(tpl, copies, when, img, codeAt) {
  const cols = +tpl.cols, across = Math.floor(HEAD / cols);
  const len = +tpl.len * DPMM, along = tpl.orient === 'along';
  const withCode = tpl.barcode === 'on' && codeAt;
  const make = i => {
    const code = withCode ? codeAt(i) : '';
    const d = along ? drawCell(tpl, len, across, across, when, img, code)
      : drawCell(tpl, across, len, across, when, img, code);
    if (along) {
      const r = document.createElement('canvas'); r.width = d.canvas.height; r.height = d.canvas.width;
      const x = r.getContext('2d'); x.translate(r.width, 0); x.rotate(Math.PI / 2); x.drawImage(d.canvas, 0, 0);
      d.canvas = r;
    }
    return d;
  };
  const { canvas:cell, small, noFit } = make(0);
  // fill every row so no paper is wasted, and stay under the browser's canvas height limit
  const cut = 17, maxRows = Math.max(1, Math.floor(30000 / (cell.height + cut)));
  const rows = Math.min(Math.ceil(copies / cols), maxRows);
  const count = rows * cols;
  const out = document.createElement('canvas');
  out.width = HEAD; out.height = rows * cell.height + (rows - 1) * cut;
  const ctx = out.getContext('2d');
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, out.width, out.height);
  for (let i = 0; i < count; i++)
    ctx.drawImage(withCode && i ? make(i).canvas : cell, (i % cols) * across, Math.floor(i / cols) * (cell.height + cut));
  ctx.strokeStyle = '#000'; ctx.lineWidth = 1; ctx.setLineDash([8, 6]);
  const dash = (a, b, c, d) => { ctx.beginPath(); ctx.moveTo(a, b); ctx.lineTo(c, d); ctx.stroke(); };
  for (let r = 1; r < rows; r++) { const y = r * (cell.height + cut) - 8.5; dash(0, y, HEAD, y); }
  for (let c = 1; c < cols; c++) dash(c * across + .5, 0, c * across + .5, out.height);
  return { canvas:out, small, noFit, count, capped:count < copies, cellMm:[across / DPMM, Math.round(cell.height / DPMM)] };
}
