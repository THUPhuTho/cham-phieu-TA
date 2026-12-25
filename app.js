/* app.js — giao diện & luồng chính. */
(function () {
  'use strict';
  const { $, $$, esc, uid, fmt, parseNum, toast, beep, IDB, makeXlsx, saveFile, readXlsxRows, parseDelimited, rosterFromRows, fileToImageData } = window.LIB;
  const G = window.GR, IDX = OMR.IDX;
  G.load();
  const app = $('#app');
  let R = { name: 'home' };
  let keyTab = 'p1', keyMulti = false, resFilter = 'all', resSort = 'sbd', fileMode = 'res', viewerImg = null;

  const SVG = {
    key: '<svg viewBox="0 0 24 24"><path d="M6 3h9l4 4v14H6z"/><path d="M14 3v5h5M9 12h7M9 16h7"/></svg>',
    cam: '<svg viewBox="0 0 24 24"><path d="M3.5 8h3.2l1.8-2.5h7L17.3 8h3.2v11h-17z"/><circle cx="12" cy="13.2" r="3.4"/></svg>',
    res: '<svg viewBox="0 0 24 24"><path d="M4 20V11M10 20V4M16 20v-6M3 20.5h18"/></svg>',
    cls: '<svg viewBox="0 0 24 24"><circle cx="9" cy="8" r="3.4"/><path d="M2.8 20c0-3.8 2.8-6 6.2-6s6.2 2.2 6.2 6"/><path d="M16 5a3.4 3.4 0 0 1 0 6.6M18 14.3c2.2.6 3.4 2.4 3.4 5.4"/></svg>'
  };

  /* ================= Điều hướng ================= */
  function parseRoute() {
    const p = location.hash.replace(/^#\/?/, '').split('/').map(decodeURIComponent);
    switch (p[0]) {
      case 'e': return { name: 'exam', id: p[1], tab: p[2] || 'key' };
      case 'key': return { name: 'key', id: p[1], code: p[2] };
      case 'scan': return { name: 'scan', id: p[1] };
      case 'r': return { name: 'result', id: p[1], rid: p[2] };
      case 'settings': return { name: 'settings' };
      default: return { name: 'home' };
    }
  }
  const go = (h) => { location.hash = h; };
  function render(keep) {
    const prev = R; R = parseRoute();
    if (prev.name === 'scan' && R.name !== 'scan') stopCam();
    closeSheet(); closeViewer();
    const sy = keep ? window.scrollY : 0;
    const ex = R.id ? G.getExam(R.id) : null;
    if (R.id && !ex) { go('#/'); return; }
    let html = '', after = null, tabs = true;
    try {
      switch (R.name) {
        case 'home': html = vHome(); tabs = false; break;
        case 'settings': html = vSettings(); tabs = false; break;
        case 'exam': html = vExam(ex); break;
        case 'key': html = vKey(ex); tabs = false; break;
        case 'scan': html = vScan(ex); tabs = false; after = () => startScan(ex); break;
        case 'result': { const r = ex.results.find(x => x.id === R.rid); if (!r) { go('#/e/' + ex.id + '/res'); return; } html = vResult(ex, r); tabs = false; after = () => loadThumb(r); break; }
      }
    } catch (e) { console.error(e); html = '<main><div class="card">Lỗi hiển thị: ' + esc(e.message) + '</div></main>'; }
    app.className = tabs ? '' : 'noTabs';
    app.innerHTML = html;
    window.scrollTo(0, sy);
    if (after) after();
  }
  window.addEventListener('hashchange', () => render(false));

  /* ================= Hộp thoại ================= */
  function openSheet(html) {
    closeSheet();
    const d = document.createElement('div'); d.className = 'sheet-wrap';
    d.innerHTML = '<div class="sheet-bg" data-act="closeSheet"></div><div class="sheet"><div class="grab"></div>' + html + '</div>';
    document.body.appendChild(d); requestAnimationFrame(() => d.classList.add('in'));
    return d;
  }
  function closeSheet() { const d = $('.sheet-wrap'); if (d) d.remove(); }
  function confirmBox(o) {
    return new Promise(res => {
      openSheet(`<h2>${esc(o.title)}</h2><p class="sub" style="margin-bottom:14px;font-size:15px">${o.msg || ''}</p>
        <button class="btn block ${o.danger ? 'danger' : 'primary'}" data-act="cfmYes">${esc(o.ok || 'Đồng ý')}</button>
        <button class="btn block" data-act="cfmNo">Huỷ</button>`);
      A._cfm = (v) => { closeSheet(); res(v); };
    });
  }
  function promptBox(o) {
    return new Promise(res => {
      openSheet(`<h2>${esc(o.title)}</h2><label class="f"><span>${esc(o.label || '')}</span><input id="pbIn" ${o.num ? 'inputmode="numeric"' : ''} maxlength="${o.max || 40}" placeholder="${esc(o.ph || '')}" value="${esc(o.value || '')}"></label>
        <button class="btn block primary" data-act="pbOk">${esc(o.ok || 'Lưu')}</button><button class="btn block" data-act="pbNo">Huỷ</button>`);
      const inp = $('#pbIn'); setTimeout(() => inp && inp.focus(), 250);
      A._pb = (v) => { const val = inp ? inp.value.trim() : ''; closeSheet(); res(v ? val : null); };
    });
  }

  /* ================= Màn hình: Trang chủ ================= */
  const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent);
  const standalone = window.navigator.standalone || matchMedia('(display-mode: standalone)').matches;
  function vHome() {
    const ex = G.DB.exams;
    const cards = ex.map(e => `<a class="item" href="#/e/${e.id}/${Object.keys(e.keys).length ? 'scan' : 'key'}">
      <div class="grow"><div class="ttl">${esc(e.name)}</div><div class="sub">${esc([e.subject, e.cls].filter(Boolean).join(' · ') || 'Bài kiểm tra')} · ${Object.keys(e.keys).length} mã đề · ${e.results.length} bài đã chấm</div></div><span class="chev">›</span></a>`).join('');
    const install = (isIOS && !standalone && !G.DB.settings.hideInstall) ? `<div class="card"><div class="row"><div class="grow"><div class="ttl">Cài như một ứng dụng</div><div class="sub">Trong Safari bấm nút Chia sẻ (ô vuông có mũi tên) → “Thêm vào Màn hình chính”.</div></div><button class="ic" data-act="hideInstall">✕</button></div></div>` : '';
    return `<header class="bar big"><div class="grow"><h1>Chấm phiếu TA</h1><div class="sub">Mẫu phiếu Sở GDĐT Phú Thọ</div></div><button class="ic" data-act="help" aria-label="Hướng dẫn">?</button><button class="ic" data-go="#/settings" aria-label="Cài đặt">⚙︎</button></header>
    <main>${install}
    ${ex.length ? `<div class="card tight">${cards}</div>` : `<div class="card empty"><b>Chưa có bài kiểm tra nào</b>Chấm phiếu chỉ với 3 bước:
      <ol class="steps"><li>Tạo bài kiểm tra</li><li>Nhập đáp án từng mã đề</li><li>Quét phiếu bằng camera</li></ol></div>`}
    <button class="btn primary block" data-act="newExam">＋ Tạo bài kiểm tra</button></main>`;
  }

  /* ================= Form bài kiểm tra ================= */
  function examForm(ex) {
    const c = ex ? ex.cfg : G.defCfg();
    const d = openSheet(`<h2>${ex ? 'Cấu hình bài' : 'Bài kiểm tra mới'}</h2>
      <label class="f"><span>Tên bài kiểm tra</span><input id="fName" maxlength="60" placeholder="VD: Kiểm tra giữa kỳ I" value="${esc(ex ? ex.name : '')}"></label>
      <div class="grid2"><label class="f"><span>Môn</span><input id="fSub" maxlength="30" value="${esc(ex ? ex.subject : '')}"></label>
      <label class="f"><span>Lớp</span><input id="fCls" maxlength="30" value="${esc(ex ? ex.cls : '')}"></label></div>
      <div class="hint" style="padding-top:0"><b>Số câu và thang điểm</b> (tối đa 40 câu Phần I, 8 câu Phần II, 6 câu Phần III). Đề chỉ có Phần I thì để Phần II, III là 0.</div>
      <div class="grid2"><label class="f"><span>Phần I: số câu (0–40)</span><input id="fN1" inputmode="numeric" value="${c.n1}"></label>
      <label class="f"><span>Điểm mỗi câu</span><input id="fP1" inputmode="decimal" value="${fmt(c.pts1)}"></label></div>
      <div class="grid2"><label class="f"><span>Phần II: số câu (0–8)</span><input id="fN2" inputmode="numeric" value="${c.n2}"></label><div></div></div>
      <div class="f"><span class="sub" style="font-weight:600">Phần II: điểm mỗi câu theo số ý đúng</span>
      <div class="grid5">${[0, 1, 2, 3, 4].map(i => `<label class="f" style="margin:0"><span style="text-align:center">${i} ý</span><input id="fS${i}" inputmode="decimal" style="padding:8px 4px;text-align:center" value="${fmt(c.p2[i])}"></label>`).join('')}</div></div>
      <div class="grid2"><label class="f"><span>Phần III: số câu (0–6)</span><input id="fN3" inputmode="numeric" value="${c.n3}"></label>
      <label class="f"><span>Điểm mỗi câu</span><input id="fP3" inputmode="decimal" value="${fmt(c.pts3)}"></label></div>
      <div class="toggle"><div>Quy về thang điểm 10<div class="sub">Tổng điểm = điểm đạt / điểm tối đa × 10</div></div><span class="sw"><input type="checkbox" id="fScale" ${c.scale10 ? 'checked' : ''}><i></i></span></div>
      <div class="sub" id="fMax" style="margin:8px 0 12px"></div>
      <button class="btn primary block" data-act="saveExam" data-id="${ex ? ex.id : ''}">${ex ? 'Lưu' : 'Tạo bài'}</button>
      ${ex ? '<button class="btn danger block" data-act="delExam" data-id="' + ex.id + '">Xoá bài kiểm tra này</button>' : ''}`);
    const upd = () => { const cc = readCfg(); $('#fMax').textContent = 'Tổng điểm tối đa: ' + fmt(G.maxScore(cc)) + (cc.scale10 ? ' (sẽ quy về 10)' : ''); };
    $$('input', d).forEach(i => i.addEventListener('input', upd)); upd();
    setTimeout(() => { if (!ex) $('#fName').focus(); }, 280);
  }
  function readCfg() {
    const n = (id, lo, hi, def) => { const v = parseInt($(id).value, 10); return isNaN(v) ? def : Math.max(lo, Math.min(hi, v)); };
    const f = (id, def) => { const v = parseNum($(id).value); return isNaN(v) || v < 0 ? def : v; };
    return { n1: n('#fN1', 0, 40, 40), n2: n('#fN2', 0, 8, 0), n3: n('#fN3', 0, 6, 0), pts1: f('#fP1', 0.25), pts3: f('#fP3', 0.5), p2: [0, 1, 2, 3, 4].map(i => f('#fS' + i, [0, 0.1, 0.25, 0.5, 1][i])), scale10: $('#fScale').checked };
  }

  /* ================= Màn hình: Bài kiểm tra ================= */
  function tabBar(ex, tab) {
    const t = [['key', 'Đáp án', SVG.key], ['scan', 'Chấm bài', SVG.cam], ['res', 'Kết quả', SVG.res], ['cls', 'Lớp', SVG.cls]];
    return `<nav class="tabs"><div class="in">${t.map(x => `<a href="#/e/${ex.id}/${x[0]}" class="${tab === x[0] ? 'on' : ''}">${x[2]}<span>${x[1]}</span></a>`).join('')}</div></nav>`;
  }
  function vExam(ex) {
    const tab = ['key', 'scan', 'res', 'cls'].includes(R.tab) ? R.tab : 'key';
    const body = { key: tKey, scan: tScan, res: tRes, cls: tCls }[tab](ex);
    return `<header class="bar"><button class="ic back" data-go="#/" aria-label="Quay lại">‹</button><h1>${esc(ex.name)}</h1><button class="ic" data-act="editExam" data-id="${ex.id}" aria-label="Cấu hình">⚙︎</button></header><main>${body}</main>${tabBar(ex, tab)}`;
  }

  /* ----- Tab đáp án ----- */
  function tKey(ex) {
    const codes = Object.keys(ex.keys).sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
    const list = codes.map(c => {
      const p = G.keyProgress(ex, ex.keys[c]), full = p.total >= p.need && p.need > 0;
      return `<a class="item" href="#/key/${ex.id}/${encodeURIComponent(c)}"><div class="grow"><div class="ttl">Mã đề ${esc(c)}</div><div class="sub">${[['I', p.a, ex.cfg.n1], ['II', p.b, ex.cfg.n2], ['III', p.c, ex.cfg.n3]].filter(x => x[2]).map(x => `Phần ${x[0]} ${x[1]}/${x[2]}`).join(' · ')}</div></div><span class="pill ${full ? 'ok' : 'warn'}">${full ? 'Đủ' : 'Chưa đủ'}</span><span class="chev">›</span></a>`;
    }).join('');
    return `<div class="hint">Mỗi mã đề có một bộ đáp án riêng. App tự chọn đáp án theo mã đề học sinh tô trên phiếu.</div>
      ${codes.length ? `<div class="card tight">${list}</div>` : `<div class="card empty"><b>Chưa có đáp án</b>Thêm mã đề rồi nhập đáp án, hoặc quét một phiếu đã tô sẵn đáp án.</div>`}
      <button class="btn primary block" data-act="addKey">＋ Thêm mã đề &amp; nhập đáp án</button>
      <button class="btn block" data-act="scanKey">📷 Nhập đáp án bằng cách quét phiếu đáp án</button>`;
  }

  /* ----- Tab chấm bài ----- */
  function tScan(ex) {
    const n = Object.keys(ex.keys).length, need = ex.results.filter(r => G.grade(ex, r).needs).length;
    const doneSet = new Set(ex.results.map(r => G.sbdNorm(G.answersOf(r).sbd)));
    const notSub = ex.roster.filter(s => !doneSet.has(G.sbdNorm(s.sbd))).length;
    return `${!n ? '<div class="warnbox">Chưa nhập đáp án. Vẫn quét được — khi nhập đáp án, điểm sẽ tự tính lại cho mọi bài.</div>' : ''}
      <div class="card"><div class="ttl" style="margin-bottom:10px">Chấm phiếu trả lời</div>
      <a class="btn primary block" href="#/scan/${ex.id}">📷 Quét bằng camera (tự động)</a>
      <button class="btn block" data-act="pickCam">📸 Chụp từng phiếu bằng camera iPhone</button>
      <button class="btn block" data-act="pickLib" style="margin:0">🖼️ Chọn ảnh từ thư viện (nhiều ảnh)</button></div>
      <div class="stats"><div class="stat"><b>${ex.results.length}</b><span>ĐÃ CHẤM</span></div><div class="stat"><b>${ex.roster.length ? notSub : '–'}</b><span>CHƯA NỘP</span></div><div class="stat"><b>${need}</b><span>CẦN XEM</span></div><div class="stat"><b>${n}</b><span>MÃ ĐỀ</span></div></div>
      <div class="card"><div class="ttl" style="margin-bottom:6px">Mẹo để nhận dạng chính xác</div>
      <ul class="sub" style="margin:0;padding-left:18px;line-height:1.6;font-size:14px"><li>Đặt phiếu phẳng trên mặt bàn, đủ sáng, tránh bóng đổ.</li><li>${ex.cfg.n2 || ex.cfg.n3 ? 'Camera phải thấy đủ các ô vuông đen ở mép phiếu (cả hai bên).' : 'Đề chỉ có Phần I: chỉ cần chụp từ đầu phiếu đến hết Phần I, thấy đủ 6 ô vuông đen phía trên (3 ô mỗi bên).'}</li><li>Cầm máy song song với mặt phiếu, cách khoảng 30–40 cm.</li><li>Phiếu cần tô bằng bút chì đen (2B) đậm và kín.</li></ul></div>`;
  }

  /* ----- Tab kết quả ----- */
  function tRes(ex) {
    const all = G.sortedResults(ex, resSort);
    const st = G.statsOf(all), need = all.filter(x => x.g.needs);
    const list = resFilter === 'need' ? need : all;
    const dist = G.distribution(all, G.maxScore(ex.cfg));
    const mx = Math.max(1, ...dist.counts);
    const rows = list.map(x => {
      const g = x.g, nm = g.student ? g.student.name : (x.r.name || ''), sc = g.key ? fmt(g.total) : '–';
      return `<a class="item" href="#/r/${ex.id}/${x.r.id}"><div class="grow"><div class="ttl">${esc(nm || 'SBD ' + g.a.sbd)}</div><div class="sub mono">${nm ? 'SBD ' + esc(g.a.sbd) + ' · ' : ''}Mã đề ${esc(g.a.made)}${g.needs ? ' · <span style="color:var(--warn);font-weight:600">cần xem</span>' : ''}</div></div><div class="score">${sc}</div><span class="chev">›</span></a>`;
    }).join('');
    return `<div class="stats"><div class="stat"><b>${st.n}</b><span>BÀI</span></div><div class="stat"><b>${st.graded ? fmt(st.avg) : '–'}</b><span>TRUNG BÌNH</span></div><div class="stat"><b>${st.graded ? fmt(st.max) : '–'}</b><span>CAO NHẤT</span></div><div class="stat"><b>${st.graded ? fmt(st.min) : '–'}</b><span>THẤP NHẤT</span></div></div>
      ${st.graded ? `<div class="card"><div class="sub" style="font-weight:600">Phân bố điểm</div><div class="bars">${dist.counts.map(c => `<div style="height:${Math.round(c / mx * 100)}%"><i>${c}</i></div>`).join('')}</div><div class="lbl">${dist.labels.map(l => `<span>${l}</span>`).join('')}</div></div>` : ''}
      ${all.length ? `<div class="row" style="margin-bottom:10px"><div class="seg grow" style="margin:0"><button class="${resFilter === 'all' ? 'on' : ''}" data-act="filt" data-v="all">Tất cả (${all.length})</button><button class="${resFilter === 'need' ? 'on' : ''}" data-act="filt" data-v="need">Cần xem (${need.length})</button></div>
        <button class="btn sm" data-act="sortToggle">${resSort === 'sbd' ? 'Theo SBD' : 'Mới nhất'}</button></div>
        <div class="card tight">${rows || '<div class="empty">Không có bài nào cần xem 🎉</div>'}</div>
        <button class="btn primary block" data-act="exportX">⬇︎ Xuất bảng điểm Excel</button>
        <button class="btn danger block" data-act="delAllRes">Xoá toàn bộ bài đã chấm</button>`
        : '<div class="card empty"><b>Chưa có bài nào</b>Sang tab “Chấm bài” để quét phiếu.</div>'}`;
  }

  /* ----- Tab lớp ----- */
  function tCls(ex) {
    const done = new Map(); ex.results.forEach(r => { const g = G.grade(ex, r); done.set(G.sbdNorm(g.a.sbd), g); });
    const rows = ex.roster.slice().sort((a, b) => a.sbd.localeCompare(b.sbd)).map(s => {
      const g = done.get(G.sbdNorm(s.sbd));
      return `<div class="item"><div class="grow"><div class="ttl">${esc(s.name)}</div><div class="sub mono">SBD ${esc(s.sbd)}${s.cls ? ' · ' + esc(s.cls) : ''}</div></div>${g ? `<span class="pill ok">${g.key ? fmt(g.total) + ' đ' : 'Đã quét'}</span>` : '<span class="pill">Chưa nộp</span>'}</div>`;
    }).join('');
    return `<div class="hint">Nhập danh sách để hiện họ tên theo số báo danh và biết học sinh nào chưa nộp bài. Hỗ trợ tệp Excel (.xlsx) có cột “Họ và tên”, “Số báo danh”, “Lớp” (như mẫu Azota), CSV hoặc dán từ Excel.</div>
      <button class="btn primary block" data-act="importRoster">Nhập danh sách lớp</button>
      ${ex.roster.length ? `<div class="sub" style="margin:4px 4px 8px">${ex.roster.length} học sinh</div><div class="card tight">${rows}</div><button class="btn danger block" data-act="clearRoster">Xoá danh sách lớp</button>` : '<div class="card empty">Chưa có danh sách lớp.</div>'}`;
  }

  /* ================= Màn hình: Soạn đáp án ================= */
  function vKey(ex) {
    const code = R.code, key = ex.keys[code];
    if (!key) { setTimeout(() => go('#/e/' + ex.id + '/key'), 0); return ''; }
    const c = ex.cfg, p = G.keyProgress(ex, key);
    let body = '';
    const tabs = [['p1', 'Phần I', c.n1], ['p2', 'Phần II', c.n2], ['p3', 'Phần III', c.n3], ['q', 'Nhập nhanh', 1]].filter(t => t[2]);
    if (!tabs.some(t => t[0] === keyTab)) keyTab = tabs[0][0];
    if (keyTab === 'p1') {
      body = `<div class="row between" style="margin:0 4px 8px"><div class="sub">Chạm đáp án đúng cho từng câu</div><div class="row"><span class="sub">Nhiều đáp án đúng</span><span class="sw" style="transform:scale(.8)"><input type="checkbox" data-chg="multi" ${keyMulti ? 'checked' : ''}><i></i></span></div></div>
        <div class="card tight">${Array.from({ length: c.n1 }, (_, q) => `<div class="qrow"><span class="qn">${String(q + 1).padStart(2, '0')}</span><div class="opts">${['A', 'B', 'C', 'D'].map(o => `<button class="opt ${key.p1[q].includes(o) ? 'on' : ''}" data-act="k1" data-q="${q}" data-o="${o}">${o}</button>`).join('')}</div></div>`).join('') || '<div class="empty">Bài này không có Phần I (xem Cấu hình bài).</div>'}</div>`;
    } else if (keyTab === 'p2') {
      body = Array.from({ length: c.n2 }, (_, q) => `<div class="qcard"><h3>Câu ${q + 1}</h3>${'abcd'.split('').map((l, i) => `<div class="qrow"><span class="qn">${l})</span><div class="opts"><button class="opt ds d ${key.p2[q][i] === 'D' ? 'on' : ''}" data-act="k2" data-q="${q}" data-i="${i}" data-v="D">Đ</button><button class="opt ds s ${key.p2[q][i] === 'S' ? 'on' : ''}" data-act="k2" data-q="${q}" data-i="${i}" data-v="S">S</button></div></div>`).join('')}</div>`).join('') || '<div class="card empty">Bài này không có Phần II.</div>';
    } else if (keyTab === 'p3') {
      body = `<div class="hint">Tối đa 4 ký tự: chữ số, dấu “-” ở đầu, dấu phẩy “,”. Ví dụ: -1,5 · 12,5 · 0,75 · 2026. (Có thể gõ dấu chấm, app tự đổi sang dấu phẩy.)</div><div class="card tight">${Array.from({ length: c.n3 }, (_, q) => `<div class="qrow"><span class="qn" style="width:54px">Câu ${q + 1}</span><input class="k3" data-chg="k3" data-q="${q}" inputmode="text" autocomplete="off" maxlength="5" value="${esc(key.p3[q])}" placeholder="—"></div>`).join('') || '<div class="empty">Bài này không có Phần III.</div>'}</div>`;
    } else {
      body = `<div class="hint">Dán hoặc gõ nhanh cả phần đáp án rồi bấm “Áp dụng”.</div>
        ${c.n1 ? `<label class="f"><span>Phần I — VD: ABCDABCDABCD hoặc 1A 2B 3C…</span><textarea id="q1" placeholder="ABCDABCDABCD"></textarea></label><button class="btn sm" data-act="qApply" data-p="1" style="margin-bottom:16px">Áp dụng Phần I</button>` : ''}
        ${c.n2 ? `<label class="f"><span>Phần II — mỗi câu 4 ký tự Đ/S, VD: ĐSĐS SSĐĐ ĐĐĐS SĐSĐ</span><textarea id="q2" placeholder="ĐSĐS SSĐĐ ĐĐĐS SĐSĐ"></textarea></label><button class="btn sm" data-act="qApply" data-p="2" style="margin-bottom:16px">Áp dụng Phần II</button>` : ''}
        ${c.n3 ? `<label class="f"><span>Phần III — mỗi câu cách nhau dấu “;” hoặc xuống dòng</span><textarea id="q3" placeholder="-1,5; 12,5; 0,75; 2026; -12; 7"></textarea></label><button class="btn sm" data-act="qApply" data-p="3">Áp dụng Phần III</button>` : ''}`;
    }
    return `<header class="bar"><button class="ic back" data-go="#/e/${ex.id}/key" aria-label="Quay lại">‹</button><h1>Mã đề ${esc(code)}</h1><button class="ic" data-act="keyMenu" aria-label="Tuỳ chọn">⋯</button></header>
      <main><div class="row between" style="margin:0 4px 10px"><span class="pill ${p.total >= p.need ? 'ok' : 'warn'}">Đã nhập ${p.total}/${p.need} câu</span></div>
      <div class="seg">${tabs.map(t => `<button class="${keyTab === t[0] ? 'on' : ''}" data-act="keyTab" data-v="${t[0]}">${t[1]}</button>`).join('')}</div>${body}</main>`;
  }

  /* ================= Màn hình: Chi tiết bài chấm ================= */
  function chipCls(p) { return (p.st === 'ok' ? ' ok' : p.st === 'bad' ? ' bad' : p.st === 'multi' ? ' multi' : '') + (p.unc ? ' unc' : '') + (p.ed ? ' ed' : ''); }
  const dsLabel = (s) => s ? s.split('').map(x => x === 'D' ? 'Đ' : 'S').join('') : '–';
  function vResult(ex, res) {
    const g = G.grade(ex, res), a = g.a, c = ex.cfg, st = g.student;
    const flags = g.flags.length ? `<div class="warnbox"><b>Cần kiểm tra</b><ul>${g.flags.map(f => `<li>${esc(f)}</li>`).join('')}</ul>${!res.ok ? '<button class="btn sm" style="margin-top:8px" data-act="confirmRes">Đã kiểm tra — xác nhận</button>' : ''}</div>` : '';
    const p1 = c.n1 ? `<div class="card"><div class="row between" style="margin-bottom:10px"><div class="ttl">Phần I</div><div class="sub">${g.ok1}/${c.n1} câu đúng · ${fmt(g.s1)} điểm</div></div><div class="chips">${g.p1.map(p => `<button class="chip${chipCls(p)}" data-act="pick1" data-q="${p.q}"><small>Câu ${p.q + 1}</small><b>${esc(p.s || '–')}</b>${p.st === 'bad' ? `<span class="k">ĐA ${esc(p.k)}</span>` : ''}</button>`).join('')}</div></div>` : '';
    const p2 = c.n2 ? `<div class="card"><div class="row between" style="margin-bottom:10px"><div class="ttl">Phần II</div><div class="sub">${fmt(g.s2)} điểm</div></div>${g.p2.map(p => `<div style="margin-bottom:10px"><div class="row between" style="margin-bottom:4px"><span class="sub" style="font-weight:600">Câu ${p.q + 1}</span><span class="sub">${p.items.some(i => i.st === 'nokey') ? '' : p.n + '/4 ý · ' + fmt(p.pts) + ' đ'}</span></div><div class="chips" style="grid-template-columns:repeat(4,1fr)">${p.items.map((it, i) => `<button class="chip${chipCls(it)}" data-act="pick2" data-q="${p.q}" data-i="${i}"><small>${'abcd'[i]})</small><b>${dsLabel(it.s)}</b>${it.st === 'bad' ? `<span class="k">ĐA ${dsLabel(it.k)}</span>` : ''}</button>`).join('')}</div></div>`).join('')}</div>` : '';
    const p3 = c.n3 ? `<div class="card"><div class="row between" style="margin-bottom:10px"><div class="ttl">Phần III</div><div class="sub">${g.ok3}/${c.n3} câu đúng · ${fmt(g.s3)} điểm</div></div><div class="q3">${g.p3.map(p => `<span class="sub" style="font-weight:600">Câu ${p.q + 1}</span><button class="chip${chipCls(p)}" style="min-height:42px;text-align:left;padding:6px 12px" data-act="pick3" data-q="${p.q}"><b>${esc(p.s || '–')}</b>${p.st === 'bad' ? ` <span class="k" style="display:inline">· ĐA ${esc(p.k)}</span>` : ''}</button><span>${p.st === 'ok' ? '✅' : p.st === 'bad' ? '❌' : ''}</span>`).join('')}</div></div>` : '';
    return `<header class="bar"><button class="ic back" data-go="#/e/${ex.id}/res" aria-label="Quay lại">‹</button><h1>${esc(st ? st.name : 'Chi tiết bài')}</h1><button class="ic" data-act="delRes" data-id="${res.id}" aria-label="Xoá" style="color:var(--bad)">🗑</button></header>
    <main><div class="card"><div class="row" style="align-items:flex-start;gap:14px"><img id="thumb" class="thumb" alt="" data-act="viewScan" style="min-height:120px"><div class="grow">
      <div class="big-score">${g.key ? fmt(g.total) : '–'}<small> / ${fmt(g.max)}</small></div>
      <div class="sub" style="margin:6px 0 10px">${g.key ? `Mã đề ${esc(g.code)}` : 'Chưa có đáp án'} · ${res.ok ? '<span style="color:var(--ok);font-weight:600">đã xác nhận</span>' : (g.needs ? '<span style="color:var(--warn);font-weight:600">cần xem</span>' : 'đọc rõ')}</div>
      <button class="btn sm primary" data-act="viewScan">Xem phiếu đã quét</button></div></div></div>
    <div class="card"><label class="f"><span>Số báo danh${a.rawSbd !== a.sbd ? ' (đã sửa · máy đọc: ' + esc(a.rawSbd) + ')' : ''}</span><input data-chg="sbd" inputmode="numeric" maxlength="8" value="${esc(a.sbd)}" class="mono"></label>
      <label class="f"><span>Họ và tên</span><input data-chg="name" maxlength="60" value="${esc(st ? st.name : (res.name || ''))}" ${st ? 'readonly' : ''} placeholder="${st ? '' : 'Nhập tên (nếu SBD không có trong danh sách)'}"></label>
      <label class="f" style="margin:0"><span>Mã đề${a.rawMade !== a.made ? ' (đã sửa · máy đọc: ' + esc(a.rawMade) + ')' : ''}</span><input data-chg="made" inputmode="numeric" maxlength="4" value="${esc(a.made)}" class="mono"></label></div>
    ${flags}${p1}${p2}${p3}
    <div class="hint">Chạm vào ô bất kỳ để sửa tay nếu máy đọc sai. Ô có dấu ✎ là ô đã sửa; viền cam là ô tô mờ/nghi ngờ.</div></main>`;
  }
  async function loadThumb(res) {
    const img = $('#thumb'); if (!img) return;
    const b = await IDB.get(res.id);
    if (b && img.isConnected) img.src = URL.createObjectURL(b); else if (img.isConnected) img.style.visibility = 'hidden';
  }

  /* ----- Xem phiếu đã quét với lớp đánh dấu ----- */
  const CL = { ok: '#17a05d', bad: '#e5484d', key: '#0a6cff', id: '#0891b2' };
  function bubblesOfP3(q, text) {
    const o = IDX.p3[q], out = [];
    for (let c = 0; c < text.length; c++) { const ch = text[c]; if (ch === '-') out.push(o.minus); else if (ch === ',') { if (c >= 1 && c <= 2) out.push(o.comma[c - 1]); } else if (/\d/.test(ch)) out.push(o.digits[c][+ch]); }
    return out;
  }
  function drawOverlay(cv, img, ex, res) {
    const T = OMR.TPL[res.t] || OMR.TPL.den, BUB = OMR.positions(res.t, res.g);
    const g = G.grade(ex, res), ctx = cv.getContext('2d'), sc = img.width / T.page[0], r = T.r * sc;
    ctx.drawImage(img, 0, 0);
    const ring = (i, col, w, k) => { const b = BUB[i]; ctx.beginPath(); ctx.arc(b.x * sc, b.y * sc, r * (k || 1.28), 0, 6.2832); ctx.lineWidth = w || 2.6 * sc / 1.6; ctx.strokeStyle = col; ctx.stroke(); };
    const dot = (i, col) => { const b = BUB[i]; ctx.beginPath(); ctx.arc(b.x * sc, b.y * sc, r * 0.78, 0, 6.2832); ctx.globalAlpha = 0.55; ctx.fillStyle = col; ctx.fill(); ctx.globalAlpha = 1; ring(i, col); };
    const a = g.a;
    [...a.sbd].forEach((ch, c) => { if (/\d/.test(ch)) ring(IDX.sbd[c][+ch], CL.id); });
    [...a.made].forEach((ch, c) => { if (/\d/.test(ch)) ring(IDX.made[c][+ch], CL.id); });
    g.p1.forEach(p => {
      [...p.s].forEach(l => dot(IDX.p1[p.q]['ABCD'.indexOf(l)], p.st === 'ok' ? CL.ok : (p.st === 'nokey' ? CL.id : CL.bad)));
      if (p.st === 'bad' || p.st === 'blank' || p.st === 'multi') [...p.k].forEach(l => ring(IDX.p1[p.q]['ABCD'.indexOf(l)], CL.key, 3.2 * sc / 1.6, 1.5));
    });
    g.p2.forEach(p => p.items.forEach((it, i) => {
      [...it.s].forEach(l => dot(IDX.p2[p.q][i][l === 'D' ? 0 : 1], it.st === 'ok' ? CL.ok : (it.st === 'nokey' ? CL.id : CL.bad)));
      if ((it.st === 'bad' || it.st === 'blank' || it.st === 'multi') && it.k) ring(IDX.p2[p.q][i][it.k === 'D' ? 0 : 1], CL.key, 3.2 * sc / 1.6, 1.5);
    }));
    g.p3.forEach(p => {
      bubblesOfP3(p.q, p.s).forEach(i => dot(i, p.st === 'ok' ? CL.ok : (p.st === 'nokey' ? CL.id : CL.bad)));
      if (p.st === 'bad' || p.st === 'blank') bubblesOfP3(p.q, p.k).forEach(i => ring(i, CL.key, 3.2 * sc / 1.6, 1.5));
    });
  }
  async function openViewer(ex, res) {
    const b = await IDB.get(res.id); if (!b) { toast('Không còn ảnh của bài này'); return; }
    const url = URL.createObjectURL(b), img = new Image();
    await new Promise(r => { img.onload = r; img.src = url; });
    closeViewer();
    const d = document.createElement('div'); d.className = 'viewer';
    d.innerHTML = `<div class="vb"><button class="ic" data-act="closeViewer" style="color:#fff">✕</button><div class="grow">Phiếu đã quét</div><button class="btn sm" data-act="zoomV" data-z="1">1×</button><button class="btn sm" data-act="zoomV" data-z="2">2×</button><button class="btn sm" data-act="zoomV" data-z="3">3×</button></div><div class="vs"><canvas id="vc"></canvas></div>
      <div class="legend"><span><i style="background:${CL.ok}"></i>Đúng</span><span><i style="background:${CL.bad}"></i>Sai</span><span><i style="background:${CL.key}"></i>Đáp án đúng</span><span><i style="background:${CL.id}"></i>SBD / mã đề</span></div>`;
    document.body.appendChild(d);
    const cv = $('#vc', d); cv.width = img.width; cv.height = img.height; cv.style.width = '100%';
    drawOverlay(cv, img, ex, res); viewerImg = url;
  }
  function closeViewer() { const v = $('.viewer'); if (v) v.remove(); if (viewerImg) { URL.revokeObjectURL(viewerImg); viewerImg = null; } }

  /* ================= Màn hình: Cài đặt ================= */
  function vSettings() {
    const s = G.DB.settings;
    return `<header class="bar"><button class="ic back" data-go="#/" aria-label="Quay lại">‹</button><h1>Cài đặt</h1><span style="width:44px"></span></header><main>
      <div class="card"><div class="ttl">Nhận dạng ô tô</div>
        <p class="sub" style="margin:4px 0 8px">Ngưỡng độ đậm để coi một ô là “đã tô”: <b id="thrV">${Math.round(s.thr * 100)}%</b>. Tăng nếu máy bắt nhầm vết bẩn/tẩy chưa sạch; giảm nếu học sinh tô nhạt bị bỏ sót.</p>
        <input type="range" min="12" max="45" step="1" value="${Math.round(s.thr * 100)}" data-inp="thr" style="width:100%"></div>
      <div class="card"><div class="toggle"><div>Tự động chụp khi phiếu đứng yên<div class="sub">Tắt để tự bấm nút chụp</div></div><span class="sw"><input type="checkbox" data-chg="auto" ${s.auto ? 'checked' : ''}><i></i></span></div></div>
      <div class="card"><div class="ttl" style="margin-bottom:8px">Dữ liệu</div>
        <button class="btn block" data-act="backup">⬇︎ Sao lưu (tệp .json)</button>
        <button class="btn block" data-act="restore">⬆︎ Khôi phục từ tệp sao lưu</button>
        <div class="hint" style="padding:0 0 10px">Sao lưu gồm đáp án, danh sách lớp và kết quả (không gồm ảnh phiếu). Dữ liệu lưu ngay trên máy của bạn, không gửi đi đâu.</div>
        <button class="btn danger block" data-act="wipe" style="margin:0">Xoá toàn bộ dữ liệu</button></div>
      <div class="card"><div class="ttl">Giới thiệu</div><p class="sub" style="margin-top:4px">Chấm phiếu TLTN — mẫu phiếu Sở GDĐT Phú Thọ (40 câu nhiều lựa chọn · 8 câu Đúng/Sai · 6 câu trả lời ngắn). Chạy hoàn toàn trên thiết bị, dùng được khi không có mạng.</p>
        <button class="btn sm" style="margin-top:10px" data-act="help">Xem hướng dẫn sử dụng</button></div></main>`;
  }
  function helpSheet() {
    openSheet(`<h2>Hướng dẫn nhanh</h2><div style="font-size:15px;line-height:1.55">
      <p><b>1. Tạo bài kiểm tra</b> — đặt tên, chọn số câu mỗi phần và thang điểm (mặc định: chỉ Phần I, 40 câu, 0,25 đ/câu; nếu bật thêm thì Phần II 0,1 – 0,25 – 0,5 – 1 đ theo số ý đúng; Phần III 0,5 đ/câu).</p>
      <p><b>2. Nhập đáp án</b> — tab “Đáp án” → thêm từng mã đề rồi chạm chọn đáp án, hoặc dán chuỗi đáp án ở “Nhập nhanh”, hoặc quét một phiếu đã tô sẵn đáp án.</p>
      <p><b>3. Quét phiếu</b> — tab “Chấm bài” → “Quét bằng camera”. Đưa phiếu vào khung, giữ yên; app tự chụp, chấm và lưu rồi chờ phiếu tiếp theo. Cũng có thể chọn nhiều ảnh từ thư viện.</p>
      <p><b>4. Xem &amp; sửa</b> — bài có cảnh báo (cam) sẽ được gắn “Cần xem”. Mở bài, chạm vào ô để sửa tay.</p>
      <p><b>5. Xuất Excel</b> — tab “Kết quả” → “Xuất bảng điểm Excel” (kèm bảng thống kê tỉ lệ đúng từng câu).</p>
      <p class="sub">Phiếu cần thấy đủ các ô vuông đen ở mép giấy (đề chỉ có Phần I: 6 ô phía trên là đủ). Mặt sau phiếu (hướng dẫn) không chấm được.</p></div>
      <button class="btn primary block" data-act="closeSheet" style="margin-top:8px">Đã hiểu</button>`);
  }

  /* ================= Chấm ảnh ================= */
  async function scanImage(ex, img) {
    const an = OMR.analyze(img);
    if (!an.ok) return { err: `Không nhận ra phiếu (thấy ${an.count || 0}/10 ô vuông định vị). Hãy chụp thấy đủ các ô vuông đen ở mép phiếu (chỉ Phần I: ít nhất 6 ô phía trên), đủ sáng, phiếu phẳng.` };
    let cv = OMR.warp(img, an.H, 1.6, an.tpl);
    if (!ex.cfg.n2 && !ex.cfg.n3) { // chỉ Phần I: lưu ảnh đến hết Phần I
      const bottom = Math.max(...OMR.positions(an.tpl, an.adj).filter((_, i) => IDX.p1.some(q => q.includes(i))).map(b => b.y)) + 22;
      const c2 = document.createElement('canvas'); c2.width = cv.width; c2.height = Math.min(cv.height, Math.round(bottom * 1.6));
      c2.getContext('2d').drawImage(cv, 0, 0); cv = c2;
    }
    const blob = await new Promise(r => cv.toBlob(r, 'image/jpeg', 0.72));
    const res = { id: uid(), ts: Date.now(), t: an.tpl, g: an.adj, f: Array.from(an.f, v => Math.round(v * 100)), edits: {}, q: { n: an.count, al: Math.round(an.align * 100) / 100, cut: an.cut } };
    const sbd = G.answersOf(res).sbd; let replaced = false;
    if (/^\d{8}$/.test(sbd)) {
      const i = ex.results.findIndex(r => G.answersOf(r).sbd === sbd);
      if (i >= 0) { IDB.del(ex.results[i].id); ex.results.splice(i, 1); replaced = true; }
    }
    ex.results.push(res); await IDB.put(res.id, blob); G.save();
    return { res, g: G.grade(ex, res), replaced };
  }
  const tick10 = () => new Promise(r => setTimeout(r, 12));
  async function handleFiles(ex, files) {
    let ok = 0, rev = 0, fail = 0, last = null, err = '';
    for (let i = 0; i < files.length; i++) {
      toast(`Đang chấm ${i + 1}/${files.length}…`, 60000); await tick10();
      try {
        const img = await fileToImageData(files[i], 2000);
        const out = await scanImage(ex, img);
        if (out.err) { fail++; err = out.err; } else { ok++; if (out.g.needs) rev++; last = out; }
      } catch (e) { fail++; err = e.message || String(e); }
    }
    if (!ok) { toast(err || 'Không chấm được ảnh', 6000); return; }
    toast(`Đã chấm ${ok} phiếu${rev ? ' · ' + rev + ' cần xem' : ''}${fail ? ' · ' + fail + ' lỗi' : ''}`, 4500);
    if (files.length === 1 && last) go(`#/r/${ex.id}/${last.res.id}`); else go(`#/e/${ex.id}/res`);
  }
  async function handleKeyScan(ex, file) {
    toast('Đang đọc phiếu đáp án…', 60000); await tick10();
    let img, an;
    try { img = await fileToImageData(file, 2000); an = OMR.analyze(img); } catch (e) { toast(e.message, 5000); return; }
    if (!an.ok) { toast('Không nhận ra phiếu. Chụp thấy đủ các ô vuông đen ở mép phiếu.', 5000); return; }
    const d = OMR.decode(an.f, G.DB.settings.thr);
    let code = /^\d{4}$/.test(d.made) ? d.made : null;
    toast('Đã đọc phiếu', 1200);
    if (!code) { const v = await promptBox({ title: 'Mã đề của phiếu đáp án', label: 'Không đọc được mã đề — nhập mã đề', ph: '0101', num: true, max: 4 }); if (!v) return; code = v.replace(/\D/g, '').slice(0, 4); }
    if (ex.keys[code] && !(await confirmBox({ title: 'Ghi đè đáp án?', msg: 'Mã đề ' + esc(code) + ' đã có đáp án. Thay bằng đáp án vừa quét?', ok: 'Ghi đè', danger: true }))) return;
    const key = G.emptyKey();
    key.p1 = d.p1.slice(); key.p2 = d.p2.map(r => r.map(s => (s.length === 1 ? s : ''))); key.p3 = d.p3.slice();
    ex.keys[code] = key; G.save(); keyTab = 'p1'; toast('Đã nhập đáp án mã đề ' + code + ' — hãy kiểm tra lại', 4500); go(`#/key/${ex.id}/${encodeURIComponent(code)}`);
  }

  /* ================= Camera quét trực tiếp ================= */
  const SC = { stream: null, timer: 0, busy: false, armed: true, stable: 0, lastQ: null, absent: 0, auto: true, cnt: 0, tmp: document.createElement('canvas'), ex: null };
  function vScan(ex) {
    return `<div class="scan"><video id="cam" playsinline muted autoplay></video><canvas id="ov"></canvas>
      <div class="top"><button class="rb" data-act="scanClose" aria-label="Đóng">✕</button><div class="st" id="scSt">Đang mở camera…</div><div class="rb mono" id="scCnt" style="font-size:15px;font-weight:700">0</div></div>
      <div class="lastc" id="lastc"></div>
      <div class="bottom"><button class="mini" data-act="pickLib" aria-label="Chọn ảnh">🖼️</button>
        <button class="shutter" data-act="shutter" aria-label="Chụp"></button>
        <div class="modes"><button data-act="modeAuto" class="${SC.auto ? 'on' : ''}" id="mAuto">Tự động</button><button data-act="modeMan" class="${SC.auto ? '' : 'on'}" id="mMan">Thủ công</button></div></div></div>`;
  }
  function setStatus(t, cls) { const s = $('#scSt'); if (s) { s.textContent = t; s.className = 'st ' + (cls || ''); } }
  function startScan(ex) {
    SC.ex = ex; SC.auto = G.DB.settings.auto; SC.busy = false; SC.armed = true; SC.stable = 0; SC.lastQ = null; SC.cnt = 0; SC.absent = 0;
    const mA = $('#mAuto'), mM = $('#mMan'); if (mA) { mA.className = SC.auto ? 'on' : ''; mM.className = SC.auto ? '' : 'on'; }
    const msg = (t) => { const d = document.createElement('div'); d.className = 'msg'; d.innerHTML = t; $('.scan').appendChild(d); setStatus('Dùng ảnh chụp', 'warn'); };
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { msg('Camera trực tiếp cần mở app qua địa chỉ <b>https://</b>. Hãy bấm 🖼️ để chọn ảnh, hoặc quay lại và dùng “Chụp từng phiếu bằng camera iPhone”.'); return; }
    navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } }, audio: false })
      .then(s => { if (R.name !== 'scan') { s.getTracks().forEach(t => t.stop()); return; } SC.stream = s; const v = $('#cam'); v.srcObject = s; return v.play(); })
      .then(() => { if (SC.stream) { setStatus('Đưa phiếu vào khung', ''); loopScan(); } })
      .catch(e => msg('Không mở được camera (' + esc(e.name || 'lỗi') + '). Hãy cho phép camera cho trang này trong Cài đặt Safari, hoặc bấm 🖼️ để chọn ảnh.'));
  }
  function stopCam() { clearTimeout(SC.timer); SC.timer = 0; if (SC.stream) { SC.stream.getTracks().forEach(t => t.stop()); SC.stream = null; } }
  function loopScan() { SC.timer = setTimeout(tickScan, 110); }
  const needMarkers = () => (SC.ex && !SC.ex.cfg.n2 && !SC.ex.cfg.n3 ? 6 : 8);
  function drawQuad(q, k, vw, vh) {
    const ov = $('#ov'); if (!ov) return;
    const cw = ov.clientWidth, ch = ov.clientHeight, dpr = window.devicePixelRatio || 1;
    if (ov.width !== cw * dpr) { ov.width = cw * dpr; ov.height = ch * dpr; }
    const ctx = ov.getContext('2d'); ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, cw, ch);
    if (!q || !q.quad) return;
    const s = Math.max(cw / vw, ch / vh), ox = (cw - vw * s) / 2, oy = (ch - vh * s) / 2;
    ctx.beginPath(); q.quad.forEach((p, i) => { const x = p[0] / k * s + ox, y = p[1] / k * s + oy; i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }); ctx.closePath();
    ctx.lineWidth = 4; ctx.strokeStyle = q.count >= needMarkers() ? '#34d27b' : '#f5a524'; ctx.stroke();
    ctx.globalAlpha = 0.12; ctx.fillStyle = ctx.strokeStyle; ctx.fill(); ctx.globalAlpha = 1;
  }
  function tickScan() {
    if (!SC.stream || R.name !== 'scan') return;
    const v = $('#cam');
    if (SC.busy || !v || !v.videoWidth) { loopScan(); return; }
    const vw = v.videoWidth, vh = v.videoHeight, k = Math.min(1, 800 / Math.max(vw, vh)), c = SC.tmp;
    c.width = Math.round(vw * k); c.height = Math.round(vh * k);
    const ctx = c.getContext('2d', { willReadFrequently: true }); ctx.drawImage(v, 0, 0, c.width, c.height);
    const q = OMR.quick(ctx.getImageData(0, 0, c.width, c.height));
    drawQuad(q, k, vw, vh);
    if (q.count >= needMarkers()) {
      SC.absent = 0;
      let still = false;
      if (SC.lastQ) { const diag = Math.hypot(c.width, c.height); let m = 0; q.quad.forEach((p, i) => { m = Math.max(m, Math.hypot(p[0] - SC.lastQ[i][0], p[1] - SC.lastQ[i][1])); }); still = m / diag < 0.012; }
      SC.lastQ = q.quad; SC.stable = still ? SC.stable + 1 : 0;
      if (!SC.armed) setStatus('✓ Đã chấm — đưa phiếu tiếp theo vào', 'go');
      else if (SC.auto) { if (SC.stable >= 2) { shoot(); } else setStatus(SC.stable ? 'Giữ yên…' : 'Đã thấy phiếu — giữ yên máy', 'go'); }
      else setStatus('Đã thấy phiếu — bấm nút chụp', 'go');
    } else {
      SC.stable = 0; SC.lastQ = null;
      if (q.count < 5) { SC.absent++; if (SC.absent >= 3 && !SC.armed) { SC.armed = true; } }
      setStatus(q.count >= 1 ? `Thấy ${q.count}/10 ô định vị — lùi ra, đủ sáng, thấy cả hai bên phiếu` : (SC.armed ? 'Đưa phiếu vào khung' : 'Đưa phiếu tiếp theo vào'), q.count >= 1 ? 'warn' : '');
    }
    loopScan();
  }
  async function shoot() {
    if (SC.busy || !SC.stream) return;
    SC.busy = true; setStatus('Đang chấm…', 'go');
    const v = $('#cam'), vw = v.videoWidth, vh = v.videoHeight, k = Math.min(1, 2000 / Math.max(vw, vh));
    const c = document.createElement('canvas'); c.width = Math.round(vw * k); c.height = Math.round(vh * k);
    const ctx = c.getContext('2d', { willReadFrequently: true }); ctx.drawImage(v, 0, 0, c.width, c.height);
    await tick10();
    const ex = SC.ex; let out;
    try { out = await scanImage(ex, ctx.getImageData(0, 0, c.width, c.height)); } catch (e) { out = { err: e.message }; }
    if (R.name !== 'scan') return;
    if (out.err) { setStatus('Chưa nhận ra phiếu — thử lại', 'warn'); SC.stable = 0; SC.busy = false; return; }
    beep(out.g.needs ? 520 : 900, 0.12); SC.cnt++; const cn = $('#scCnt'); if (cn) cn.textContent = SC.cnt;
    const lc = $('#lastc');
    if (lc) {
      const nm = out.g.student ? out.g.student.name : 'SBD ' + out.g.a.sbd;
      const d = document.createElement('div'); d.className = 'lc' + (out.g.needs ? ' warn' : '');
      d.innerHTML = `<span>${out.g.needs ? '⚠️' : '✅'}</span><span class="grow" style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(nm)}${out.replaced ? ' (thay bài cũ)' : ''}</span><b>${out.g.key ? fmt(out.g.total) + ' đ' : '–'}</b>`;
      lc.appendChild(d); while (lc.children.length > 3) lc.firstChild.remove();
      setTimeout(() => d.remove(), 9000);
    }
    if (!SC.auto) { stopCam(); go(`#/r/${ex.id}/${out.res.id}`); return; }
    SC.armed = false; SC.absent = 0; SC.busy = false;
  }

  /* ================= Sự kiện ================= */
  const A = {};
  A.closeSheet = () => closeSheet();
  A.cfmYes = () => A._cfm && A._cfm(true); A.cfmNo = () => A._cfm && A._cfm(false);
  A.pbOk = () => A._pb && A._pb(true); A.pbNo = () => A._pb && A._pb(false);
  A.help = () => helpSheet();
  A.hideInstall = () => { G.DB.settings.hideInstall = true; G.save(); render(true); };
  A.newExam = () => examForm(null);
  A.editExam = (el) => examForm(G.getExam(el.dataset.id));
  A.saveExam = (el) => {
    const name = $('#fName').value.trim(); if (!name) { toast('Hãy nhập tên bài kiểm tra'); return; }
    const cfg = readCfg(), id = el.dataset.id;
    if (id) { const ex = G.getExam(id); Object.assign(ex, { name, subject: $('#fSub').value.trim(), cls: $('#fCls').value.trim(), cfg }); G.save(); closeSheet(); render(true); }
    else { const ex = G.newExam({ name, subject: $('#fSub').value.trim(), cls: $('#fCls').value.trim(), cfg }); G.DB.exams.unshift(ex); G.save(); closeSheet(); go('#/e/' + ex.id + '/key'); }
  };
  A.delExam = async (el) => {
    const ex = G.getExam(el.dataset.id);
    if (!(await confirmBox({ title: 'Xoá bài kiểm tra?', msg: `“${esc(ex.name)}” cùng toàn bộ đáp án và ${ex.results.length} bài đã chấm sẽ bị xoá vĩnh viễn.`, ok: 'Xoá', danger: true }))) return;
    ex.results.forEach(r => IDB.del(r.id)); G.DB.exams = G.DB.exams.filter(e => e.id !== ex.id); G.save(); go('#/');
  };
  /* đáp án */
  A.addKey = async () => {
    const ex = G.getExam(R.id);
    const v = await promptBox({ title: 'Thêm mã đề', label: 'Mã đề (tối đa 4 chữ số, đúng như học sinh tô trên phiếu)', ph: 'VD: 0101', num: true, max: 4 });
    if (!v) return; const code = v.replace(/\D/g, '').slice(0, 4); if (!code) { toast('Mã đề chỉ gồm chữ số'); return; }
    if (ex.keys[code]) { toast('Mã đề này đã có'); go(`#/key/${ex.id}/${code}`); return; }
    ex.keys[code] = G.emptyKey(); G.save(); keyTab = 'p1'; go(`#/key/${ex.id}/${code}`);
  };
  A.scanKey = () => { fileMode = 'key'; $('#fileCam').click(); };
  A.keyTab = (el) => { keyTab = el.dataset.v; render(true); };
  A.k1 = (el) => {
    const ex = G.getExam(R.id), key = ex.keys[R.code], q = +el.dataset.q, o = el.dataset.o, cur = key.p1[q];
    if (keyMulti) key.p1[q] = cur.includes(o) ? cur.replace(o, '') : (cur + o).split('').sort().join('');
    else key.p1[q] = cur === o ? '' : o;
    G.save(); render(true);
  };
  A.k2 = (el) => { const key = G.getExam(R.id).keys[R.code], q = +el.dataset.q, i = +el.dataset.i, v = el.dataset.v; key.p2[q][i] = key.p2[q][i] === v ? '' : v; G.save(); render(true); };
  A.qApply = (el) => {
    const ex = G.getExam(R.id), key = ex.keys[R.code], p = el.dataset.p, t = ($('#q' + p).value || '');
    if (!t.trim()) { toast('Chưa có nội dung'); return; }
    if (p === '1') key.p1 = G.parseP1(t); if (p === '2') key.p2 = G.parseP2(t); if (p === '3') key.p3 = G.parseP3(t);
    G.save(); toast('Đã áp dụng — kiểm tra lại ở tab tương ứng'); keyTab = 'p' + p; render(false);
  };
  A.keyMenu = () => {
    openSheet(`<h2>Mã đề ${esc(R.code)}</h2><button class="btn block" data-act="dupKey">Nhân bản sang mã đề khác</button><button class="btn block" data-act="renKey">Đổi mã đề</button><button class="btn danger block" data-act="delKey">Xoá mã đề này</button>`);
  };
  A.dupKey = async () => {
    const ex = G.getExam(R.id); closeSheet();
    const v = await promptBox({ title: 'Nhân bản đáp án', label: 'Mã đề mới', num: true, max: 4, ph: 'VD: 0102' }); if (!v) return;
    const code = v.replace(/\D/g, '').slice(0, 4); if (!code || ex.keys[code]) { toast(code ? 'Mã đề này đã có' : 'Mã đề chỉ gồm chữ số'); return; }
    ex.keys[code] = JSON.parse(JSON.stringify(ex.keys[R.code])); G.save(); go(`#/key/${ex.id}/${code}`);
  };
  A.renKey = async () => {
    const ex = G.getExam(R.id); closeSheet();
    const v = await promptBox({ title: 'Đổi mã đề', label: 'Mã đề mới', num: true, max: 4, value: R.code }); if (!v) return;
    const code = v.replace(/\D/g, '').slice(0, 4); if (!code || (code !== R.code && ex.keys[code])) { toast(code ? 'Mã đề này đã có' : 'Mã đề chỉ gồm chữ số'); return; }
    ex.keys[code] = ex.keys[R.code]; if (code !== R.code) delete ex.keys[R.code]; G.save(); go(`#/key/${ex.id}/${code}`);
  };
  A.delKey = async () => {
    const ex = G.getExam(R.id); closeSheet();
    if (!(await confirmBox({ title: 'Xoá mã đề ' + esc(R.code) + '?', msg: 'Đáp án của mã đề này sẽ bị xoá. Điểm các bài thuộc mã đề này sẽ về trống cho đến khi nhập lại.', ok: 'Xoá', danger: true }))) return;
    delete ex.keys[R.code]; G.save(); go(`#/e/${ex.id}/key`);
  };
  /* chấm bài */
  A.pickCam = () => { fileMode = 'res'; $('#fileCam').click(); };
  A.pickLib = () => { fileMode = 'res'; $('#fileLib').click(); };
  A.shutter = () => shoot();
  A.scanClose = () => { stopCam(); go('#/e/' + SC.ex.id + '/scan'); };
  A.modeAuto = () => { SC.auto = true; G.DB.settings.auto = true; G.save(); $('#mAuto').className = 'on'; $('#mMan').className = ''; };
  A.modeMan = () => { SC.auto = false; G.DB.settings.auto = false; G.save(); $('#mAuto').className = ''; $('#mMan').className = 'on'; };
  /* kết quả */
  A.filt = (el) => { resFilter = el.dataset.v; render(true); };
  A.sortToggle = () => { resSort = resSort === 'sbd' ? 'time' : 'sbd'; render(true); };
  A.exportX = async () => {
    const ex = G.getExam(R.id);
    const blob = makeXlsx(G.exportSheets(ex, resSort));
    const safe = ex.name.replace(/[\\/:*?"<>|]+/g, '').trim().replace(/\s+/g, '_') || 'bang-diem';
    await saveFile('Bang_diem_' + safe + '.xlsx', blob);
  };
  A.delAllRes = async () => {
    const ex = G.getExam(R.id);
    if (!(await confirmBox({ title: 'Xoá toàn bộ bài đã chấm?', msg: `${ex.results.length} bài đã chấm (kể cả ảnh quét) sẽ bị xoá. Đáp án và danh sách lớp được giữ lại.`, ok: 'Xoá hết', danger: true }))) return;
    ex.results.forEach(r => IDB.del(r.id)); ex.results = []; G.save(); render(true);
  };
  /* lớp */
  A.importRoster = () => {
    openSheet(`<h2>Nhập danh sách lớp</h2>
      <button class="btn primary block" data-act="rosterFile">Chọn tệp Excel / CSV</button>
      <div class="hint" style="text-align:center">hoặc dán từ Excel (mỗi dòng: Số báo danh, Họ tên, Lớp)</div>
      <textarea id="rosterTxt" placeholder="00000001&#9;Nguyễn Văn A&#9;9A1"></textarea>
      <button class="btn block" data-act="rosterPaste" style="margin-top:10px">Nhập từ nội dung đã dán</button>`);
  };
  A.rosterFile = () => $('#fileRoster').click();
  function applyRoster(list) {
    const ex = G.getExam(R.id);
    if (!list.length) { toast('Không tìm thấy học sinh nào có cả số báo danh và họ tên', 5000); return; }
    const map = new Map(ex.roster.map(s => [s.sbd, s])); list.forEach(s => map.set(s.sbd, s));
    ex.roster = [...map.values()]; G.save(); closeSheet(); toast(`Đã nhập ${list.length} học sinh`); render(true);
  }
  A.rosterPaste = () => applyRoster(rosterFromRows(parseDelimited($('#rosterTxt').value || '')));
  A.clearRoster = async () => {
    if (!(await confirmBox({ title: 'Xoá danh sách lớp?', msg: 'Chỉ xoá danh sách học sinh, không ảnh hưởng bài đã chấm.', ok: 'Xoá', danger: true }))) return;
    G.getExam(R.id).roster = []; G.save(); render(true);
  };
  /* chi tiết bài */
  A.viewScan = () => { const ex = G.getExam(R.id); openViewer(ex, ex.results.find(r => r.id === R.rid)); };
  A.closeViewer = () => closeViewer();
  A.zoomV = (el) => { const c = $('#vc'); if (c) c.style.width = (+el.dataset.z * 100) + '%'; };
  A.confirmRes = () => { const ex = G.getExam(R.id); ex.results.find(r => r.id === R.rid).ok = true; G.save(); render(true); };
  A.delRes = async (el) => {
    const ex = G.getExam(R.id);
    if (!(await confirmBox({ title: 'Xoá bài này?', msg: 'Bài và ảnh quét sẽ bị xoá.', ok: 'Xoá', danger: true }))) return;
    ex.results = ex.results.filter(r => r.id !== el.dataset.id); IDB.del(el.dataset.id); G.save(); go('#/e/' + ex.id + '/res');
  };
  function setEdit(part, key, val, raw) {
    const ex = G.getExam(R.id), res = ex.results.find(r => r.id === R.rid);
    res.edits = res.edits || {}; res.edits[part] = res.edits[part] || {};
    if (val === raw) delete res.edits[part][key]; else res.edits[part][key] = val;
    res.ok = false; G.save(); closeSheet(); render(true);
  }
  function curRes() { const ex = G.getExam(R.id); return { ex, res: ex.results.find(r => r.id === R.rid) }; }
  A.pick1 = (el) => {
    const { ex, res } = curRes(), q = +el.dataset.q, g = G.grade(ex, res), p = g.p1[q];
    openSheet(`<h2>Câu ${q + 1}</h2><div class="sub">Máy đọc: <b>${esc(g.a.raw.p1[q] || 'bỏ trống')}</b>${p.k ? ' · Đáp án đúng: <b>' + esc(p.k) + '</b>' : ''}</div>
      <div class="pick">${['A', 'B', 'C', 'D'].map(o => `<button class="opt ${p.s === o ? 'on' : ''}" data-act="set1" data-q="${q}" data-v="${o}">${o}</button>`).join('')}</div>
      <button class="btn block" data-act="set1" data-q="${q}" data-v="">Bỏ trống</button>${p.ed ? `<button class="btn ghost block" data-act="set1" data-q="${q}" data-v="${esc(g.a.raw.p1[q])}">Hoàn tác về kết quả máy đọc</button>` : ''}`);
  };
  A.set1 = (el) => { const { ex, res } = curRes(), q = +el.dataset.q; setEdit('p1', q, el.dataset.v, G.answersOf(res).raw.p1[q]); };
  A.pick2 = (el) => {
    const { ex, res } = curRes(), q = +el.dataset.q, i = +el.dataset.i, g = G.grade(ex, res), it = g.p2[q].items[i], raw = g.a.raw.p2[q][i];
    openSheet(`<h2>Câu ${q + 1} — ý ${'abcd'[i]})</h2><div class="sub">Máy đọc: <b>${esc(dsLabel(raw))}</b>${it.k ? ' · Đáp án đúng: <b>' + dsLabel(it.k) + '</b>' : ''}</div>
      <div class="pick"><button class="opt ds d ${it.s === 'D' ? 'on' : ''}" data-act="set2" data-q="${q}" data-i="${i}" data-v="D">Đ</button><button class="opt ds s ${it.s === 'S' ? 'on' : ''}" data-act="set2" data-q="${q}" data-i="${i}" data-v="S">S</button></div>
      <button class="btn block" data-act="set2" data-q="${q}" data-i="${i}" data-v="">Bỏ trống</button>${it.ed ? `<button class="btn ghost block" data-act="set2" data-q="${q}" data-i="${i}" data-v="${raw}">Hoàn tác về kết quả máy đọc</button>` : ''}`);
  };
  A.set2 = (el) => { const { res } = curRes(), q = +el.dataset.q, i = +el.dataset.i; setEdit('p2', q + '.' + i, el.dataset.v, G.answersOf(res).raw.p2[q][i]); };
  A.pick3 = (el) => {
    const { ex, res } = curRes(), q = +el.dataset.q, g = G.grade(ex, res), p = g.p3[q], raw = g.a.raw.p3[q];
    openSheet(`<h2>Câu ${q + 1}</h2><div class="sub">Máy đọc: <b>${esc(raw || 'bỏ trống')}</b>${p.k ? ' · Đáp án đúng: <b>' + esc(p.k) + '</b>' : ''}</div>
      <label class="f" style="margin-top:12px"><span>Câu trả lời (tối đa 4 ký tự: chữ số, “-”, “,”)</span><input id="p3in" class="k3" style="max-width:none" maxlength="5" value="${esc(p.s)}" autocomplete="off"></label>
      <button class="btn primary block" data-act="set3" data-q="${q}">Lưu</button>${p.ed ? `<button class="btn ghost block" data-act="set3" data-q="${q}" data-raw="1">Hoàn tác về kết quả máy đọc</button>` : ''}`);
    setTimeout(() => { const i = $('#p3in'); i && i.focus(); }, 280);
  };
  A.set3 = (el) => { const { res } = curRes(), q = +el.dataset.q, raw = G.answersOf(res).raw.p3[q]; setEdit('p3', q, el.dataset.raw ? raw : G.cleanP3($('#p3in').value), raw); };
  /* cài đặt */
  A.backup = async () => { const d = new Date(), p = (n) => String(n).padStart(2, '0'); await saveFile(`cham-phieu-sao-luu-${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}.json`, new Blob([JSON.stringify(G.DB)], { type: 'application/json' })); };
  A.restore = () => $('#fileBackup').click();
  A.wipe = async () => {
    if (!(await confirmBox({ title: 'Xoá toàn bộ dữ liệu?', msg: 'Mọi bài kiểm tra, đáp án, danh sách lớp và kết quả sẽ bị xoá vĩnh viễn. Hãy sao lưu trước nếu cần.', ok: 'Xoá tất cả', danger: true }))) return;
    await IDB.clear(); G.replaceDB({ v: 1, exams: [], settings: G.DB.settings }); go('#/'); render(false);
  };

  document.addEventListener('click', (e) => {
    const g = e.target.closest('[data-go]'); if (g) { e.preventDefault(); go(g.dataset.go); return; }
    const el = e.target.closest('[data-act]'); if (!el) return;
    const f = A[el.dataset.act]; if (f) { e.preventDefault(); f(el, e); }
  });
  document.addEventListener('change', (e) => {
    const el = e.target.closest('[data-chg]'); if (!el) return;
    const k = el.dataset.chg;
    if (k === 'multi') { keyMulti = el.checked; return; }
    if (k === 'auto') { G.DB.settings.auto = el.checked; G.save(); return; }
    if (k === 'k3') { const v = G.cleanP3(el.value); G.getExam(R.id).keys[R.code].p3[+el.dataset.q] = v; el.value = v; G.save(); return; }
    if (R.name === 'result') {
      const { ex, res } = curRes(), a = G.answersOf(res); res.edits = res.edits || {};
      if (k === 'sbd') { const v = el.value.replace(/\D/g, '').slice(0, 8); if (v === a.rawSbd) delete res.edits.sbd; else res.edits.sbd = v; }
      if (k === 'made') { const v = el.value.replace(/\D/g, '').slice(0, 4); if (v === a.rawMade) delete res.edits.made; else res.edits.made = v; }
      if (k === 'name') res.name = el.value.trim();
      res.ok = false; G.save(); render(true);
    }
  });
  document.addEventListener('input', (e) => {
    const el = e.target.closest('[data-inp]'); if (!el) return;
    if (el.dataset.inp === 'thr') { const v = +el.value; $('#thrV').textContent = v + '%'; G.DB.settings.thr = v / 100; G.save(); }
  });
  const onPick = (e) => {
    const files = Array.from(e.target.files || []); e.target.value = ''; if (!files.length) return;
    const ex = G.getExam(R.id); if (!ex) return;
    if (fileMode === 'key') { fileMode = 'res'; handleKeyScan(ex, files[0]); } else handleFiles(ex, files);
  };
  $('#fileCam').addEventListener('change', onPick);
  $('#fileLib').addEventListener('change', (e) => { if (R.name === 'scan') { stopCam(); } onPick(e); });
  $('#fileRoster').addEventListener('change', async (e) => {
    const f = e.target.files[0]; e.target.value = ''; if (!f) return;
    try {
      const rows = /\.xlsx$/i.test(f.name) ? await readXlsxRows(f) : parseDelimited(await f.text());
      applyRoster(rosterFromRows(rows));
    } catch (err) { toast('Không đọc được tệp: ' + (err.message || err), 6000); }
  });
  $('#fileBackup').addEventListener('change', async (e) => {
    const f = e.target.files[0]; e.target.value = ''; if (!f) return;
    try {
      const j = JSON.parse(await f.text()); if (!j || !Array.isArray(j.exams)) throw new Error('Tệp không đúng định dạng');
      if (!(await confirmBox({ title: 'Khôi phục dữ liệu?', msg: `Sẽ thay toàn bộ dữ liệu hiện tại bằng ${j.exams.length} bài kiểm tra trong tệp (ảnh phiếu đã quét không được khôi phục).`, ok: 'Khôi phục', danger: true }))) return;
      G.replaceDB(j); go('#/'); render(false); toast('Đã khôi phục');
    } catch (err) { toast('Không khôi phục được: ' + err.message, 5000); }
  });

  /* ================= Khởi động ================= */
  render(false);
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => { });
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js').catch(() => { });
  window.APP = { G, handleFiles, scanImage, render, go, getR: () => R };
})();
