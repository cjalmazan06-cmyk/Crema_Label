// Code 128 (set B) plus the register that guarantees codes are never issued twice.
const C128 = ('212222 222122 222221 121223 121322 131222 122213 122312 132212 221213 221312 231212 112232 122132 122231 113222 123122 123221 223211 221132 ' +
  '221231 213212 223112 312131 311222 321122 321221 312212 322112 322211 212123 212321 232121 111323 131123 131321 112313 132113 132311 211313 ' +
  '231113 231311 112133 112331 132131 113123 113321 133121 313121 211331 231131 213113 213311 213131 311123 311321 331121 312113 312311 332111 ' +
  '314111 221411 431111 111224 111422 121124 121421 141122 141221 112214 112412 122114 122411 142112 142211 241211 221114 413111 241112 134111 ' +
  '111242 121142 121241 114212 124112 124211 411212 421112 421211 212141 214121 412121 111143 111341 131141 114113 114311 411113 411311 113141 ' +
  '114131 311141 411131 211412 211214 211232 2331112').split(' ');
const BAR_W = 2; // dots per module, the narrowest that scans reliably on 58 mm thermal

function barWidths(text) {
  const values = [104, ...[...text].map(ch => ch.charCodeAt(0) - 32)];
  const check = values.reduce((sum, v, i) => sum + v * (i || 1), 0) % 103;
  return [...values, check, 106].map(v => C128[v]).join('');
}
const barModules = text => [...barWidths(text)].reduce((a, n) => a + +n, 0);

function drawBarcode(ctx, text, cx, y, height) {
  let x = Math.round(cx - barModules(text) * BAR_W / 2);
  ctx.fillStyle = '#000';
  [...barWidths(text)].forEach((n, i) => { if (i % 2 === 0) ctx.fillRect(x, y, n * BAR_W, height); x += n * BAR_W; });
  ctx.font = '600 18px monospace'; ctx.textAlign = 'center'; ctx.textBaseline = 'top';
  ctx.fillText(text, cx, y + height + 2);
}

// A code is a random 3-character device ID plus a counter that only goes up.
// Neither is included in backups, so a restored device cannot repeat another one's codes.
const Codes = {
  read(k, d) { return JSON.parse(localStorage.getItem('cl.' + k)) ?? d; },
  write(k, v) { localStorage.setItem('cl.' + k, JSON.stringify(v)); },
  device() {
    let id = this.read('device');
    if (!id) {
      const abc = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
      id = [...crypto.getRandomValues(new Uint8Array(3))].map(n => abc[n % 32]).join('');
      this.write('device', id);
    }
    return id;
  },
  peek(i) { return this.device() + String(this.read('seq', 0) + 1 + i).padStart(6, '0'); },
  // Burns the next n codes and logs them BEFORE anything is printed. Throws if it cannot be saved.
  issue(n, label, how) {
    const codes = Array.from({ length:n }, (_, i) => this.peek(i)), t = new Date().toISOString();
    this.write('log', [...this.read('log', []), ...codes.map(c => ({ c, t, label, how }))]);
    this.write('seq', this.read('seq', 0) + n);
    return codes;
  },
  mark(codes, how) { this.write('log', this.read('log', []).map(e => codes.includes(e.c) ? { ...e, how } : e)); }
};
