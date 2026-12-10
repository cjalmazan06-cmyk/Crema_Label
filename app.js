const $ = id => document.getElementById(id);
const L = (text, size = 'M', bold = false, inv = false) => ({ text, size, bold, inv });
const T = (name, icon, lines, extra = {}) => ({ name, icon, iconPos:'top', lines, shelf:3, unit:'d', orient:'across', len:0, cols:'1', align:'center', border:'box', barcode:'off', iconSize:'small', ...extra });

// Shelf lives here are placeholders; set your own per ingredient.
const BUILTIN = [
  T('Prep / FIFO', 'clock', [L('INGREDIENT','XL',true), L('Prepped {day} {today} {time}'), L('USE BY {useday} {useby}','L',true,true), L('By: ____','S')], { len:40 }),
  T('Opened', 'milk', [L('FRESH MILK','XL',true), L('Opened {today} {time}'), L('USE BY {useby}','L',true,true)], { iconPos:'left', len:30 }),
  T('Thawed', 'drop', [L('THAWED','XL',true), L('Item: ________'), L('{today} {time}'), L('USE BY {useby} {usetime}','L',true,true)], { shelf:24, unit:'h', len:35 }),
  T('Frozen', 'snow', [L('FROZEN','XL',true), L('Item: ________'), L('In: {today}'), L('USE BY {useby}','L',true,true)], { shelf:30, len:35 }),
  T('Day dot', 'none', [L('{useday}','XL',true), L('use by {useby}','S')], { cols:'3', len:15 }),
  T('Jar / bin', 'box', [L('SUGAR','XL',true)], { iconPos:'left', len:20, border:'thick' }),
  T('Long shelf strip', 'cup', [L('COFFEE BEANS','XL',true)], { iconPos:'left', orient:'along', cols:'2' }),
  T('Allergen', 'warn', [L('ALLERGEN','XL',true,true), L('Contains: NUTS, DAIRY','L',true)], { len:30 }),
  T('Price tag', 'icecream', [L('Ube Ice Cream','L',true), L('₱ 85','XL',true)], { cols:'2', len:30 }),
  T('Takeout name', 'heart', [L('Name','XL',true), L('Enjoy your Crema!'), L('{today} {time}','S')], { border:'none' }),
  T('Calling card', 'custom', [L('CREMA','XL',true), L('Coffee & Ice Cream','M',true), L('Zamboanga City'), L('Follow us on Instagram','S'), L('@crema.icecreamcafe','M',true)], { imgData:CREMA_QR, iconSize:'large', iconPos:'left', orient:'along', len:'85' }),
  T('Blank', 'none', [L('Your text','L',true)])
];

const store = {
  get(k, d) { try { return JSON.parse(localStorage.getItem('cl.' + k)) ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem('cl.' + k, JSON.stringify(v)); } catch { toast('Could not save on this device'); } }
};
const copy = o => JSON.parse(JSON.stringify(o));
let mine = store.get('mine', []);
let tpl = store.get('draft', copy(BUILTIN[0]));
const cfg = { method:'serial', dark:140, tear:25, ...store.get('cfg', {}) };
let img = null, strip = null, lastInput = null;

let toastTimer;
function toast(msg) {
  $('toast').textContent = msg; $('toast').className = 'show';
  clearTimeout(toastTimer); toastTimer = setTimeout(() => $('toast').className = '', 3500);
}
function el(tag, props = {}, ...kids) { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; }
function iconCanvas(key, src) {
  const c = el('canvas', { width:48, height:48 }), draw = i => drawIcon(c.getContext('2d'), key, 2, 2, 44, i);
  if (key === 'custom' && src) { const i = new Image(); i.onload = () => draw(i); i.src = src; } else draw();
  return c;
}
const copies = () => Math.min(50, Math.max(1, parseInt($('copies').value) || 1));

async function loadImg() {
  img = null;
  if (tpl.imgData) { const i = new Image(); i.src = tpl.imgData; try { await i.decode(); img = i; } catch {} }
}

function render() {
  strip = renderStrip(tpl, copies(), $('when').value, img, i => Codes.peek(i));
  const c = $('preview'); c.width = strip.canvas.width; c.height = strip.canvas.height;
  const x = c.getContext('2d'); x.drawImage(strip.canvas, 0, 0);
  // show exactly what the 1-bit printer will produce
  const d = x.getImageData(0, 0, c.width, c.height), p = d.data;
  for (let i = 0; i < p.length; i += 4) p[i] = p[i+1] = p[i+2] = p[i] * .299 + p[i+1] * .587 + p[i+2] * .114 < cfg.dark ? 0 : 255;
  x.putImageData(d, 0, 0);
  sizePreview();
  const [w, h] = strip.cellMm;
  const noShelf = !(+tpl.shelf > 0) && tpl.lines.some(l => /\{use/.test(l.text));
  const warn = strip.noFit ? 'Barcode does not fit: use 1 across, a longer label, or Along the roll'
    : noShelf ? 'Set a shelf life: use-by is not valid yet'
    : strip.capped ? `Too long for one job: only ${strip.count} will print`
    : strip.small ? 'Text is getting very small: add length or remove text' : '';
  $('info').textContent = warn || `${strip.count} × label ${w} × ${h} mm`;
  $('info').className = warn ? 'warn' : '';
  syncControls();
  $('lenOut').textContent = +tpl.len ? tpl.len + ' mm' : 'Auto';
  store.set('draft', tpl);
}
// Tap-friendly buttons that mirror the underlying form fields
function syncControls() {
  document.querySelectorAll('[data-for]').forEach(b => b.classList.toggle('on', $(b.dataset.for).value === b.dataset.value));
}
function setField(id, value) { $(id).value = value; $(id).dispatchEvent(new Event('input')); syncControls(); }
function buildControls() {
  const button = (id, value, text) => {
    const b = el('button', { type:'button', textContent:text, onclick:() => setField(id, value) });
    b.dataset.for = id; b.dataset.value = value; return b;
  };
  document.querySelectorAll('select[data-seg]').forEach(s => {
    s.hidden = true;
    s.after(el('div', { className:'seg', role:'group', ariaLabel:s.ariaLabel }, ...[...s.options].map(o => button(s.id, o.value, o.text))));
  });
  document.querySelectorAll('[data-quick]').forEach(box =>
    box.append(...box.dataset.values.split(',').map(v => button(box.dataset.quick, v, box.dataset.quick === 'len' ? (v === '0' ? 'Auto' : v + ' mm') : v))));
  document.querySelectorAll('[data-step]').forEach(b => b.onclick = () => {
    const f = $(b.dataset.step);
    setField(f.id, Math.min(f.max === '' ? 999 : +f.max, Math.max(0, (+f.value || 0) + +b.dataset.by)));
  });
}
function sizePreview() {
  const c = $('preview'), box = $('paper');
  const k = Math.min((box.clientWidth - 30) / c.width, Math.max((box.clientHeight - 8) / c.height, .35), 1.5);
  c.style.width = c.width * k + 24 + 'px'; c.style.height = c.height * k + 'px';
}

function lineEditor() {
  $('lines').replaceChildren(...tpl.lines.map((l, i) => {
    const input = el('input', { value:l.text, ariaLabel:'Line ' + (i + 1) });
    input.oninput = () => { l.text = input.value; render(); };
    input.onfocus = () => lastInput = { input, l };
    const size = el('div', { className:'seg', role:'group', ariaLabel:'Text size' });
    for (const [v, t] of [['S','S'],['M','M'],['L','L'],['XL','XL']]) size.append(el('button', { textContent:t, className:l.size === v ? 'on' : '', onclick:e => {
      l.size = v; [...size.children].forEach(b => b.className = b === e.target ? 'on' : ''); render(); } }));
    const toggle = (key, label, title) => {
      const b = el('button', { textContent:label, title, ariaLabel:title, className:l[key] ? 'on' : '' });
      b.onclick = () => { l[key] = !l[key]; b.className = l[key] ? 'on' : ''; render(); };
      return b;
    };
    const del = el('button', { textContent:'✕', ariaLabel:'Remove line', onclick:() => { tpl.lines.splice(i, 1); lineEditor(); render(); } });
    const grip = el('button', { className:'grip', textContent:'⠿', title:'Drag to reorder', ariaLabel:'Reorder line ' + (i + 1) + ': drag, or use arrow keys' });
    const card = el('div', { className:'line' }, el('div', { className:'top' }, grip, input), el('div', { className:'row' }, size, toggle('bold','B','Bold'), toggle('inv','◼','White on black'), del));
    card.line = l;
    grip.onpointerdown = e => dragLine(e, card);
    grip.onkeydown = e => {
      const to = i + (e.key === 'ArrowUp' ? -1 : e.key === 'ArrowDown' ? 1 : 0);
      if (to === i || to < 0 || to >= tpl.lines.length) return;
      e.preventDefault(); tpl.lines.splice(to, 0, ...tpl.lines.splice(i, 1)); lineEditor(); render();
      $('lines').children[to].querySelector('.grip').focus();
    };
    return card;
  }));
}

// Mouse and touch reordering. The preview follows while dragging.
function dragLine(start, card) {
  if (start.button) return;
  start.preventDefault();
  const list = $('lines'), pane = $('edit');
  card.classList.add('dragging');
  const move = e => {
    const box = pane.getBoundingClientRect();
    if (e.clientY < box.top + 40) pane.scrollTop -= 12;
    else if (e.clientY > box.bottom - 40) pane.scrollTop += 12;
    const others = [...list.children].filter(c => c !== card);
    const before = others.find(c => { const r = c.getBoundingClientRect(); return e.clientY < r.top + r.height / 2; }) || null;
    if (card.nextElementSibling === before) return;
    list.insertBefore(card, before);
    tpl.lines = [...list.children].map(c => c.line); render();
  };
  const end = () => {
    removeEventListener('pointermove', move); removeEventListener('pointerup', end); removeEventListener('pointercancel', end);
    lineEditor();
  };
  addEventListener('pointermove', move); addEventListener('pointerup', end); addEventListener('pointercancel', end);
}

function iconPicker() {
  const keys = [...Object.keys(ICONS), ...(tpl.imgData ? ['custom'] : [])];
  $('icons').replaceChildren(...keys.map(k => {
    const b = el('button', { title:k, ariaLabel:k, className:tpl.icon === k ? 'on' : '', onclick:() => { tpl.icon = k; iconPicker(); render(); } });
    b.append(k === 'none' ? 'None' : k === 'custom' ? 'Mine' : iconCanvas(k));
    return b;
  }));
}

const FIELDS = ['shelf','unit','iconPos','orient','cols','len','align','border','barcode','iconSize'];
async function load(t) {
  tpl = copy(t); lastInput = null; $('when').value = '';
  tpl.barcode ||= 'off'; tpl.iconSize ||= 'small';
  FIELDS.forEach(f => $(f).value = tpl[f]);
  await loadImg(); lineEditor(); iconPicker(); render();
}

function library() {
  const card = (t, i, own) => {
    const open = el('button', { onclick:() => { load(t); showTab('edit'); } }, iconCanvas(t.icon, t.imgData), t.name);
    const quick = el('button', { className:'mini', textContent:'⚡', title:'Print now', ariaLabel:'Print ' + t.name + ' now', onclick:async () => { await load(t); print(); } });
    const kids = [open, quick];
    if (own) kids.push(el('button', { className:'mini del', textContent:'✕', ariaLabel:'Delete ' + t.name, onclick:() => {
      if (confirm('Delete "' + t.name + '"?')) { mine.splice(i, 1); store.set('mine', mine); library(); } } }));
    return el('div', { className:'card' }, ...kids);
  };
  $('mine').replaceChildren(...(mine.length ? mine.map((t, i) => card(t, i, true)) : [el('small', { textContent:'Edit a template, then tap “Save to My labels”.' })]));
  $('builtin').replaceChildren(...BUILTIN.map((t, i) => card(t, i, false)));
}

function showTab(name) {
  document.querySelectorAll('.pane').forEach(p => p.classList.toggle('show', p.id === name));
  // on a wide screen the library is always visible, so the right panel keeps showing Text
  if (name === 'library' && matchMedia('(min-width:1100px)').matches) return showTab('edit');
  document.querySelectorAll('#tabs button').forEach(b => b.classList.toggle('on', b.dataset.tab === name));
}

function status() {
  const on = !!Printer.link;
  $('connBtn').classList.toggle('on', on);
  $('connText').textContent = on ? Printer.link.name + ' ready' : 'Connect printer';
}
Printer.onchange = status;

async function connect() {
  try { await Printer.connect(cfg.method); toast('Printer connected'); }
  catch (e) { if (e.name !== 'NotFoundError') toast(e.message); }
  status(); return !!Printer.link;
}

let busy = false;
// The label as it will actually leave the app. Barcodes are issued and logged here.
function finalStrip(how) {
  render();
  if (tpl.barcode !== 'on') return { canvas:strip.canvas, codes:[] };
  if (strip.noFit) { toast('Barcode does not fit this size'); return null; }
  let codes;
  try { codes = Codes.issue(strip.count, tpl.lines[0]?.text || tpl.name, how); }
  catch { toast('Cannot save the barcode log, so nothing was printed'); return null; }
  const canvas = renderStrip(tpl, strip.count, $('when').value, img, i => codes[i]).canvas;
  render(); // preview moves on to the next unused code
  return { canvas, codes };
}

async function print(job) {
  if (busy) return;
  busy = true; $('printBtn').disabled = true;
  try {
    if (!Printer.link && !await connect()) return;
    const out = job ? { canvas:job, codes:[] } : finalStrip('sending'); // also refreshes the dates
    if (!out) return;
    try { await Printer.link.send(encode(out.canvas, cfg.dark, cfg.tear)); }
    catch (e) { if (out.codes.length) Codes.mark(out.codes, 'failed'); throw e; }
    if (out.codes.length) Codes.mark(out.codes, 'printed');
    toast('Sent to printer');
  } catch (e) {
    await Printer.disconnect(); status();
    toast('Print failed: check the printer is on, then tap Print again');
    console.error(e);
  } finally { busy = false; $('printBtn').disabled = false; }
}

function download(blob, name) {
  const a = el('a', { href:URL.createObjectURL(blob), download:name }); a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

// ---- barcode log ----
function showLog() {
  const q = $('logSearch').value.trim().toLowerCase();
  const all = store.get('log', []);
  const hits = all.filter(e => (e.c + ' ' + e.label).toLowerCase().includes(q)).reverse();
  $('logCount').textContent = `${hits.length} of ${all.length} codes` + (hits.length > 200 ? ' (showing newest 200)' : '');
  $('logList').replaceChildren(...hits.slice(0, 200).map(e => el('li', {}, el('b', { textContent:e.c }), ' ' + e.label,
    el('small', { textContent:new Date(e.t).toLocaleString() + ' · ' + e.how }))));
}
$('logBtn').onclick = () => { $('logSearch').value = ''; showLog(); $('logDialog').showModal(); };
$('logSearch').oninput = showLog;
$('logSearch').onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); $('logSearch').select(); } }; // ready for the next scan
$('csvBtn').onclick = () => {
  // quote every cell, and stop spreadsheet apps from running label text as a formula
  const cell = v => '"' + String(v).replace(/^[=+\-@]/, "'$&").replace(/"/g, '""') + '"';
  const rows = store.get('log', []).map(e => [e.c, e.label, new Date(e.t).toLocaleString(), e.how].map(cell).join(','));
  download(new Blob(['\ufeffBarcode,Label,Issued,Status\n' + rows.join('\n')], { type:'text/csv' }), 'crema-barcode-log.csv');
};

// ---- wiring ----
FIELDS.forEach(f => $(f).oninput = () => { tpl[f] = f === 'len' ? String(Math.min(150, Math.max(0, +$(f).value || 0))) : $(f).value; render(); });
$('when').oninput = render;
$('copies').oninput = render;
$('minus').onclick = () => { $('copies').value = Math.max(1, copies() - 1); render(); };
$('plus').onclick = () => { $('copies').value = Math.min(50, copies() + 1); render(); };
$('addLine').onclick = () => { tpl.lines.push(L('New line')); lineEditor(); render(); };
[['{today}','Date'],['{time}','Time'],['{day}','Day'],['{useby}','Use-by date'],['{useday}','Use-by day'],['{usetime}','Use-by time']].forEach(([tok, label]) =>
  $('tokens').append(el('button', { textContent:'+ ' + label, onclick:() => {
    if (!lastInput || !tpl.lines.includes(lastInput.l)) { tpl.lines.push(L(tok)); lineEditor(); }
    else { const { input, l } = lastInput; input.value = l.text = (input.value + ' ' + tok).trim(); }
    render();
  } })));
$('iconFile').onchange = async e => {
  const f = e.target.files[0]; if (!f) return;
  try {
    const bmp = await createImageBitmap(f), k = Math.min(1, 240 / Math.max(bmp.width, bmp.height));
    const c = el('canvas', { width:Math.round(bmp.width * k), height:Math.round(bmp.height * k) });
    c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
    tpl.imgData = c.toDataURL(); tpl.icon = 'custom'; await loadImg(); iconPicker(); render();
  } catch { toast('Could not read that image'); }
  e.target.value = '';
};
$('saveBtn').onclick = () => {
  const name = prompt('Name for this label', tpl.lines[0]?.text || tpl.name); if (!name) return;
  const item = { ...copy(tpl), name:name.trim() };
  const i = mine.findIndex(m => m.name === item.name);
  if (i >= 0) mine[i] = item; else mine.push(item);
  store.set('mine', mine); library(); toast('Saved to My labels');
};
$('pngBtn').onclick = () => finalStrip('saved image')?.canvas.toBlob(b => download(b, 'label.png'));
$('sysBtn').onclick = async () => {
  $('settings').close();
  $('printImg')?.remove(); $('pageSize')?.remove();
  const out = finalStrip('system print'); if (!out) return;
  const mm = Math.ceil(out.canvas.height / DPMM) + cfg.tear;
  document.head.append(el('style', { id:'pageSize', textContent:`@page{size:58mm ${Math.max(mm, 60)}mm;margin:0}` }));
  const i = el('img', { id:'printImg', src:out.canvas.toDataURL() });
  i.style.display = 'none'; document.body.append(i); await i.decode(); i.style.display = ''; window.print();
};
window.addEventListener('afterprint', () => $('printImg')?.remove());
$('exportBtn').onclick = () => download(new Blob([JSON.stringify({ app:'crema-labels', mine, log:store.get('log', []) })], { type:'text/plain' }), 'crema-labels-backup.txt');
$('importBtn').onclick = () => $('importFile').click();
$('importFile').onchange = async e => {
  try {
    const data = JSON.parse(await e.target.files[0].text());
    const good = data.mine.filter(t => t.name && Array.isArray(t.lines)).map(t => ({ ...T(t.name, 'none', []), ...t }));
    for (const t of good) { const i = mine.findIndex(m => m.name === t.name); if (i >= 0) mine[i] = t; else mine.push(t); }
    const log = store.get('log', []), have = new Set(log.map(e => e.c));
    store.set('log', [...log, ...(data.log || []).filter(e => e.c && !have.has(e.c))]);
    store.set('mine', mine); library(); toast(good.length + ' labels restored');
  } catch { toast('That is not a label backup file'); }
  e.target.value = '';
};
['method','dark','tear'].forEach(k => {
  $(k).value = cfg[k];
  $(k).oninput = async () => {
    cfg[k] = k === 'method' ? $(k).value : +$(k).value; store.set('cfg', cfg);
    if (k === 'method') { await Printer.disconnect(); status(); } else render();
  };
});
$('connBtn').onclick = connect;
$('printBtn').onclick = () => print();
// does not touch the label you are editing
$('testBtn').onclick = () => ($('settings').close(), print)(renderStrip(T('Test', 'cup', [L('TEST PRINT','XL',true), L('{today} {time}'), L('48 mm printable width','S')]), 1, '', null).canvas);
document.querySelectorAll('#tabs button').forEach(b => b.onclick = () => showTab(b.dataset.tab));
new ResizeObserver(sizePreview).observe($('paper'));

let installEvent;
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEvent = e; $('installBtn').hidden = false; });
$('installBtn').onclick = async () => { await installEvent.prompt(); $('installBtn').hidden = true; };
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});

$('setBtn').onclick = () => $('settings').showModal();
matchMedia('(min-width:1100px)').addEventListener('change', e => { if (e.matches && $('library').classList.contains('show')) showTab('edit'); });
buildControls(); library(); showTab('library'); load(tpl);
Printer.connect(cfg.method === 'rawbt' ? 'rawbt' : cfg.method, true).catch(() => {}).finally(status);
