/* lib.js — tiện ích: lưu trữ, xlsx (đọc/ghi), nhập danh sách lớp, ảnh. */
(function (global) {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  const fmt = (n) => (n == null || isNaN(n)) ? '–' : String(Math.round(n * 100) / 100).replace('.', ',');
  const parseNum = (s) => { const v = parseFloat(String(s).replace(',', '.')); return isNaN(v) ? NaN : v; };
  function toast(msg, ms) {
    const t = $('#toast'); if (!t) return;
    t.textContent = msg; t.className = 'show';
    clearTimeout(toast._t); toast._t = setTimeout(() => { t.className = ''; }, ms || 2800);
  }
  let AC;
  function beep(f, d) {
    try {
      AC = AC || new (window.AudioContext || window.webkitAudioContext)();
      const o = AC.createOscillator(), g = AC.createGain();
      o.frequency.value = f || 880; g.gain.value = 0.07; o.connect(g); g.connect(AC.destination);
      o.start(); o.stop(AC.currentTime + (d || 0.09));
    } catch (e) { /* bỏ qua */ }
  }

  /* ---------- IndexedDB: ảnh phiếu đã nắn ---------- */
  const IDB = (() => {
    let p;
    const open = () => p || (p = new Promise((res, rej) => {
      if (!window.indexedDB) return rej(new Error('no idb'));
      const r = indexedDB.open('champhieu', 1);
      r.onupgradeneeded = () => r.result.createObjectStore('scans');
      r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
    }));
    const tx = async (mode, fn) => {
      const db = await open();
      return new Promise((res, rej) => {
        const t = db.transaction('scans', mode); const rq = fn(t.objectStore('scans'));
        t.oncomplete = () => res(rq && rq.result); t.onerror = () => rej(t.error); t.onabort = () => rej(t.error);
      });
    };
    const safe = (f) => (...a) => f(...a).catch(() => null);
    return { put: safe((k, v) => tx('readwrite', s => s.put(v, k))), get: safe(k => tx('readonly', s => s.get(k))), del: safe(k => tx('readwrite', s => s.delete(k))), clear: safe(() => tx('readwrite', s => s.clear())) };
  })();

  /* ---------- ZIP (ghi không nén / đọc có nén) ---------- */
  const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
  function crc32(u8) { let c = 0xFFFFFFFF; for (let i = 0; i < u8.length; i++) c = CRC[(c ^ u8[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }
  function zipStore(files) { // files: [{name, data:Uint8Array}]
    const enc = new TextEncoder(); const parts = [], cen = []; let off = 0;
    const d = new Date(); const time = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1);
    const date = ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
    for (const f of files) {
      const nm = enc.encode(f.name), crc = crc32(f.data), sz = f.data.length;
      const lh = new DataView(new ArrayBuffer(30));
      lh.setUint32(0, 0x04034b50, true); lh.setUint16(4, 20, true); lh.setUint16(6, 0x0800, true); lh.setUint16(8, 0, true);
      lh.setUint16(10, time, true); lh.setUint16(12, date, true); lh.setUint32(14, crc, true); lh.setUint32(18, sz, true); lh.setUint32(22, sz, true);
      lh.setUint16(26, nm.length, true); lh.setUint16(28, 0, true);
      parts.push(new Uint8Array(lh.buffer), nm, f.data);
      const ch = new DataView(new ArrayBuffer(46));
      ch.setUint32(0, 0x02014b50, true); ch.setUint16(4, 20, true); ch.setUint16(6, 20, true); ch.setUint16(8, 0x0800, true); ch.setUint16(10, 0, true);
      ch.setUint16(12, time, true); ch.setUint16(14, date, true); ch.setUint32(16, crc, true); ch.setUint32(20, sz, true); ch.setUint32(24, sz, true);
      ch.setUint16(28, nm.length, true); ch.setUint32(42, off, true);
      cen.push(new Uint8Array(ch.buffer), nm);
      off += 30 + nm.length + sz;
    }
    let cs = 0; cen.forEach(c => { cs += c.length; });
    const e = new DataView(new ArrayBuffer(22));
    e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true); e.setUint32(12, cs, true); e.setUint32(16, off, true);
    return new Blob([...parts, ...cen, new Uint8Array(e.buffer)], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  }
  async function unzip(buf) {
    const u8 = new Uint8Array(buf), dv = new DataView(buf);
    let e = u8.length - 22;
    while (e >= 0 && dv.getUint32(e, true) !== 0x06054b50) e--;
    if (e < 0) throw new Error('Không phải tệp xlsx');
    const n = dv.getUint16(e + 10, true); let p = dv.getUint32(e + 16, true);
    const dec = new TextDecoder(), out = {};
    for (let i = 0; i < n; i++) {
      if (dv.getUint32(p, true) !== 0x02014b50) break;
      const method = dv.getUint16(p + 10, true), csz = dv.getUint32(p + 20, true);
      const nl = dv.getUint16(p + 28, true), xl = dv.getUint16(p + 30, true), cl = dv.getUint16(p + 32, true), lo = dv.getUint32(p + 42, true);
      const name = dec.decode(u8.subarray(p + 46, p + 46 + nl));
      const lnl = dv.getUint16(lo + 26, true), lxl = dv.getUint16(lo + 28, true);
      const data = u8.subarray(lo + 30 + lnl + lxl, lo + 30 + lnl + lxl + csz);
      if (/^xl\/(sharedStrings|worksheets\/sheet\d+|workbook)\.xml$/.test(name) || name === 'xl/_rels/workbook.xml.rels') {
        if (method === 0) out[name] = dec.decode(data);
        else if (method === 8) {
          if (typeof DecompressionStream === 'undefined') throw new Error('Trình duyệt chưa hỗ trợ đọc xlsx — hãy lưu sang CSV rồi nhập');
          const ab = await new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer();
          out[name] = dec.decode(ab);
        }
      }
      p += 46 + nl + xl + cl;
    }
    return out;
  }

  /* ---------- Ghi xlsx ---------- */
  const colName = (i) => { let s = ''; i++; while (i > 0) { const m = (i - 1) % 26; s = String.fromCharCode(65 + m) + s; i = Math.floor((i - 1) / 26); } return s; };
  const xesc = (s) => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '');
  /** sheets: [{name, rows:[[...]], widths:[...]}] — dòng đầu in đậm. */
  function makeXlsx(sheets) {
    const enc = new TextEncoder(); const F = [];
    const add = (name, text) => F.push({ name, data: enc.encode(text) });
    const H = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
    add('[Content_Types].xml', H + '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' + sheets.map((s, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('') + '</Types>');
    add('_rels/.rels', H + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>');
    add('xl/workbook.xml', H + '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>' + sheets.map((s, i) => `<sheet name="${xesc(s.name).slice(0, 31)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('') + '</sheets></workbook>');
    add('xl/_rels/workbook.xml.rels', H + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' + sheets.map((s, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('') + `<Relationship Id="rId${sheets.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`);
    add('xl/styles.xml', H + '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>');
    sheets.forEach((s, i) => {
      let x = H + '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>';
      if (s.widths) x += '<cols>' + s.widths.map((w, k) => `<col min="${k + 1}" max="${k + 1}" width="${w}" customWidth="1"/>`).join('') + '</cols>';
      x += '<sheetData>';
      s.rows.forEach((row, r) => {
        x += `<row r="${r + 1}">`;
        row.forEach((v, c) => {
          if (v === '' || v == null) return;
          const ref = colName(c) + (r + 1), st = r === 0 ? ' s="1"' : '';
          if (typeof v === 'number' && isFinite(v)) x += `<c r="${ref}"${st}><v>${v}</v></c>`;
          else x += `<c r="${ref}"${st} t="inlineStr"><is><t xml:space="preserve">${xesc(v)}</t></is></c>`;
        });
        x += '</row>';
      });
      x += '</sheetData></worksheet>';
      add(`xl/worksheets/sheet${i + 1}.xml`, x);
    });
    return zipStore(F);
  }

  /** Lưu/chia sẻ tệp (iOS: bảng chia sẻ -> Lưu vào Tệp / mở bằng Excel). */
  async function saveFile(name, blob) {
    try {
      const file = new File([blob], name, { type: blob.type });
      if (navigator.canShare && navigator.canShare({ files: [file] })) { await navigator.share({ files: [file], title: name }); return true; }
    } catch (e) { if (e && e.name === 'AbortError') return false; }
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name;
    document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 4000);
    return true;
  }

  /* ---------- Đọc xlsx / csv -> mảng dòng ---------- */
  async function readXlsxRows(file) {
    const z = await unzip(await file.arrayBuffer());
    const dp = new DOMParser();
    const shared = [];
    if (z['xl/sharedStrings.xml']) {
      const d = dp.parseFromString(z['xl/sharedStrings.xml'], 'text/xml');
      Array.from(d.getElementsByTagName('si')).forEach(si => shared.push(Array.from(si.getElementsByTagName('t')).map(t => t.textContent).join('')));
    }
    const names = Object.keys(z).filter(k => /worksheets\/sheet\d+\.xml$/.test(k)).sort((a, b) => parseInt(a.match(/(\d+)\.xml/)[1]) - parseInt(b.match(/(\d+)\.xml/)[1]));
    if (!names.length) throw new Error('Không thấy trang tính');
    const d = dp.parseFromString(z[names[0]], 'text/xml');
    const rows = [];
    Array.from(d.getElementsByTagName('row')).forEach(rw => {
      const arr = [];
      Array.from(rw.getElementsByTagName('c')).forEach(c => {
        const ref = c.getAttribute('r') || ''; const m = ref.match(/^([A-Z]+)/); if (!m) return;
        let ci = 0; for (const ch of m[1]) ci = ci * 26 + ch.charCodeAt(0) - 64; ci--;
        const t = c.getAttribute('t'); const v = c.getElementsByTagName('v')[0];
        let val = '';
        if (t === 's' && v) val = shared[+v.textContent] || '';
        else if (t === 'inlineStr') val = Array.from(c.getElementsByTagName('t')).map(x => x.textContent).join('');
        else if (v) val = v.textContent;
        arr[ci] = val;
      });
      for (let i = 0; i < arr.length; i++) if (arr[i] === undefined) arr[i] = '';
      rows.push(arr);
    });
    return rows;
  }
  function parseDelimited(text) {
    text = text.replace(/^\uFEFF/, '');
    const first = text.split(/\r?\n/).find(l => l.trim()) || '';
    const delim = first.includes('\t') ? '\t' : (first.split(';').length > first.split(',').length ? ';' : ',');
    const rows = []; let row = [], cur = '', q = false;
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (q) { if (ch === '"') { if (text[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += ch; }
      else if (ch === '"') q = true;
      else if (ch === delim) { row.push(cur); cur = ''; }
      else if (ch === '\n') { row.push(cur); rows.push(row); row = []; cur = ''; }
      else if (ch !== '\r') cur += ch;
    }
    if (cur !== '' || row.length) { row.push(cur); rows.push(row); }
    return rows.filter(r => r.some(c => String(c).trim()));
  }
  /** Từ mảng dòng -> [{sbd, name, cls}] */
  function rosterFromRows(rows) {
    const low = (s) => String(s || '').toLowerCase();
    let iS = -1, iN = -1, iC = -1, start = 0;
    for (let r = 0; r < Math.min(6, rows.length); r++) {
      const row = rows[r].map(low);
      const s = row.findIndex(c => /s[ốo]\s*b[áa]o\s*danh|^sbd$/.test(c));
      const n = row.findIndex(c => /h[ọo]\s*(v[àa]\s*)?t[êe]n/.test(c));
      if (s >= 0 && n >= 0) { iS = s; iN = n; iC = row.findIndex(c => /^l[ớo]p/.test(c)); start = r + 1; break; }
    }
    if (iS < 0) {
      // không có tiêu đề: đoán cột số báo danh = cột nhiều chữ số nhất
      const w = Math.max(...rows.slice(0, 20).map(r => r.length), 0);
      let bestC = 0, bestScore = -1;
      for (let c = 0; c < w; c++) { let sc = 0; rows.slice(0, 20).forEach(r => { if (/^\d{3,}$/.test(String(r[c] || '').trim())) sc++; }); if (sc > bestScore) { bestScore = sc; bestC = c; } }
      iS = bestC; iN = rows[0] && rows[0].findIndex((c, k) => k !== iS && /[A-Za-zÀ-ỹ]{2,}/.test(c)); if (iN < 0 || iN == null) iN = iS === 0 ? 1 : 0;
      iC = -1; start = 0;
    }
    const out = [];
    for (let r = start; r < rows.length; r++) {
      const row = rows[r];
      const sbd = String(row[iS] || '').replace(/\D/g, '');
      const name = String(row[iN] || '').trim();
      if (!sbd || !name) continue;
      out.push({ sbd: sbd.padStart(8, '0').slice(-8), name, cls: iC >= 0 ? String(row[iC] || '').trim() : '' });
    }
    return out;
  }

  /* ---------- Ảnh ---------- */
  async function fileToImageData(file, maxSide) {
    let bmp = null;
    try { bmp = await createImageBitmap(file, { imageOrientation: 'from-image' }); } catch (e) { bmp = null; }
    let src, w, h;
    if (bmp) { src = bmp; w = bmp.width; h = bmp.height; }
    else {
      const url = URL.createObjectURL(file);
      src = await new Promise((res, rej) => { const im = new Image(); im.onload = () => res(im); im.onerror = () => rej(new Error('Không đọc được ảnh')); im.src = url; });
      w = src.naturalWidth; h = src.naturalHeight; setTimeout(() => URL.revokeObjectURL(url), 5000);
    }
    const k = Math.min(1, (maxSide || 2000) / Math.max(w, h));
    const cv = document.createElement('canvas'); cv.width = Math.round(w * k); cv.height = Math.round(h * k);
    const ctx = cv.getContext('2d', { willReadFrequently: true }); ctx.drawImage(src, 0, 0, cv.width, cv.height);
    if (bmp && bmp.close) bmp.close();
    return ctx.getImageData(0, 0, cv.width, cv.height);
  }

  global.LIB = { $, $$, esc, uid, fmt, parseNum, toast, beep, IDB, makeXlsx, saveFile, readXlsxRows, parseDelimited, rosterFromRows, fileToImageData };
})(window);
