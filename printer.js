// ESC/POS raster encoding plus the four ways of reaching the printer.
const SPP = '00001101-0000-1000-8000-00805f9b34fb';
const BLE_SERVICES = ['000018f0-0000-1000-8000-00805f9b34fb','0000ff00-0000-1000-8000-00805f9b34fb',
  '0000ffe0-0000-1000-8000-00805f9b34fb','0000fee7-0000-1000-8000-00805f9b34fb',
  '49535343-fe7d-4ae5-8fa9-9fafd205e455','e7810a71-73ae-499d-8c15-faa9aef0c3f2'];
const sleep = ms => new Promise(r => setTimeout(r, ms));

function encode(canvas, threshold, feedMm) {
  const { width:w, height:h } = canvas, bw = Math.ceil(w / 8);
  const px = canvas.getContext('2d').getImageData(0, 0, w, h).data;
  const out = [0x1b, 0x40];
  for (let top = 0; top < h; top += 128) {
    const n = Math.min(128, h - top);
    out.push(0x1d, 0x76, 0x30, 0, bw & 255, bw >> 8, n & 255, n >> 8);
    for (let y = top; y < top + n; y++)
      for (let b = 0; b < bw; b++) {
        let byte = 0;
        for (let bit = 0; bit < 8; bit++) {
          const i = (y * w + b * 8 + bit) * 4;
          if (b * 8 + bit < w && px[i] * .299 + px[i+1] * .587 + px[i+2] * .114 < threshold) byte |= 128 >> bit;
        }
        out.push(byte);
      }
  }
  for (let dots = feedMm * 8; dots > 0; dots -= 255) out.push(0x1b, 0x4a, Math.min(255, dots));
  return new Uint8Array(out);
}

const Printer = {
  link:null, // { send(bytes), close() }

  async connect(method, silent) {
    await this.disconnect();
    if (method === 'rawbt') return this.link = { name:'RawBT', send:async data => {
      let s = ''; for (const b of data) s += String.fromCharCode(b);
      location.href = 'rawbt:base64,' + btoa(s);
    }, close(){} };
    const api = { serial:navigator.serial, ble:navigator.bluetooth, usb:navigator.usb }[method];
    if (!api) { if (silent) return null; throw new Error('This browser does not support that connection. Use Chrome, or pick another method.'); }
    return this.link = await this[method](silent);
  },

  async serial(silent) {
    const port = silent ? (await navigator.serial.getPorts())[0]
      : await navigator.serial.requestPort({ allowedBluetoothServiceClassIds:[SPP] });
    if (!port) return null;
    // remember only the port just chosen, so a wrong first pick is not reused next time
    if (!silent) for (const p of await navigator.serial.getPorts()) if (p !== port) await p.forget?.();
    await port.open({ baudRate:9600 });
    return { name:'Printer', async send(data) {
      const w = port.writable.getWriter();
      try { for (let i = 0; i < data.length; i += 512) { await w.write(data.slice(i, i + 512)); await sleep(15); } }
      finally { w.releaseLock(); }
    }, close:() => port.close() };
  },

  async ble(silent) {
    const dev = silent ? (await navigator.bluetooth.getDevices?.() || [])[0]
      : await navigator.bluetooth.requestDevice({ acceptAllDevices:true, optionalServices:BLE_SERVICES });
    if (!dev) return null;
    const server = await dev.gatt.connect();
    let ch;
    for (const s of await server.getPrimaryServices()) {
      ch = (await s.getCharacteristics()).find(c => c.properties.write || c.properties.writeWithoutResponse);
      if (ch) break;
    }
    if (!ch) throw new Error('No printable channel found. Try the Bluetooth / COM port method.');
    dev.addEventListener('gattserverdisconnected', () => { Printer.link = null; Printer.onchange?.(); }, { once:true });
    return { name:dev.name || 'Printer', async send(data) {
      let size = 100;
      for (let i = 0; i < data.length;) {
        const part = data.slice(i, i + size);
        try {
          if (ch.properties.write) await ch.writeValueWithResponse(part);
          else { await ch.writeValueWithoutResponse(part); await sleep(25); }
          i += part.length;
        } catch (e) { if (size === 20) throw e; size = 20; }
      }
    }, close:() => dev.gatt.disconnect() };
  },

  async usb(silent) {
    const dev = silent ? (await navigator.usb.getDevices())[0]
      : await navigator.usb.requestDevice({ filters:[{ classCode:7 }] });
    if (!dev) return null;
    await dev.open();
    if (!dev.configuration) await dev.selectConfiguration(1);
    for (const itf of dev.configuration.interfaces) {
      const ep = itf.alternate.endpoints.find(e => e.direction === 'out' && e.type === 'bulk');
      if (!ep) continue;
      await dev.claimInterface(itf.interfaceNumber);
      return { name:dev.productName || 'USB printer', async send(data) {
        for (let i = 0; i < data.length; i += 4096) await dev.transferOut(ep.endpointNumber, data.slice(i, i + 4096));
      }, close:() => dev.close() };
    }
    throw new Error('No USB print channel found.');
  },

  async disconnect() { try { await this.link?.close(); } catch {} this.link = null; }
};
