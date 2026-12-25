/* grade.js — dữ liệu, đáp án, chấm điểm. */
(function (global) {
  'use strict';
  const { uid, fmt } = global.LIB;
  const KEY = 'champhieu.v1';
  const DEF_SET = { thr: 0.22, auto: true };
  let DB = { v: 1, exams: [], settings: Object.assign({}, DEF_SET) };

  function load() {
    try {
      const j = JSON.parse(localStorage.getItem(KEY) || 'null');
      if (j && Array.isArray(j.exams)) DB = j;
    } catch (e) { /* bỏ qua */ }
    DB.settings = Object.assign({}, DEF_SET, DB.settings || {});
  }
  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(DB)); return true; }
    catch (e) { global.LIB.toast('Bộ nhớ đầy — hãy xuất kết quả rồi xoá bớt bài cũ'); return false; }
  }
  function replaceDB(obj) { DB = obj; DB.settings = Object.assign({}, DEF_SET, DB.settings || {}); save(); }

  const defCfg = () => ({ n1: 40, n2: 0, n3: 0, pts1: 0.25, pts3: 0.5, p2: [0, 0.1, 0.25, 0.5, 1], scale10: true });
  function newExam(f) { return { id: uid(), name: f.name, subject: f.subject || '', cls: f.cls || '', created: Date.now(), cfg: f.cfg || defCfg(), keys: {}, roster: [], results: [] }; }
  const getExam = (id) => DB.exams.find(e => e.id === id);
  const emptyKey = () => ({ p1: Array(40).fill(''), p2: Array.from({ length: 8 }, () => ['', '', '', '']), p3: Array(6).fill('') });
  function maxScore(cfg) { return cfg.n1 * cfg.pts1 + cfg.n2 * cfg.p2[4] + cfg.n3 * cfg.pts3; }
  function keyProgress(exam, key) {
    const c = exam.cfg; let a = 0, b = 0, d = 0;
    for (let q = 0; q < c.n1; q++) if (key.p1[q]) a++;
    for (let q = 0; q < c.n2; q++) if (key.p2[q].every(x => x)) b++;
    for (let q = 0; q < c.n3; q++) if (key.p3[q]) d++;
    return { a, b, c: d, total: a + b + d, need: c.n1 + c.n2 + c.n3 };
  }

  const codeNorm = (s) => String(s || '').replace(/\D/g, '').replace(/^0+/, '');
  const sbdNorm = (s) => String(s || '').replace(/\D/g, '').replace(/^0+/, '');
  function findKey(exam, made) {
    const codes = Object.keys(exam.keys); if (!codes.length) return null;
    const n = codeNorm(made);
    if (n) { const c = codes.find(k => codeNorm(k) === n); if (c) return { code: c, exact: true }; }
    if (codes.length === 1) return { code: codes[0], exact: false };
    return null;
  }
  function studentOf(exam, sbd) {
    const n = sbdNorm(sbd); if (!n) return null;
    return exam.roster.find(s => sbdNorm(s.sbd) === n) || null;
  }

  const normNum = (s) => String(s || '').trim().replace(/\./g, ',').replace(/\s+/g, '');
  function numEq(a, b) {
    if (a === b) return true;
    const f = s => /^-?\d+(,\d+)?$/.test(s) ? parseFloat(s.replace(',', '.')) : NaN;
    const x = f(a), y = f(b); return !isNaN(x) && !isNaN(y) && Math.abs(x - y) < 1e-9;
  }

  /** Đáp án cuối cùng của bài = máy đọc + chỉnh tay. */
  function answersOf(res) {
    const f = Float32Array.from(res.f, v => v / 100);
    const d = global.OMR.decode(f, DB.settings.thr);
    const e = res.edits || {};
    const a = { sbd: e.sbd != null ? e.sbd : d.sbd, made: e.made != null ? e.made : d.made, rawSbd: d.sbd, rawMade: d.made,
      p1: d.p1.slice(), p2: d.p2.map(r => r.slice()), p3: d.p3.slice(), unc: d.unc, raw: d, ed: { p1: {}, p2: {}, p3: {} } };
    if (e.p1) for (const q in e.p1) { a.p1[q] = e.p1[q]; a.ed.p1[q] = true; }
    if (e.p2) for (const k in e.p2) { const [q, i] = k.split('.'); a.p2[q][i] = e.p2[k]; a.ed.p2[k] = true; }
    if (e.p3) for (const q in e.p3) { a.p3[q] = e.p3[q]; a.ed.p3[q] = true; }
    return a;
  }

  function grade(exam, res) {
    const a = answersOf(res), cfg = exam.cfg;
    const fk = findKey(exam, a.made);
    const key = fk ? exam.keys[fk.code] : null;
    const g = { a, code: fk ? fk.code : null, exact: fk ? fk.exact : false, key, p1: [], p2: [], p3: [], ok1: 0, ok3: 0, s1: 0, s2: 0, s3: 0, total: 0, raw: 0, max: 0, flags: [], unc: 0, multi: 0, student: studentOf(exam, a.sbd) };
    g.max = maxScore(cfg);
    for (let q = 0; q < cfg.n1; q++) {
      const s = a.p1[q], k = key ? key.p1[q] : '';
      let st;
      if (!key || !k) st = 'nokey'; else if (!s) st = 'blank'; else if (s.length > 1) st = 'multi'; else st = k.includes(s) ? 'ok' : 'bad';
      const unc = !!a.unc.p1[q] && !a.ed.p1[q];
      if (st === 'ok') g.ok1++; if (st === 'multi') g.multi++; if (unc) g.unc++;
      g.p1.push({ q, s, k, st, unc, ed: !!a.ed.p1[q] });
    }
    g.s1 = g.ok1 * cfg.pts1;
    for (let q = 0; q < cfg.n2; q++) {
      const kq = key ? key.p2[q] : ['', '', '', ''];
      const complete = key && kq.every(x => x);
      const items = []; let n = 0;
      for (let i = 0; i < 4; i++) {
        const s = a.p2[q][i], k = kq[i];
        let st; if (!complete) st = 'nokey'; else if (!s) st = 'blank'; else if (s.length > 1) st = 'multi'; else st = s === k ? 'ok' : 'bad';
        const unc = !!a.unc.p2[q][i] && !a.ed.p2[q + '.' + i];
        if (st === 'ok') n++; if (st === 'multi') g.multi++; if (unc) g.unc++;
        items.push({ s, k, st, unc, ed: !!a.ed.p2[q + '.' + i] });
      }
      const pts = complete ? cfg.p2[n] : 0;
      g.s2 += pts; g.p2.push({ q, items, n, pts });
    }
    for (let q = 0; q < cfg.n3; q++) {
      const s = a.p3[q], k = key ? key.p3[q] : '';
      let st; if (!key || !k) st = 'nokey'; else if (!s) st = 'blank'; else st = (normNum(s) === normNum(k) || numEq(normNum(s), normNum(k))) ? 'ok' : 'bad';
      const unc = !!a.unc.p3[q] && !a.ed.p3[q];
      if (st === 'ok') g.ok3++; if (unc) g.unc++;
      g.p3.push({ q, s, k, st, unc, ed: !!a.ed.p3[q] });
    }
    g.s3 = g.ok3 * cfg.pts3;
    g.raw = g.s1 + g.s2 + g.s3;
    g.total = cfg.scale10 && g.max > 0 ? g.raw / g.max * 10 : g.raw;
    if (cfg.scale10) g.max = 10;

    const fl = g.flags;
    if (!/^\d{8}$/.test(a.sbd)) fl.push('Số báo danh chưa đọc đủ 8 chữ số');
    else if (exam.roster.length && !g.student) fl.push('Số báo danh không có trong danh sách lớp');
    if (!key) fl.push('Chưa có đáp án cho mã đề ' + (/^\d{4}$/.test(a.made) ? a.made : '(không đọc được)'));
    else if (!g.exact) fl.push('Mã đề không đọc được — tạm dùng đáp án mã ' + g.code);
    if (g.multi) fl.push(g.multi + ' ô tô nhiều lựa chọn');
    if (g.unc) fl.push(g.unc + ' ô tô mờ/nghi ngờ');
    if (res.q) {
      if (res.q.n < (cfg.n2 || cfg.n3 ? 7 : 6)) fl.push('Chỉ thấy ' + res.q.n + '/10 ô vuông định vị');
      const cut = res.q.cut;
      if (cut) {
        const miss = [];
        if (cut.id) miss.push('SBD / mã đề');
        if (cut.p1.slice(0, cfg.n1).some(x => x)) miss.push('Phần I');
        if (cut.p2.slice(0, cfg.n2).some(x => x)) miss.push('Phần II');
        if (cut.p3.slice(0, cfg.n3).some(x => x)) miss.push('Phần III');
        if (miss.length) fl.push('Ảnh không chụp hết ' + miss.join(', ') + ' — nên chụp lại');
      }
      if (res.q.al != null && res.q.al < (res.t === 'do' ? 0.07 : 0.1)) fl.push('Ảnh mờ hoặc lệch — nên chụp lại');
    }
    g.needs = fl.length > 0 && !res.ok;
    return g;
  }

  function sortedResults(exam, by) {
    const list = exam.results.map(r => ({ r, g: grade(exam, r) }));
    if (by === 'time') list.sort((x, y) => y.r.ts - x.r.ts);
    else list.sort((x, y) => String(x.g.a.sbd).localeCompare(String(y.g.a.sbd)));
    return list;
  }

  function statsOf(list) {
    const v = list.filter(x => x.g.key).map(x => x.g.total);
    if (!v.length) return { n: list.length, graded: 0 };
    const avg = v.reduce((s, x) => s + x, 0) / v.length;
    return { n: list.length, graded: v.length, avg, max: Math.max(...v), min: Math.min(...v) };
  }
  function distribution(list, max) {
    const edges = [0.5, 0.65, 0.8]; // theo tỉ lệ điểm tối đa
    const labels = ['< 5', '5 – 6,5', '6,5 – 8', '≥ 8'], c = [0, 0, 0, 0];
    list.filter(x => x.g.key).forEach(x => { const p = max ? x.g.total / x.g.max : 0; c[p < edges[0] ? 0 : p < edges[1] ? 1 : p < edges[2] ? 2 : 3]++; });
    return { labels, counts: c };
  }

  /* ----- nhập nhanh đáp án ----- */
  function parseP1(t) {
    const out = Array(40).fill('');
    if (/\d/.test(t)) {
      const re = /(\d{1,2})\s*[.:\-)\s]*\s*([A-Da-d]+)/g; let m;
      while ((m = re.exec(t))) { const q = +m[1]; if (q >= 1 && q <= 40) out[q - 1] = [...new Set(m[2].toUpperCase().split(''))].sort().join(''); }
    } else {
      [...t.toUpperCase().replace(/[^ABCD]/g, '')].forEach((c, i) => { if (i < 40) out[i] = c; });
    }
    return out;
  }
  function parseP2(t) {
    const map = { 'Đ': 'D', 'đ': 'D', 'D': 'D', 'd': 'D', 'S': 'S', 's': 'S' };
    const seq = [...t.normalize('NFC')].map(c => map[c]).filter(Boolean);
    const out = Array.from({ length: 8 }, () => ['', '', '', '']);
    seq.slice(0, 32).forEach((c, i) => { out[(i / 4) | 0][i % 4] = c; });
    return out;
  }
  function parseP3(t) {
    let parts = t.split(/[;\n]+/).map(s => s.trim()).filter(Boolean);
    if (parts.length === 1 && /\s/.test(parts[0])) parts = parts[0].split(/\s+/);
    const out = Array(6).fill('');
    parts.slice(0, 6).forEach((p, i) => { out[i] = cleanP3(p); });
    return out;
  }
  const cleanP3 = (s) => String(s || '').replace(/\./g, ',').replace(/[^0-9,\-]/g, '').slice(0, 4);

  /* ----- bảng xuất Excel ----- */
  function exportSheets(exam, by) {
    const list = sortedResults(exam, by || 'sbd');
    const cfg = exam.cfg;
    const head = ['STT', 'Số báo danh', 'Họ và tên', 'Lớp', 'Mã đề', 'Phần I (số câu đúng)', 'Điểm phần I', 'Phần II (điểm)', 'Phần III (số câu đúng)', 'Điểm phần III', 'Tổng điểm', 'Ghi chú'];
    const rows = [head];
    list.forEach((x, i) => {
      const g = x.g, st = g.student;
      rows.push([i + 1, g.a.sbd, st ? st.name : (x.r.name || ''), st ? st.cls : '', g.a.made, g.key ? g.ok1 : '', g.key ? Math.round(g.s1 * 100) / 100 : '', g.key ? Math.round(g.s2 * 100) / 100 : '', g.key ? g.ok3 : '', g.key ? Math.round(g.s3 * 100) / 100 : '', g.key ? Math.round(g.total * 100) / 100 : '', g.flags.join('; ')]);
    });
    const cols = ['I.' + 0];
    const dh = ['Số báo danh', 'Họ và tên', 'Mã đề'];
    for (let q = 0; q < cfg.n1; q++) dh.push('I.' + (q + 1));
    for (let q = 0; q < cfg.n2; q++) for (let i = 0; i < 4; i++) dh.push('II.' + (q + 1) + 'abcd'[i]);
    for (let q = 0; q < cfg.n3; q++) dh.push('III.' + (q + 1));
    const det = [dh];
    const sum = new Array(dh.length - 3).fill(0), cnt = new Array(dh.length - 3).fill(0);
    list.forEach(x => {
      const g = x.g, st = g.student, row = [g.a.sbd, st ? st.name : (x.r.name || ''), g.a.made];
      const cells = [];
      g.p1.forEach(p => cells.push(p.st === 'nokey' ? '' : (p.st === 'ok' ? 1 : 0)));
      g.p2.forEach(p => p.items.forEach(it => cells.push(it.st === 'nokey' ? '' : (it.st === 'ok' ? 1 : 0))));
      g.p3.forEach(p => cells.push(p.st === 'nokey' ? '' : (p.st === 'ok' ? 1 : 0)));
      cells.forEach((c, k) => { if (c !== '') { sum[k] += c; cnt[k]++; } });
      det.push(row.concat(cells));
    });
    det.push(['', 'Tỉ lệ đúng (%)', ''].concat(sum.map((s, k) => cnt[k] ? Math.round(s / cnt[k] * 1000) / 10 : '')));
    const widths = [6, 14, 26, 12, 8, 14, 12, 12, 14, 12, 12, 50];
    const drop = [].concat(cfg.n1 ? [] : [5, 6], cfg.n2 ? [] : [7], cfg.n3 ? [] : [8, 9]);
    const keep = (row) => row.filter((_, i) => !drop.includes(i));
    return [
      { name: 'Bảng điểm', rows: rows.map(keep), widths: keep(widths) },
      { name: 'Chi tiết từng câu', rows: det, widths: [14, 26, 8].concat(new Array(dh.length - 3).fill(6)) }
    ];
  }

  global.GR = { get DB() { return DB; }, load, save, replaceDB, defCfg, newExam, getExam, emptyKey, maxScore, keyProgress, codeNorm, sbdNorm, findKey, studentOf, answersOf, grade, sortedResults, statsOf, distribution, parseP1, parseP2, parseP3, cleanP3, exportSheets, fmt };
})(window);
