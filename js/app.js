/**
 * ============================================================================
 * E-VOTING OSIS — APLIKASI FRONTEND UTAMA (STUDENT RESULT DASHBOARD)
 * ============================================================================
 */
(function () {
  const $ = s => document.querySelector(s);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const COL = ['#2F6BFF', '#16A34A', '#6D4AFF', '#F59E0B', '#EF4444', '#0EA5E9'];
  const gen = () => Array.from({ length: 6 }, () => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[Math.random() * 32 | 0]).join('');
  const cnt = a => a.reduce((o, s) => (o[s.kandidat_id] = (o[s.kandidat_id] || 0) + 1, o), {});
  const grpKelas = a => a.reduce((o, p) => {
    const k = (p.kelas || '').trim() || '-';
    o[k] = o[k] || [0, 0];
    o[k][1]++;
    if (p.sudah_memilih) o[k][0]++;
    return o;
  }, {});
  const EMPTY = '<p class="em">Belum ada data</p>';
  let HC = {};

  // ==========================================================================
  // 1. ADAPTOR DATA KE MESIN TURBO2 (Q & T + _SESUDAH)
  // ==========================================================================
  const Store = {
    bootPublic: () => Q('boot.public', {}),
    cfg: () => Q('cfg.get', {}),
    kand: () => Q('kand.list', {}),
    pub: () => Q('hasil.pub', {}),
    load: () => Q('admin.load', {}),

    voterLogin: tk => T('voter.login', { token: tk }),
    vote: (kid) => T('voter.vote', { kandidat_id: kid }, {
      useVoterToken: true,
      sesudah: [['hasil.pub', {}]]
    }),
    auth: (u, p) => T('auth.login', { username: u, password: p }, {
      sesudah: [['admin.load', {}]]
    }),
    setCfg: p => T('cfg.set', p, {
      sesudah: [['cfg.get', {}], ['admin.load', {}], ['boot.public', {}]]
    }),
    saveK: o => T('kand.save', o, {
      sesudah: [['kand.list', {}], ['admin.load', {}], ['boot.public', {}]]
    }),
    delK: id => T('kand.del', { id }, {
      sesudah: [['kand.list', {}], ['admin.load', {}], ['boot.public', {}]]
    }),
    saveP: o => T('pem.save', o, {
      sesudah: [['admin.load', {}]]
    }),
    delP: id => T('pem.del', { id }, {
      sesudah: [['admin.load', {}]]
    }),
    impor: rows => T('pem.impor', { rows }, {
      sesudah: [['admin.load', {}], ['hasil.pub', {}]]
    }),
    aktif: (ids, aktif) => T('pem.aktif', { ids, aktif }, {
      sesudah: [['admin.load', {}]]
    }),
    reset: () => T('suara.reset', {}, {
      sesudah: [['admin.load', {}], ['hasil.pub', {}], ['boot.public', {}]]
    }),
    cacheClear: () => T('admin.cacheClear', {}, {
      sesudah: [['admin.load', {}], ['boot.public', {}]]
    }),
    updateKeamanan: p => T('admin.keamanan', p),
    migrasiPindai: sourceId => Q('migrasi.pindai', { sourceId }, { paksa: true }),
    migrasiEksekusi: sourceId => T('migrasi.eksekusi', { sourceId }, {
      sesudah: [['admin.load', {}], ['boot.public', {}], ['hasil.pub', {}]]
    })
  };

  // ==========================================================================
  // 2. VISUALISASI GRAFIK & DASHBOARD HASIL (SVG & CSS MURNI)
  // ==========================================================================
  const pas = k => k.nama_wakil ? `${k.nama} & ${k.nama_wakil}` : k.nama;
  const fg = (u, nm, role, kl) => `<figure class="fg"><div class="f34">${u ? `<img src="${esc(u)}" alt="">` : `<span>${esc((nm || '?').trim().charAt(0).toUpperCase())}</span>`}</div><figcaption><b>${esc(nm || '-')}</b><small>${role}</small>${kl ? `<small>${esc(kl)}</small>` : ''}</figcaption></figure>`;
  const pf = k => `<div class="pp">${fg(k.foto_url, k.nama, 'Ketua', k.kelas)}${k.nama_wakil ? fg(k.foto_wakil, k.nama_wakil, 'Wakil Ketua', k.kelas_wakil) : ''}</div>`;
  const mini = (u, c, t) => `<div class="f34">${u ? `<img src="${esc(u)}" alt="">` : `<span style="background:${c}">${esc(t)}</span>`}</div>`;
  const thm = (k, c) => `<div class="pp s">${mini(k.foto_url, c, k.nomor_urut)}${k.nama_wakil ? mini(k.foto_wakil, c, k.nomor_urut) : ''}</div>`;

  const dn = (it, tot, big, sm) => {
    let o = 25;
    return `<svg viewBox="0 0 42 42" class="dn"><circle cx="21" cy="21" r="15.915" fill="none" stroke="#EEF0FA" stroke-width="5.5"/>` +
      it.map(x => {
        const p = tot ? x.v / tot * 100 : 0;
        const s = `<circle cx="21" cy="21" r="15.915" fill="none" stroke="${x.c}" stroke-width="5.5" stroke-dasharray="${p} ${100 - p}" stroke-dashoffset="${o}"/>`;
        o -= p;
        return s;
      }).join('') +
      `<text x="21" y="21.8" text-anchor="middle" font-size="6.4" font-weight="800" fill="#14204F">${big}</text><text x="21" y="26.4" text-anchor="middle" font-size="2.3" font-weight="700" fill="#8A93AD">${sm}</text></svg>`;
  };

  function res(kand, c, total, sudah, x) {
    total = Number(total) || 0;
    sudah = Number(sudah) || 0;
    const it = kand.map((k, i) => ({ k, v: c[k.id] || 0, c: COL[i % COL.length] }));
    const tot = it.reduce((s, i) => s + i.v, 0);
    const pc = total ? Math.round(sudah / total * 100) : 0;
    const bl = Math.max(0, total - sudah);
    const rk = [...it].sort((a, b) => b.v - a.v);
    const pr = v => tot ? Math.round(v / tot * 100) : 0;
    const ex = x ? extra(x) : null;

    const st = [
      ['👥', 'Total Pemilih', total, `${bl} belum memilih`, 'a1'],
      ['✅', 'Sudah Memilih', sudah, `${pc}% partisipasi`, 'a2'],
      ['🗳️', 'Suara Masuk', tot, `${it.length} paslon terdaftar`, 'a3'],
      ['⏳', 'Belum Memilih', bl, `${100 - pc}% tersisa`, 'a4'],
      ['📈', 'Partisipasi', `${pc}%`, `${sudah} dari ${total} siswa`, 'a5']
    ];
    const part = [{ v: sudah, c: '#16A34A' }, { v: bl, c: '#F59E0B' }];

    return `
      <div class="stg">
        ${st.map(([i, t, v, s, k]) => `
          <div class="stc ${k}">
            <div class="si">${i}</div>
            <div><small>${t}</small><b>${v}</b><span>${s}</span></div>
          </div>
        `).join('')}
      </div>

      <div class="g3">
        <div class="g p">
          <h3 class="ct">Ringkasan Hasil</h3>
          ${it.length ? `
            <div class="dg">
              ${dn(it, tot, tot, 'SUARA')}
              <div style="flex:1;min-width:130px">
                ${it.map(i => `
                  <div class="lgd"><i style="background:${i.c}"></i><span>${esc(pas(i.k))}</span></div>
                  <small class="ls"><b>${i.v}</b> suara (${pr(i.v)}%)</small>
                `).join('')}
              </div>
            </div>
          ` : EMPTY}
        </div>

        <div class="g p">
          <h3 class="ct">Perolehan Suara per Paslon</h3>
          ${it.length ? `
            <div class="vb">
              <div class="yl">${[100, 75, 50, 25, 0].map(v => `<span>${v}%</span>`).join('')}</div>
              <div class="bars">
                ${it.map(i => `
                  <div class="col">
                    <i style="height:${pr(i.v)}%;background:${i.c}"><em>${pr(i.v)}%</em></i>
                    <small>No. ${esc(i.k.nomor_urut)}</small>
                  </div>
                `).join('')}
              </div>
            </div>
          ` : EMPTY}
        </div>

        <div class="g p">
          <h3 class="ct">🏆 Peringkat Paslon</h3>
          ${rk.length ? rk.map((i, r) => `
            <div class="rl">
              <span class="rn r${r}">${r + 1}</span>
              ${thm(i.k, i.c)}
              <b>${esc(pas(i.k))}</b>
              <em>${pr(i.v)}%</em>
            </div>
          `).join('') : EMPTY}
        </div>
      </div>

      ${ex ? `
        <div class="g p" style="margin-bottom:20px">
          <div class="kls-hd">
            <h3 class="ct">📊 Grafik Partisipasi Pemilih per Kelas</h3>
            <div class="kls-leg">
              <span><i style="background:#16A34A"></i>Sudah Memilih</span>
              <span><i style="background:#FFF4D6;border:1px solid #FDE68A"></i>Belum Memilih</span>
            </div>
          </div>
          ${ex[0]}
        </div>
      ` : ''}

      <div class="g4">
        <div>
          <div class="g p" style="margin-bottom:18px">
            <h3 class="ct">Rekapitulasi Perolehan Suara</h3>
            <div class="ov">
              <table class="tn">
                <thead><tr><th>Pasangan Calon</th><th>Perolehan Suara</th><th>Persentase</th></tr></thead>
                <tbody>
                  ${rk.length ? rk.map(i => `
                    <tr>
                      <td>No. ${esc(i.k.nomor_urut)} — ${esc(pas(i.k))}</td>
                      <td>${i.v}</td>
                      <td><div class="pgb"><i><s style="width:${pr(i.v)}%"></s></i><b>${pr(i.v)}%</b></div></td>
                    </tr>
                  `).join('') : '<tr><td colspan="3" class="em">Belum ada data kandidat</td></tr>'}
                </tbody>
              </table>
            </div>
          </div>
          ${ex ? `<div class="g p"><h3 class="ct">Tabel Partisipasi Pemilih per Kelas</h3>${ex[1]}</div>` : ''}
        </div>

        <div>
          <div class="g p" style="margin-bottom:18px">
            <h3 class="ct">Partisipasi Keseluruhan</h3>
            <div class="dg" style="justify-content:center">
              ${dn(part, total, `${pc}%`, 'PARTISIPASI')}
              <div>
                <div class="lgd" style="margin-bottom:8px"><i style="background:#16A34A"></i><span>Sudah memilih: <b>${sudah}</b></span></div>
                <div class="lgd"><i style="background:#F59E0B"></i><span>Belum memilih: <b>${bl}</b></span></div>
              </div>
            </div>
          </div>

          <div class="mt">
            <div>
              <b>Terus semangat berpartisipasi!</b>
              <p>Setiap suara sangat berharga untuk menentukan pemimpin OSIS terbaik di sekolah kita.</p>
              <em>★★★★★</em>
            </div>
            <div class="mi">🎓</div>
          </div>
        </div>
      </div>

      ${ex && ex[2] ? `<div class="g p"><h3 class="ct">Statistik Suara Masuk per Jam</h3>${ex[2]}</div>` : ''}
    `;
  }

  function extra({ suara, pem, kelas }) {
    const h = {}, kl = kelas && typeof kelas === 'object' ? { ...kelas } : {};
    if (Array.isArray(suara)) {
      suara.forEach(s => {
        const k = new Date(s.created_at).getHours();
        if (!isNaN(k)) h[k] = (h[k] || 0) + 1;
      });
    }
    if (!kelas && Array.isArray(pem)) Object.assign(kl, grpKelas(pem));
    const hk = Object.keys(h).sort((a, b) => a - b);
    const hm = Math.max(1, ...Object.values(h));
    const kk = Object.entries(kl)
      .filter(([, val]) => Array.isArray(val) && val.length >= 2)
      .sort((a, b) => a[0].localeCompare(b[0], 'id', { numeric: true }));

    return [
      kk.length ? `
        <div class="kls-wrap">
          <div class="yl">${[100, 75, 50, 25, 0].map(v => `<span>${v}%</span>`).join('')}</div>
          <div class="kls-scroll">
            <div class="kls-bars">
              ${kk.map(([k, [a, b]]) => {
                const sdh = Number(a) || 0, tot = Number(b) || 0;
                const p = tot ? Math.round(sdh / tot * 100) : 0;
                return `
                  <div class="kls-col">
                    <div class="kls-top"><b>${p}%</b><small>${sdh}/${tot}</small></div>
                    <div class="kls-track"><i class="kls-fill" style="height:${p}%"></i></div>
                    <span class="kls-lbl">${esc(k)}</span>
                  </div>
                `;
              }).join('')}
            </div>
          </div>
        </div>
      ` : EMPTY,
      kk.length ? `
        <div class="ov">
          <table class="tn">
            <thead><tr><th>Kelas</th><th>Total Pemilih</th><th>Sudah Memilih</th><th>Belum Memilih</th><th>Tingkat Partisipasi</th></tr></thead>
            <tbody>
              ${kk.map(([k, [a, b]]) => {
                const sdh = Number(a) || 0, tot = Number(b) || 0;
                const p = tot ? Math.round(sdh / tot * 100) : 0;
                return `<tr><td>${esc(k)}</td><td>${tot}</td><td>${sdh}</td><td>${Math.max(0, tot - sdh)}</td><td><div class="pgb"><i><s style="width:${p}%"></s></i><b>${p}%</b></div></td></tr>`;
              }).join('')}
            </tbody>
          </table>
        </div>
      ` : EMPTY,
      Array.isArray(suara) ? (hk.length ? `
        <div class="cl">
          ${hk.map(k => `<div><b>${h[k]}</b><i style="height:${Math.max(6, h[k] / hm * 115)}px"></i><small>${String(k).padStart(2, '0')}:00</small></div>`).join('')}
        </div>
      ` : EMPTY) : null
    ];
  }

  // ==========================================================================
  // 3. STATE NAVIGASI, SHELL & INSTANT ROUTER
  // ==========================================================================
  const savedAdmin = (() => { try { return JSON.parse(sessionStorage.getItem('ev_admin_user') || 'null'); } catch (e) { return null; } })();
  const S = {
    v: 'home',
    sub: 'dash',
    cfg: {},
    kand: [],
    data: { pem: [], suara: [] },
    voter: null,
    admin: API.token ? savedAdmin : null,
    sel: null,
    q: '',
    pk: new Set(),
    migResult: null
  };
  const A = window.A = {};

  const NP = [
    ['home', '🏠', 'Beranda', 'MENU UTAMA'],
    ['pilih', '🗳️', 'Bilik Suara', 'MENU UTAMA'],
    ['hasil', '📊', 'Hasil Publik', 'MENU UTAMA'],
    ['admin', '🔐', 'Panel Admin', 'SISTEM']
  ];
  const NA = [
    ['dash', '📈', 'Overview', 'DASHBOARD'],
    ['kand', '👤', 'Kandidat', 'MANAJEMEN'],
    ['pem', '👥', 'Pemilih', 'MANAJEMEN'],
    ['rekap', '📋', 'Laporan', 'MANAJEMEN'],
    ['set', '⚙️', 'Pengaturan', 'SISTEM']
  ];
  const TT = {
    home: ['Beranda', 'Sistem Pemilihan Ketua & Wakil Ketua OSIS Digital'],
    pilih: ['Bilik Suara', 'Masukkan token pemilih untuk memberikan hak suara'],
    hasil: ['Hasil Pemilihan', 'Perolehan suara & statistik partisipasi secara langsung'],
    admin: ['Masuk Admin', 'Autentikasi panitia pemilihan OSIS'],
    dash: ['Overview', 'Ringkasan performa & perolehan suara real-time'],
    kand: ['Data Kandidat', 'Kelola daftar pasangan calon ketua & wakil ketua OSIS'],
    pem: ['Data Pemilih', 'Kelola daftar pemilih tetap, token akses & status'],
    rekap: ['Laporan & Ekspor', 'Unduh berita acara PDF dan data rekapitulasi CSV'],
    set: ['Pengaturan & Migrasi', 'Konfigurasi sekolah, keamanan & migrasi database']
  };

  const lgo = () => S.cfg.logo
    ? `<div class="lgi lo"><img src="${esc(S.cfg.logo)}" alt=""></div>`
    : `<div class="lgi">${esc((S.cfg.nama_sekolah || 'S').trim().charAt(0).toUpperCase())}</div>`;

  function hero() {
    const [t, s] = TT[S.admin ? S.sub : S.v] || ['Dashboard', ''];
    const sk = esc(S.cfg.nama_sekolah || 'Nama Sekolah');
    $('#ph').innerHTML = `
      <div>
        <div class="mbr">${lgo()}<span>${sk}</span></div>
        <div class="ph-title"><h1>${t}</h1><p>${s}</p></div>
        <div class="pill-box clk m"><small class="ck-d"></small><b class="ck-t"></b></div>
      </div>
      <div class="rg">
        <div class="pill-box"><div><small class="ck-d">Tanggal</small><b class="ck-t">--:--:--</b></div></div>
        <div class="uc">
          <div>
            <b>${esc(S.admin ? (S.admin.nama || 'Panitia (Admin)') : S.voter ? S.voter.nama : 'Pengunjung')}</b>
            <small>${sk}</small>
          </div>
          ${lgo()}
        </div>
      </div>
    `;
    tick();
  }

  const toast = (m, e) => {
    const t = $('#ts');
    t.innerHTML = `<div class="g ${e ? 'er' : ''}">${esc(m)}</div>`;
    t.style.display = 'block';
    clearTimeout(toast.t);
    toast.t = setTimeout(() => t.style.display = 'none', 3000);
  };
  const run = f => f().catch(e => toast(e.message || String(e), 1));
  const conf = () => {
    for (let i = 0; i < 40; i++) {
      const e = document.createElement('i');
      e.className = 'cf';
      e.textContent = ['🎉', '✨', '🎊', '⭐'][i % 4];
      e.style.cssText = `left:${Math.random() * 100}%;animation-delay:${Math.random() * 0.6}s`;
      $('#app').appendChild(e);
      setTimeout(() => e.remove(), 2800);
    }
  };

  A.modal = h => { $('#md').innerHTML = `<div class="g p mb">${h}</div>`; $('#md').style.display = 'flex'; };
  A.close = () => { $('#md').style.display = 'none'; };
  A.ask = (m, cb, w) => {
    A._cb = cb; A._w = w;
    A.modal(`<h3>Konfirmasi</h3><p>${m}</p>${w ? `<br><input id="aw" class="in" placeholder="Ketik ${w} untuk melanjutkan">` : ''}<br><div class="ac"><button class="bt sm o" onclick="A.close()">Batal</button><button class="bt sm r" onclick="A.ok()">Lanjutkan</button></div>`);
  };
  A.ok = () => {
    if (A._w && $('#aw').value !== A._w) return toast('Kata konfirmasi belum sesuai', 1);
    A.close(); A._cb();
  };

  const bk = () => (S.cfg.nama_sekolah || '') + '|' + (S.cfg.logo || '').length + (S.cfg.logo || '').slice(-12);
  function nav() {
    const a = !!S.admin, it = a ? NA : NP, c = a ? S.sub : S.v, sk = (a ? 'a' : 'p') + bk();
    if (S.nk !== sk) {
      S.nk = sk;
      const item = ([k, i, t]) => `<div class="ni" data-k="${k}" onclick="A.go('${k}')"><span>${i}</span><b>${t}</b></div>`;
      const out = a ? '<div class="ni" onclick="A.logout()"><span>🚪</span><b>Keluar</b></div>' : '';
      let g = '', m = '';
      it.forEach(x => {
        if (x[3] != g) { g = x[3]; m += `<div class="gl">${g}</div>`; }
        m += item(x);
      });
      $('#sb').innerHTML = `
        <div class="lg">${lgo()}<div><b>${esc(S.cfg.nama_sekolah || 'Nama Sekolah')}</b><small>E-VOTING OSIS</small></div></div>
        ${m}${out}
        <div class="qt"><i>🏆</i><p>“Satu suara menentukan masa depan sekolah kita. Gunakan hak pilihmu dengan bijak!”</p></div>
      `;
      $('#bn').innerHTML = it.map(item).join('') + out;
    }
    document.querySelectorAll('.ni[data-k]').forEach(e => e.classList.toggle('on', e.dataset.k == c));
    hero();
  }

  let tk = 0, pbT, last = '';
  const prog = on => {
    const b = $('#pb');
    if (!b) return;
    clearTimeout(pbT);
    if (on) pbT = setTimeout(() => { b.style.opacity = 1; b.style.width = '78%'; }, 90);
    else {
      b.style.width = '100%';
      pbT = setTimeout(() => { b.style.opacity = 0; setTimeout(() => b.style.width = '0', 250); }, 150);
    }
  };
  const rk = () => S.admin ? 'a' + S.sub : 'p' + S.v + (S.v == 'pilih' ? (S.voter ? (S.voter.sudah_memilih ? 'd' : 'v') : '') : '');
  const typing = () => {
    const a = document.activeElement;
    return a && $('#vw').contains(a) && /^(INPUT|TEXTAREA)$/.test(a.tagName) && a.type != 'checkbox' && a.type != 'file';
  };

  function paint(h, an) {
    const F = $('#fs'), fs = h.startsWith('<!--FS-->');
    F.style.display = fs ? 'flex' : 'none';
    F.classList.toggle('has-pv', fs && API.isDemo);
    if (fs) {
      F.innerHTML = h;
      last = h;
      tick();
      if (S.sel && S.kand.some(k => k.id == S.sel)) A.pick(S.sel);
      return;
    }
    F.innerHTML = '';
    if (an) ['#vw', '#ph'].forEach(s => {
      const e = $(s);
      e.classList.remove('an');
      void e.offsetWidth;
      e.classList.add('an');
      setTimeout(() => e.classList.remove('an'), 500);
    });
    $('#vw').innerHTML = h;
    last = h;
    tick();
  }

  async function prefetch() {
    if (S.admin) {
      Data.prefetch([['admin.load', {}]]);
      for (const k of NA.map(x => x[0])) {
        const key = 'a' + k;
        if (!HC[key]) { try { HC[key] = await VA[k](); } catch (e) {} }
      }
    } else {
      Data.prefetch([['boot.public', {}], ['hasil.pub', {}]]);
      for (const k of ['home', 'hasil']) {
        const key = 'p' + k;
        if (!HC[key]) { try { HC[key] = await VP[k](); } catch (e) {} }
      }
    }
  }

  // Prefetch berbasis niat (kursor mendekat / sentuhan jari pada menu)
  ['mouseover', 'touchstart'].forEach(ev => {
    document.addEventListener(ev, e => {
      const ni = e.target.closest && e.target.closest('.ni[data-k]');
      if (!ni) return;
      const k = ni.dataset.k;
      if (S.admin) Data.prefetch([['admin.load', {}]], true);
      else if (k === 'hasil') Data.prefetch([['hasil.pub', {}], ['kand.list', {}]], true);
      else if (k === 'home') Data.prefetch([['boot.public', {}]], true);
    }, { passive: true });
  });

  const stamp = () => {
    const l = $('#lu');
    if (l) {
      const msInfo = API.lastMs ? ` (${API.lastMs} ms)` : '';
      l.textContent = 'Diperbarui ' + new Date().toLocaleTimeString('id-ID', { hour12: false }).replace(/\./g, ':') + msInfo;
    }
  };

  async function view(nv) {
    const my = ++tk, key = rk();
    nav();
    let shown = 0;
    if (nv && HC[key]) { paint(HC[key], 1); shown = 1; }
    try {
      const h = await (S.admin ? VA[S.sub] : VP[S.v])();
      if (my !== tk) return;
      HC[key] = h;
      if (!(shown && (h === last || typing()))) paint(h, nv && !shown);
      stamp();
      if (!S.admin && S.v == 'pilih' && S.voter && S.voter.sudah_memilih && !A._ci) A.cd(10);
      nav();
      const pk = S.admin ? 'a' : 'p';
      if (S.pfd !== pk) { S.pfd = pk; setTimeout(prefetch, 250); }
    } catch (e) {
      if (my === tk) paint(`<div class="g p"><h3>Terjadi Kesalahan</h3><p>${esc(e.message || e)}</p></div>`);
    }
  }

  window.AppHook = {
    prog,
    segarkanDiam: () => { HC = {}; view(0); },
    onAuthExpired: msg => {
      API.setAdminToken('');
      sessionStorage.removeItem('ev_admin_user');
      S.admin = null;
      S.v = 'admin';
      HC = {};
      toast(msg || 'Sesi berakhir. Silakan login kembali.', 1);
      view(1);
    }
  };

  A.go = k => { clearInterval(A._ci); A._ci = 0; S.admin ? S.sub = k : S.v = k; S.q = ''; S.pk.clear(); S.sel = null; view(1); };

  const lf = t => {
    const v = t == 'v', f = v ? 'vlogin' : 'alogin';
    return `
      <div class="g p lf">
        <div class="ic">${v ? '🗳️' : '🔐'}</div>
        <h2>${v ? 'Masuk Bilik Suara' : 'Login Panitia (Admin)'}</h2>
        <p>${v ? 'Masukkan kode token unik dari panitia untuk memulai pemilihan.' : 'Masuk menggunakan username/email dan password admin.'}</p><br>
        ${v
          ? `<input id="tk" class="in" style="text-align:center;font-size:20px;font-weight:800;letter-spacing:.2em;text-transform:uppercase" placeholder="TOKEN" autocomplete="off" onkeydown="if(event.key==='Enter')A.vlogin()">`
          : `<input id="em" class="in" placeholder="Username / Email admin"><br><br><input id="pw" type="password" class="in" placeholder="Password" onkeydown="if(event.key==='Enter')A.alogin()">`
        }
        <br><br>
        <button class="bt" style="width:100%" onclick="A.${f}()">Masuk Sekarang</button>
        ${API.isDemo ? `<br><br><button class="bt sm o" style="width:100%" onclick="A.${f}(${v ? "'ABC123'" : "'admin@demo','demo'"})">⚡ Quick Login ${v ? 'Pemilih' : 'Admin'} (Mode Demo)</button>` : ''}
      </div>
    `;
  };

  // ==========================================================================
  // 4. HALAMAN PUBLIK & HALAMAN ADMIN
  // ==========================================================================
  const VP = {
    home: async () => {
      const b = await Store.bootPublic();
      const c = S.cfg = b.cfg || await Store.cfg();
      return `
        <section class="hero g">
          <span class="bd ${c.voting_aktif ? 'ok' : 'no'}">● ${c.voting_aktif ? 'Pemilihan Sedang Dibuka' : 'Pemilihan Ditutup'}</span>
          <h1 style="margin-top:14px;font-size:28px">${esc(c.judul)}</h1>
          <p style="max-width:560px;margin:8px auto 0">Gunakan hak pilih Anda secara langsung, umum, bebas, rahasia, jujur, dan adil. Satu token hanya berlaku untuk satu kali pemilihan.</p>
        </section>
        <div class="gr">
          <div class="g p hv" onclick="A.go('pilih')">
            <div class="ic">🗳️</div>
            <h3>Masuk Bilik Suara</h3>
            <p>Gunakan token yang dibagikan panitia untuk memilih pasangan calon pilihan Anda.</p>
          </div>
          <div class="g p hv" onclick="A.go('hasil')">
            <div class="ic">📊</div>
            <h3>Pantau Hasil Real-Time</h3>
            <p>Lihat grafik perolehan suara serta tingkat partisipasi pemilih secara transparan.</p>
          </div>
        </div>
      `;
    },
    pilih: async () => {
      const v = S.voter;
      if (!v) return lf('v');
      const c = S.cfg;
      const out = '<button class="bt sm o" onclick="A.vout()">Keluar</button>';
      if (v.sudah_memilih) return `<div class="g p lf"><div class="ic">🎉</div><h2>Terima kasih, ${esc(v.nama)}!</h2><p>Suara Anda telah tercatat secara anonim dan tidak dapat diubah.</p><p class="em">Otomatis keluar dalam <b id="cd">10</b> detik</p>${out}</div>`;
      if (!c.voting_aktif) return `<div class="g p lf"><div class="ic">⛔</div><h2>Voting Ditutup</h2><p>Sesi pemilihan belum dibuka atau telah berakhir.</p><br>${out}</div>`;
      const N = S.kand.length;
      if (!N) return `<div class="g p lf"><div class="ic">🗳️</div><h2>Belum Ada Paslon</h2><p>Hubungi panitia pemilihan untuk informasi lebih lanjut.</p><br>${out}</div>`;
      return '<!--FS-->' + `
        <div class="vh">
          <div class="vl">${lgo()}<div><b>${esc(c.nama_sekolah || 'Nama Sekolah')}</b><small>${esc(c.judul)}</small></div></div>
          <div class="vt"><h1>Pilih Pasangan Calon Anda</h1><p>Halo, ${esc(v.nama)}. Ketuk kartu paslon pilihan Anda, lalu klik Kirim Suara.</p></div>
          <div class="vr"><div class="pill-box"><div><small class="ck-d">Tanggal</small><b class="ck-t"></b></div></div><button class="bt sm o" title="Layar penuh" onclick="A.fsc()">⛶</button><button class="bt sm o" onclick="A.vout()">Keluar</button></div>
        </div>
        <div class="vg${N > 4 ? ' sc' : ''}" style="--n:${N}">
          ${S.kand.map(k => `
            <div class="vc" data-id="${k.id}" onclick="A.pick(${k.id})">
              <div class="vc-top"><span class="vn">Paslon No. ${esc(k.nomor_urut)}</span><span class="vk">○ Pilih</span></div>
              <div class="vp">${fg(k.foto_url, k.nama, 'Ketua', k.kelas)}${k.nama_wakil ? fg(k.foto_wakil, k.nama_wakil, 'Wakil Ketua', k.kelas_wakil) : ''}</div>
              <p class="vv">${esc(k.visi)}</p>
              <button class="bt sm o" onclick="event.stopPropagation();A.vm(${k.id})">Lihat Visi & Misi</button>
            </div>
          `).join('')}
        </div>
        <div class="vf"><span id="vs">Belum ada paslon yang dipilih</span><button id="vb" class="bt" disabled onclick="A.confirm()">Kirim Suara</button></div>
      `;
    },
    hasil: async () => {
      const [k, h] = await Promise.all([Store.kand(), Store.pub()]);
      S.kand = k;
      if (!h || h.locked) return `<div class="g p lf"><div class="ic">🔒</div><h2>Hasil Masih Dikunci</h2><p>Perolehan suara sementara disembunyikan oleh panitia hingga waktu pengumuman tiba.</p></div>`;
      return res(k, h.hasil || {}, h.total, h.sudah, h.kelas ? { kelas: h.kelas } : null);
    },
    admin: async () => lf('a')
  };

  const rows = () => {
    const q = S.q.toLowerCase();
    const l = S.data.pem.filter(p => (String(p.nis) + p.nama + p.kelas).toLowerCase().includes(q));
    return l.length ? l.map(p => `
      <tr>
        <td><input type="checkbox" ${S.pk.has(p.id) ? 'checked' : ''} onchange="A.tick(${p.id},this.checked)"></td>
        <td>${esc(p.nis)}</td>
        <td><b>${esc(p.nama)}</b><br><small>${esc(p.kelas)}</small></td>
        <td><code style="background:#EEF3FF;color:#2F6BFF;padding:3px 8px;border-radius:6px;font-weight:700">${esc(p.token)}</code></td>
        <td><span class="bd ${p.aktif ? 'ok' : 'no'}">${p.aktif ? 'Aktif' : 'Nonaktif'}</span> ${p.sudah_memilih ? '<span class="bd bl">Sudah memilih</span>' : ''}</td>
        <td>
          <div class="ac">
            <button class="bt sm ${p.aktif ? 'o' : ''}" onclick="A.tog(${p.id},${!p.aktif})">${p.aktif ? 'Nonaktifkan' : 'Aktifkan'}</button>
            <button class="bt sm o" title="Buat token baru" onclick="A.rpw(${p.id})">🔑</button>
            <button class="bt sm o" title="Edit pemilih" onclick="A.pform(${p.id})">✏️</button>
            <button class="bt sm o" title="Hapus pemilih" onclick="A.delP(${p.id})">🗑️</button>
          </div>
        </td>
      </tr>
    `).join('') : '<tr><td colspan="6" class="em">Belum ada data pemilih. Silakan tambah atau impor data siswa.</td></tr>';
  };

  const VA = {
    dash: async () => {
      const d = await Store.load();
      S.cfg = d.cfg || S.cfg;
      S.kand = d.kand || [];
      S.data = { pem: d.pem || [], suara: d.suara || [] };
      return `
        <div class="hd">
          <h2>Dashboard Hasil</h2>
          <div class="ac">
            <small id="lu"></small>
            <button class="bt sm o" onclick="A.refresh()"><span id="ri">🔄</span> Refresh</button>
            <button class="bt sm" onclick="A.pdf()">📄 Unduh Laporan PDF</button>
          </div>
        </div>
        ${res(S.kand, cnt(S.data.suara), S.data.pem.length, S.data.pem.filter(p => p.sudah_memilih).length, S.data)}
      `;
    },
    kand: async () => {
      const d = await Store.load();
      S.kand = d.kand || [];
      return `
        <div class="hd"><h2>Kandidat</h2><button class="bt sm" onclick="A.kform()">＋ Tambah Paslon</button></div>
        ${S.kand.length ? `<div class="gr kg">${S.kand.map(k => `
          <div class="g p">
            ${pf(k)}
            <div style="text-align:center;margin:12px 0 6px"><span class="bd bl">Paslon No. ${esc(k.nomor_urut)}</span></div>
            <p><b>Visi:</b> ${esc(k.visi)}</p>
            <p><b>Misi:</b> ${esc(k.misi)}</p><br>
            <div class="ac"><button class="bt sm o" onclick="A.kform(${k.id})">✏️ Edit</button><button class="bt sm o" onclick="A.delK(${k.id})">🗑️ Hapus</button></div>
          </div>
        `).join('')}</div>` : EMPTY}
      `;
    },
    pem: async () => {
      const d = await Store.load();
      S.data = { pem: d.pem || [], suara: d.suara || [] };
      return `
        <div class="hd">
          <h2>Data Pemilih</h2>
          <div class="ac"><button class="bt sm" onclick="A.pform()">＋ Tambah Pemilih</button><button class="bt sm o" onclick="A.impor()">⇪ Impor Excel / CSV</button></div>
        </div>
        <div class="g p">
          <div class="tb">
            <input class="in" placeholder="Cari NIS, nama siswa, atau kelas..." oninput="A.q(this.value)">
            <button class="bt sm" onclick="A.bulk(true)">Aktifkan Terpilih</button>
            <button class="bt sm o" onclick="A.bulk(false)">Nonaktifkan Terpilih</button>
            <button class="bt sm" onclick="A.aktifAll()">Aktifkan Semua</button>
            <button class="bt sm r" onclick="A.resetAll()">Reset Suara</button>
          </div>
          <div class="ov">
            <table class="adm">
              <thead><tr><th><input type="checkbox" onchange="A.tickAll(this.checked)"></th><th>NIS</th><th>Nama & Kelas</th><th>Token</th><th>Status</th><th>Aksi</th></tr></thead>
              <tbody id="tb">${rows()}</tbody>
            </table>
          </div>
        </div>
      `;
    },
    rekap: async () => {
      const d = await Store.load();
      S.kand = d.kand || [];
      S.data = { pem: d.pem || [], suara: d.suara || [] };
      const c = cnt(S.data.suara), tot = S.data.suara.length;
      return `
        <div class="hd">
          <h2>Rekap & Ekspor</h2>
          <div class="ac">
            <button class="bt sm" onclick="A.pdf()">📄 Laporan PDF</button>
            <button class="bt sm o" onclick="A.csv(1)">⬇ CSV Hasil</button>
            <button class="bt sm o" onclick="A.csv(2)">⬇ CSV Pemilih</button>
            <button class="bt sm r" onclick="A.resetAll()">Reset Suara</button>
          </div>
        </div>
        <div class="g p ov">
          <table class="tn">
            <thead><tr><th>Pasangan Calon</th><th>No. Urut</th><th>Perolehan Suara</th><th>Persentase</th></tr></thead>
            <tbody>
              ${S.kand.length ? S.kand.map(x => `<tr><td>${esc(pas(x))}</td><td>${esc(x.nomor_urut)}</td><td>${c[x.id] || 0}</td><td>${tot ? Math.round((c[x.id] || 0) / tot * 100) : 0}%</td></tr>`).join('') : '<tr><td colspan="4" class="em">Belum ada kandidat</td></tr>'}
            </tbody>
          </table>
        </div><br>
        <div class="g p ov">
          <h3>Daftar Pemilih Aktif yang Belum Memilih (${S.data.pem.filter(p => p.aktif && !p.sudah_memilih).length})</h3>
          <p>${S.data.pem.filter(p => p.aktif && !p.sudah_memilih).map(p => `${esc(p.nama)} (${esc(p.kelas || '-')})`).join(', ') || 'Seluruh pemilih aktif telah menggunakan hak pilihnya.'}</p>
        </div>
      `;
    },
    set: async () => {
      const d = await Store.load();
      const c = S.cfg = d.cfg || S.cfg;
      const m = S.migResult;
      return `
        <div class="gr">
          <div class="g p" style="grid-column:1/-1">
            <h3>Identitas Sekolah</h3>
            <small>Nama dan logo sekolah tampil pada sidebar, header, dan laporan resmi PDF.</small>
            <div class="cc big" style="margin-top:14px">
              ${lgo()}
              <div style="flex:1;min-width:220px">
                <label>Nama Sekolah</label>
                <input id="ns" class="in" value="${esc(c.nama_sekolah)}">
                <div class="ac" style="margin-top:12px">
                  <label class="bt sm o" style="margin:0;cursor:pointer">Unggah Logo<input type="file" accept="image/*" hidden onchange="A.logo(this.files[0])"></label>
                  <button class="bt sm o" onclick="A.logoDel()">Hapus Logo</button>
                  <button class="bt sm" onclick="A.sn()">Simpan Nama</button>
                </div>
              </div>
            </div>
          </div>
        </div>

        <div class="gr">
          <div class="g p"><h3>Judul Pemilihan</h3><input id="jd" class="in" value="${esc(c.judul)}"><br><br><button class="bt sm" onclick="A.sj()">Simpan Judul</button></div>
          <div class="g p"><h3>Status Bilik Suara</h3><span class="bd ${c.voting_aktif ? 'ok' : 'no'}">${c.voting_aktif ? '● Dibuka' : '● Ditutup'}</span><br><br><button class="bt sm" onclick="A.cfg('voting_aktif',${!c.voting_aktif})">${c.voting_aktif ? 'Tutup Voting' : 'Buka Voting'}</button></div>
          <div class="g p"><h3>Publikasi Hasil</h3><span class="bd ${c.hasil_dikunci ? 'no' : 'ok'}">${c.hasil_dikunci ? '🔒 Terkunci' : '🔓 Terbuka'}</span><br><br><button class="bt sm" onclick="A.cfg('hasil_dikunci',${!c.hasil_dikunci})">${c.hasil_dikunci ? 'Buka Hasil Publik' : 'Kunci Hasil Publik'}</button></div>
        </div>

        <div class="gr">
          <div class="g p">
            <h3>🔐 Keamanan Akun Admin (Script Properties)</h3>
            <small>Perbarui username/password admin. Semua sesi lama otomatis dicabut.</small>
            <label>Username Admin Baru (opsional)</label>
            <input id="admU" class="in" placeholder="admin">
            <label>Password Admin Baru (min. 8 karakter)</label>
            <input id="admP" type="password" class="in" placeholder="••••••••">
            <br><br>
            <div class="ac">
              <button class="bt sm" onclick="A.saveSec()">Simpan Kredensial</button>
              <button class="bt sm o" onclick="A.clearSrvCache()">🧹 Bersihkan Cache Server</button>
            </div>
          </div>

          <div class="g p">
            <h3>🔄 Migrasi & Delta-Sync Database</h3>
            <small>Impor aman dari Spreadsheet versi lama tanpa mengubah data sumber (idempoten).</small>
            <label>ID atau URL Google Spreadsheet Lama</label>
            <input id="migId" class="in" placeholder="https://docs.google.com/spreadsheets/d/...">
            <br><br>
            <div class="ac">
              <button class="bt sm o" onclick="A.migScan()">🔍 Pindai (Dry-Run)</button>
              <button class="bt sm g-ok" onclick="A.migRun()">🚀 Eksekusi Migrasi</button>
            </div>
            ${m ? `
              <div class="mig-box">
                <b>Hasil ${m.dryRun ? 'Pemindaian (Simulasi Dry-Run)' : 'Migrasi & Delta-Sync Selesai'}:</b><br>
                • Kandidat: +${m.kandidat.inserted} baru, ${m.kandidat.updated} diperbarui, ${m.kandidat.skipped} dilewati<br>
                • Pemilih: +${m.pemilih.inserted} baru, ${m.pemilih.updated} diperbarui, ${m.pemilih.skipped} dilewati<br>
                • Suara: +${m.suara.inserted} baru, ${m.suara.skipped} dilewati
              </div>
            ` : ''}
          </div>
        </div>
      `;
    }
  };

  // ==========================================================================
  // 5. AKSI INTERAKTIF PEMILIH & ADMIN
  // ==========================================================================
  A.pick = id => {
    S.sel = id;
    document.querySelectorAll('.vc').forEach(e => {
      const on = e.dataset.id == id;
      e.classList.toggle('sl', on);
      const badge = e.querySelector('.vk');
      if (badge) badge.textContent = on ? '✓ Dipilih' : '○ Pilih';
    });
    const k = S.kand.find(x => x.id == id);
    if (!k) return;
    const s = $('#vs');
    if (s) s.innerHTML = `Pilihan Anda: <b>Paslon No. ${esc(k.nomor_urut)} — ${esc(pas(k))}</b>`;
    const b = $('#vb');
    if (b) b.disabled = false;
  };
  A.vm = id => {
    const k = S.kand.find(x => x.id == id);
    if (k) A.modal(`<h3>Paslon No. ${esc(k.nomor_urut)}</h3><p><b>${esc(pas(k))}</b></p><br><p><b>Visi:</b><br><span style="white-space:pre-line">${esc(k.visi)}</span></p><br><p><b>Misi:</b><br><span style="white-space:pre-line">${esc(k.misi)}</span></p><br><div class="ac"><button class="bt sm" onclick="A.close()">Tutup</button></div>`);
  };
  A.fsc = () => {
    const r = document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen();
    r && r.catch && r.catch(() => toast('Mode layar penuh tidak didukung perangkat ini', 1));
  };
  A.cd = n => {
    clearInterval(A._ci);
    A._ci = setInterval(() => {
      n--;
      const e = $('#cd');
      if (e) e.textContent = Math.max(n, 0);
      if (n <= 0) { clearInterval(A._ci); A._ci = 0; A.vout(); }
    }, 1000);
  };
  A.confirm = () => {
    const k = S.kand.find(x => x.id == S.sel);
    if (!k) return toast('Pilih kandidat terlebih dahulu', 1);
    A.modal(`<h3>Konfirmasi Pilihan</h3><p>Anda akan memilih <b>${esc(pas(k))}</b> (Paslon No. ${esc(k.nomor_urut)}). Suara yang sudah dikirim tidak dapat diubah kembali.</p><br><div class="ac"><button class="bt sm o" onclick="A.close()">Batal</button><button class="bt sm" onclick="A.send()">Ya, Kirim Suara</button></div>`);
  };
  A.send = () => run(async () => {
    const res = await Store.vote(S.sel);
    const r = res && res.status;
    A.close();
    if (r !== 'OK') {
      toast({ CREDENTIAL: 'Token tidak valid', NONAKTIF: 'Akun dinonaktifkan panitia', SUDAH: 'Anda sudah memilih', TUTUP: 'Voting sedang ditutup', KANDIDAT: 'Kandidat tidak valid' }[r] || 'Suara gagal dikirim', 1);
      return view();
    }
    S.voter.sudah_memilih = true;
    HC = {};
    conf();
    view();
  });
  A.vlogin = a => run(async () => {
    const tk = (a || $('#tk').value).trim().toUpperCase();
    if (!tk) return toast('Masukkan token terlebih dahulu', 1);
    const res = await Store.voterLogin(tk);
    API.setVoterToken(res.tokenVoter);
    S.voter = res.voter;
    S.cfg = res.cfg || S.cfg;
    S.kand = res.kand || [];
    view(1);
  });
  A.vout = () => {
    clearInterval(A._ci); A._ci = 0;
    API.setVoterToken('');
    S.voter = null; S.sel = null;
    view(1);
  };

  // Login admin 1 panggilan dengan _sesudah: [['admin.load', {}]]
  A.alogin = (a, b) => run(async () => {
    const u = (a || $('#em').value).trim();
    const p = b || $('#pw').value;
    const res = await Store.auth(u, p);
    API.setAdminToken(res.token);
    S.admin = res.admin;
    sessionStorage.setItem('ev_admin_user', JSON.stringify(res.admin));
    Data.hapusSemua();
    HC = {};
    S.sub = 'dash';
    view(1);
  });
  A.logout = () => {
    API.setAdminToken('');
    sessionStorage.removeItem('ev_admin_user');
    Data.hapusSemua();
    HC = {};
    S.admin = null;
    S.v = 'home';
    view(1);
  };

  A.q = v => { S.q = v; $('#tb').innerHTML = rows(); };
  A.tick = (id, c) => { c ? S.pk.add(id) : S.pk.delete(id); };
  A.tickAll = c => { S.data.pem.forEach(p => c ? S.pk.add(p.id) : S.pk.delete(p.id)); $('#tb').innerHTML = rows(); };
  A.tog = (id, v) => run(async () => {
    const p = S.data.pem.find(x => x.id == id);
    if (p) { p.aktif = v; $('#tb').innerHTML = rows(); }
    try { await Store.aktif([id], v); } catch (e) { view(); throw e; }
    HC = {};
    toast(v ? 'Pemilih diaktifkan' : 'Pemilih dinonaktifkan');
  });
  A.bulk = v => {
    const ids = [...S.pk];
    if (!ids.length) return toast('Centang pemilih terlebih dahulu', 1);
    run(async () => {
      S.data.pem.forEach(p => { if (ids.includes(p.id)) p.aktif = v; });
      S.pk.clear();
      $('#tb').innerHTML = rows();
      try { await Store.aktif(ids, v); } catch (e) { view(); throw e; }
      HC = {};
      toast(v ? 'Pemilih terpilih diaktifkan' : 'Pemilih terpilih dinonaktifkan');
    });
  };
  A.aktifAll = () => A.ask('Aktifkan seluruh pemilih yang terdaftar?', () => run(async () => {
    await Store.aktif(null, true);
    HC = {};
    toast('Semua pemilih diaktifkan');
    view();
  }));
  A.resetAll = () => A.ask('Seluruh data suara akan dihapus dan status memilih semua pemilih dikembalikan ke belum memilih. Tindakan ini permanen.', () => run(async () => {
    await Store.reset();
    HC = {};
    toast('Semua suara berhasil direset');
    view();
  }), 'RESET');
  A.rpw = id => run(async () => {
    await Store.saveP({ id, token: gen() });
    HC = {};
    toast('Token baru dibuat');
    view();
  });
  A.delP = id => A.ask('Hapus data pemilih ini?', () => run(async () => {
    await Store.delP(id);
    HC = {};
    toast('Pemilih dihapus');
    view();
  }));
  A.pform = id => {
    const p = id ? S.data.pem.find(x => x.id == id) : {};
    A.modal(`<h3>${id ? 'Edit' : 'Tambah'} Pemilih</h3><label>NIS</label><input id="f1" class="in" value="${esc(p.nis)}"><label>Nama Siswa</label><input id="f2" class="in" value="${esc(p.nama)}"><label>Kelas</label><input id="f3" class="in" value="${esc(p.kelas)}"><label>Token ${id ? '(kosongkan jika tidak diubah)' : '(kosongkan untuk acak otomatis)'}</label><input id="f4" class="in"><br><br><div class="ac"><button class="bt sm o" onclick="A.close()">Batal</button><button class="bt sm" onclick="A.psave(${id || 0})">Simpan</button></div>`);
  };
  A.psave = id => run(async () => {
    const o = { nis: $('#f1').value.trim(), nama: $('#f2').value.trim(), kelas: $('#f3').value.trim() };
    const pw = $('#f4').value.trim().toUpperCase();
    if (!o.nis || !o.nama) return toast('NIS dan nama wajib diisi', 1);
    if (pw) o.token = pw;
    else if (!id) o.token = gen();
    if (id) o.id = id;
    await Store.saveP(o);
    HC = {};
    A.close();
    toast('Data pemilih tersimpan');
    view();
  });
  A.impor = () => A.modal(`<h3>Impor Data Pemilih</h3><p>Unggah file Excel (<code>.xlsx</code>) atau <code>.csv</code> dengan kolom <code>nis, nama, kelas, token</code>. Kolom token boleh dikosongkan agar dibuat otomatis.</p><br><div class="ac"><label class="bt sm" style="margin:0;cursor:pointer">📂 Pilih File Excel/CSV<input type="file" accept=".xlsx,.csv,.txt" hidden onchange="A.xl(this.files[0])"></label><button class="bt sm o" onclick="A.tpl()">⬇ Unduh Template</button></div><small id="xi" style="display:block;margin:10px 0">Atau tempel data manual, satu baris per pemilih:</small><textarea id="im" class="in" style="min-height:140px" placeholder="1003,Budi Santoso,X-1,"></textarea><br><br><div class="ac"><button class="bt sm o" onclick="A.close()">Batal</button><button class="bt sm" onclick="A.isave()">Impor Sekarang</button></div>`);
  A.isave = () => run(async () => {
    const r = $('#im').value.split('\n').map(l => l.split(',').map(s => s.trim())).filter(a => a[0] && a[1]).map(a => ({ nis: a[0], nama: a[1], kelas: a[2] || '', token: (a[3] || gen()).toUpperCase() }));
    if (!r.length) return toast('Tidak ada baris data yang valid', 1);
    await Store.impor(r);
    HC = {};
    A.close();
    toast(r.length + ' pemilih berhasil diimpor');
    view();
  });

  const fpv = u => `<div class="f34 pv">${u ? `<img src="${esc(u)}" alt="">` : '<span>3x4</span>'}</div>`;
  const fup = w => `<div class="cc"><div id="fp${w}">${fpv(w ? A._fotoW : A._foto)}</div><div class="ac"><label class="bt sm o" style="margin:0;cursor:pointer">Unggah Foto<input type="file" accept="image/*" hidden onchange="A.foto(this.files[0],${w})"></label><button class="bt sm o" onclick="A.fotoDel(${w})">Hapus</button></div></div>`;
  A.kform = id => {
    const k = id ? S.kand.find(x => x.id == id) : {};
    A._foto = k.foto_url || '';
    A._fotoW = k.foto_wakil || '';
    A.modal(`<h3>${id ? 'Edit' : 'Tambah'} Paslon</h3><label>Nomor Urut</label><input id="f1" type="number" class="in" value="${esc(k.nomor_urut)}"><div class="sec">Calon Ketua</div><label>Nama Ketua</label><input id="f2" class="in" value="${esc(k.nama)}"><label>Kelas</label><input id="f3" class="in" value="${esc(k.kelas)}"><label>Foto Resmi 3x4</label>${fup(0)}<div class="sec">Calon Wakil Ketua</div><label>Nama Wakil Ketua</label><input id="f7" class="in" value="${esc(k.nama_wakil)}"><label>Kelas</label><input id="f8" class="in" value="${esc(k.kelas_wakil)}"><label>Foto Resmi 3x4</label>${fup(1)}<label>Visi</label><textarea id="f5" class="in">${esc(k.visi)}</textarea><label>Misi</label><textarea id="f6" class="in">${esc(k.misi)}</textarea><br><div class="ac"><button class="bt sm o" onclick="A.close()">Batal</button><button class="bt sm" onclick="A.ksave(${id || 0})">Simpan</button></div>`);
  };
  A.ksave = id => run(async () => {
    const o = {
      nomor_urut: +$('#f1').value,
      nama: $('#f2').value.trim(),
      kelas: $('#f3').value.trim(),
      foto_url: A._foto || '',
      nama_wakil: $('#f7').value.trim(),
      kelas_wakil: $('#f8').value.trim(),
      foto_wakil: A._fotoW || '',
      visi: $('#f5').value.trim(),
      misi: $('#f6').value.trim()
    };
    if (!o.nomor_urut || !o.nama || !o.nama_wakil) return toast('Nomor urut, nama ketua, dan nama wakil wajib diisi', 1);
    if (id) o.id = id;
    await Store.saveK(o);
    HC = {};
    A.close();
    toast('Paslon tersimpan');
    view();
  });
  A.delK = id => A.ask('Hapus pasangan calon ini? Perolehan suara paslon ini juga akan ikut terhapus.', () => run(async () => {
    await Store.delK(id);
    HC = {};
    toast('Kandidat dihapus');
    view();
  }));
  A.cfg = (k, v) => run(async () => {
    await Store.setCfg({ [k]: v });
    HC = {};
    toast('Pengaturan diperbarui');
    view();
  });
  A.sj = () => { const j = $('#jd').value.trim(); j ? A.cfg('judul', j) : toast('Judul tidak boleh kosong', 1); };
  A.sn = () => { const v = $('#ns').value.trim(); v ? A.cfg('nama_sekolah', v) : toast('Nama sekolah tidak boleh kosong', 1); };
  A.saveSec = () => run(async () => {
    const u = $('#admU').value.trim();
    const p = $('#admP').value;
    if (!u && !p) return toast('Isi username baru atau password baru terlebih dahulu', 1);
    const res = await Store.updateKeamanan({ admin_user: u, admin_pass: p });
    if (res && res.tokenBaru) API.setAdminToken(res.tokenBaru);
    toast('Kredensial keamanan diperbarui');
  });
  A.clearSrvCache = () => run(async () => {
    await Store.cacheClear();
    Data.hapusSemua();
    HC = {};
    toast('Cache server & browser berhasil disegarkan');
    view();
  });
  A.migScan = () => run(async () => {
    const src = $('#migId').value.trim();
    if (!src) return toast('Masukkan ID atau URL Spreadsheet lama', 1);
    S.migResult = await Store.migrasiPindai(src);
    HC = {};
    toast('Pemindaian dry-run selesai');
    view();
  });
  A.migRun = () => {
    const src = $('#migId').value.trim();
    if (!src) return toast('Masukkan ID atau URL Spreadsheet lama', 1);
    A.ask('Jalankan migrasi / delta-sync data dari spreadsheet lama ke database aktif? Operasi ini idempoten (aman diulang).', () => run(async () => {
      S.migResult = await Store.migrasiEksekusi(src);
      HC = {};
      toast('Migrasi database berhasil dijalankan');
      view();
    }));
  };

  A.csv = t => {
    const r = t == 1
      ? [['No', 'Ketua', 'Wakil Ketua', 'Suara'], ...S.kand.map(k => [k.nomor_urut, k.nama, k.nama_wakil || '', cnt(S.data.suara)[k.id] || 0])]
      : [['NIS', 'Nama', 'Kelas', 'Token', 'Aktif', 'Sudah Memilih'], ...S.data.pem.map(p => [p.nis, p.nama, p.kelas, p.token, p.aktif ? 'Ya' : 'Tidak', p.sudah_memilih ? 'Ya' : 'Belum'])];
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([r.map(l => l.map(c => '"' + String(c ?? '').replace(/"/g, '""') + '"').join(',')).join('\n')], { type: 'text/csv' }));
    a.download = t == 1 ? 'hasil-osis.csv' : 'pemilih-osis.csv';
    a.click();
  };

  // Pengolahan Foto 3x4 & Logo Client-Side
  const crop34 = f => new Promise((ok, no) => {
    const r = new FileReader();
    r.onerror = () => no(new Error('Gagal membaca file'));
    r.onload = () => {
      const i = new Image();
      i.onerror = () => no(new Error('File bukan gambar yang valid'));
      i.onload = () => {
        const w = i.width, hh = i.height;
        let cw = w, ch = w * 4 / 3;
        if (ch > hh) { ch = hh; cw = hh * 3 / 4; }
        const c = document.createElement('canvas');
        c.width = Math.min(300, Math.round(cw));
        c.height = Math.round(c.width * 4 / 3);
        const x = c.getContext('2d');
        x.fillStyle = '#fff';
        x.fillRect(0, 0, c.width, c.height);
        x.drawImage(i, (w - cw) / 2, (hh - ch) * 0.15, cw, ch, 0, 0, c.width, c.height);
        ok(c.toDataURL('image/jpeg', 0.85));
      };
      i.src = r.result;
    };
    r.readAsDataURL(f);
  });
  A.foto = (f, w) => run(async () => {
    if (!f) return;
    if (!f.type.startsWith('image/')) return toast('Pilih file gambar (JPG, PNG, WEBP)', 1);
    const u = await crop34(f);
    if (w) A._fotoW = u; else A._foto = u;
    $('#fp' + w).innerHTML = fpv(u);
  });
  A.fotoDel = w => { if (w) A._fotoW = ''; else A._foto = ''; $('#fp' + w).innerHTML = fpv(''); };

  const shrink = f => new Promise((ok, no) => {
    const r = new FileReader();
    r.onerror = () => no(new Error('Gagal membaca file'));
    r.onload = () => {
      const im = new Image();
      im.onerror = () => no(new Error('File bukan gambar yang valid'));
      im.onload = () => {
        const s = Math.min(1, 256 / Math.max(im.width, im.height)), c = document.createElement('canvas');
        c.width = Math.max(1, Math.round(im.width * s));
        c.height = Math.max(1, Math.round(im.height * s));
        c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
        ok(c.toDataURL('image/png'));
      };
      im.src = r.result;
    };
    r.readAsDataURL(f);
  });
  A.logo = f => run(async () => {
    if (!f) return;
    if (!f.type.startsWith('image/')) return toast('Pilih file gambar (PNG, JPG, SVG)', 1);
    await Store.setCfg({ logo: await shrink(f) });
    HC = {};
    toast('Logo sekolah tersimpan');
    view();
  });
  A.logoDel = () => run(async () => { await Store.setCfg({ logo: '' }); HC = {}; toast('Logo dihapus'); view(); });

  // Impor Excel (.xlsx) & CSV Murni di Browser
  const inflate = async d => new Uint8Array(await new Response(new Blob([d]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer());
  async function readXlsx(buf) {
    const v = new DataView(buf), u = new Uint8Array(buf), dc = new TextDecoder();
    let e = u.length - 22;
    while (e >= 0 && v.getUint32(e, true) !== 0x06054b50) e--;
    if (e < 0) throw new Error('File bukan Excel (.xlsx) yang valid');
    const n = v.getUint16(e + 10, true);
    let p = v.getUint32(e + 16, true);
    const z = {};
    for (let i = 0; i < n; i++) {
      const m = v.getUint16(p + 10, true), cs = v.getUint32(p + 20, true), nl = v.getUint16(p + 28, true), xl = v.getUint16(p + 30, true), cl = v.getUint16(p + 32, true), lo = v.getUint32(p + 42, true);
      const nm = dc.decode(u.subarray(p + 46, p + 46 + nl));
      const ds = lo + 30 + v.getUint16(lo + 26, true) + v.getUint16(lo + 28, true);
      const d = u.subarray(ds, ds + cs);
      z[nm] = async () => dc.decode(m === 0 ? d : await inflate(d));
      p += 46 + nl + xl + cl;
    }
    const sh = Object.keys(z).filter(k => /^xl\/worksheets\/sheet\d+\.xml$/.test(k)).sort((a, b) => parseInt(a.match(/\d+/g).pop()) - parseInt(b.match(/\d+/g).pop()))[0];
    if (!sh) throw new Error('Lembar kerja tidak ditemukan');
    const px = s => new DOMParser().parseFromString(s, 'application/xml');
    const ss = z['xl/sharedStrings.xml'] ? [...px(await z['xl/sharedStrings.xml']()).getElementsByTagName('si')].map(si => [...si.getElementsByTagName('t')].filter(t => !t.closest('rPh')).map(t => t.textContent).join('')) : [];
    const R = [];
    for (const row of px(await z[sh]()).getElementsByTagName('row')) {
      const a = [];
      for (const c of row.getElementsByTagName('c')) {
        const col = [...c.getAttribute('r').replace(/\d/g, '')].reduce((s, ch) => s * 26 + ch.charCodeAt(0) - 64, 0) - 1;
        const t = c.getAttribute('t'), vv = c.getElementsByTagName('v')[0];
        a[col] = t == 's' ? ss[+vv.textContent] : t == 'inlineStr' ? [...c.getElementsByTagName('t')].map(x => x.textContent).join('') : vv ? vv.textContent : '';
      }
      R.push(Array.from(a, x => x ?? ''));
    }
    return R;
  }
  const parseCsv = t => {
    t = t.replace(/^\uFEFF/, '');
    const l = t.split('\n')[0], d = (l.match(/;/g) || []).length > (l.match(/,/g) || []).length ? ';' : ',', R = [];
    let r = [], c = '', q = 0;
    for (let i = 0; i < t.length; i++) {
      const ch = t[i];
      if (q) { if (ch == '"') { t[i + 1] == '"' ? (c += '"', i++) : q = 0; } else c += ch; }
      else if (ch == '"') q = 1;
      else if (ch == d) { r.push(c); c = ''; }
      else if (ch == '\n' || ch == '\r') { if (ch == '\r' && t[i + 1] == '\n') i++; r.push(c); R.push(r); r = []; c = ''; }
      else c += ch;
    }
    r.push(c); R.push(r);
    return R;
  };
  const HD = [/^(nisn?|no\.? ?induk)$/, /^nama( siswa| lengkap)?$/, /^kelas$/, /^(token|kode( token)?|password)$/];
  const mapRows = r => {
    r = r.filter(a => a.some(c => String(c).trim()));
    if (!r.length) return [];
    const h = r[0].map(c => String(c).trim().toLowerCase()), has = h.some(c => HD.some(x => x.test(c))), ix = HD.map((x, d) => { const i = h.findIndex(c => x.test(c)); return has && i >= 0 ? i : d; });
    return (has ? r.slice(1) : r).map(a => ix.map(i => String(a[i] ?? '').replace(/,/g, ' ').trim()).join(',')).filter(l => { const f = l.split(','); return f[0] && f[1]; });
  };
  A.xl = f => run(async () => {
    if (!f) return;
    const nm = f.name.toLowerCase();
    let rows;
    if (nm.endsWith('.xlsx')) rows = await readXlsx(await f.arrayBuffer());
    else if (nm.endsWith('.csv') || nm.endsWith('.txt')) rows = parseCsv(await f.text());
    else return toast('Format .xls lama belum didukung. Simpan sebagai .xlsx atau .csv', 1);
    const L = mapRows(rows);
    if (!L.length) return toast('Data pemilih tidak terbaca. Pastikan kolom nis & nama terisi', 1);
    $('#im').value = L.join('\n');
    $('#xi').textContent = L.length + ' baris dibaca dari ' + f.name + '. Klik Impor Sekarang untuk menyimpan.';
  });
  A.tpl = () => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob(['\uFEFFnis,nama,kelas,token\n1001,Contoh Siswa,X-1,\n'], { type: 'text/csv' }));
    a.download = 'template-pemilih.csv';
    a.click();
  };

  // Generator Laporan PDF A4 Murni di Browser
  const cvx = document.createElement('canvas').getContext('2d');
  function mkPdf() {
    const W = 595.28, H = 841.89, pg = [], ims = [];
    let cur;
    const hx = c => [1, 3, 5].map(i => (parseInt(c.substr(i, 2), 16) / 255).toFixed(3)).join(' ');
    const e = s => String(s).replace(/[\u2018\u2019]/g, "'").replace(/[\u201c\u201d]/g, '"').replace(/[\u2013\u2014]/g, '-').replace(/[\\()]/g, '\\$&');
    const wd = (s, z, b) => { cvx.font = `${b ? 'bold ' : ''}${z}px Helvetica,Arial,sans-serif`; return cvx.measureText(String(s)).width; };
    const bytes = s => { const a = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a[i] = c < 256 ? c : 63; } return a; };
    return {
      W, H, wd, get n() { return pg.length; },
      add() { cur = { c: [] }; pg.push(cur); },
      at(i) { cur = pg[i]; },
      txt(s, x, y, o = {}) { const z = o.size || 10, w = wd(s, z, o.bold), X = o.align == 'r' ? x - w : o.align == 'c' ? x - w / 2 : x; cur.c.push(`BT /${o.bold ? 'F2' : 'F1'} ${z} Tf ${hx(o.color || '#14204F')} rg ${X.toFixed(2)} ${(H - y).toFixed(2)} Td (${e(s)}) Tj ET`); },
      rect(x, y, w, h, f) { cur.c.push(`${hx(f)} rg ${x.toFixed(2)} ${(H - y - h).toFixed(2)} ${w.toFixed(2)} ${h.toFixed(2)} re f`); },
      line(x1, y1, x2, y2, c, w = 0.6) { cur.c.push(`${hx(c)} RG ${w} w ${x1.toFixed(2)} ${(H - y1).toFixed(2)} m ${x2.toFixed(2)} ${(H - y2).toFixed(2)} l S`); },
      img(o, x, y, w, h) { ims.push(o); cur.c.push(`q ${w.toFixed(2)} 0 0 ${h.toFixed(2)} ${x.toFixed(2)} ${(H - y - h).toFixed(2)} cm /Im${ims.length} Do Q`); },
      wrap(s, w, z, b) { const o = []; let l = ''; String(s).split(' ').forEach(t => { const n = l ? l + ' ' + t : t; if (wd(n, z, b) > w && l) { o.push(l); l = t; } else l = n; }); if (l) o.push(l); return o; },
      blob() {
        const ch = [], of = []; let len = 0;
        const put = d => { if (typeof d == 'string') d = bytes(d); ch.push(d); len += d.length; };
        const ni = ims.length, np = pg.length, tot = 4 + ni + 2 * np;
        const ob = (n, f) => { of[n] = len; put(n + ' 0 obj\n'); f(); put('\nendobj\n'); };
        put('%PDF-1.4\n');
        ob(1, () => put('<</Type/Catalog/Pages 2 0 R>>'));
        ob(2, () => put(`<</Type/Pages/Count ${np}/Kids[${pg.map((_, i) => `${6 + ni + 2 * i} 0 R`).join(' ')}]>>`));
        ob(3, () => put('<</Type/Font/Subtype/Type1/BaseFont/Helvetica/Encoding/WinAnsiEncoding>>'));
        ob(4, () => put('<</Type/Font/Subtype/Type1/BaseFont/Helvetica-Bold/Encoding/WinAnsiEncoding>>'));
        ims.forEach((m, i) => ob(5 + i, () => { put(`<</Type/XObject/Subtype/Image/Width ${m.w}/Height ${m.h}/ColorSpace/DeviceRGB/BitsPerComponent 8/Filter/DCTDecode/Length ${m.d.length}>>\nstream\n`); put(m.d); put('\nendstream'); }));
        pg.forEach((p, i) => {
          const bb = bytes(p.c.join('\n')), cn = 5 + ni + 2 * i;
          ob(cn, () => { put(`<</Length ${bb.length}>>\nstream\n`); put(bb); put('\nendstream'); });
          ob(cn + 1, () => put(`<</Type/Page/Parent 2 0 R/MediaBox[0 0 ${W} ${H}]/Resources<</Font<</F1 3 0 R/F2 4 0 R>>/XObject<<${ims.map((_, k) => `/Im${k + 1} ${5 + k} 0 R`).join('')}>>>>/Contents ${cn} 0 R>>`));
        });
        const xr = len;
        put(`xref\n0 ${tot + 1}\n0000000000 65535 f \n`);
        for (let n = 1; n <= tot; n++) put(String(of[n]).padStart(10, '0') + ' 00000 n \n');
        put(`trailer\n<</Size ${tot + 1}/Root 1 0 R>>\nstartxref\n${xr}\n%%EOF`);
        return new Blob(ch, { type: 'application/pdf' });
      }
    };
  }
  const jpg = (src, mx) => new Promise(ok => {
    if (!src) return ok(null);
    const i = new Image();
    if (/^http/.test(src)) i.crossOrigin = 'anonymous';
    i.onerror = () => ok(null);
    i.onload = () => {
      try {
        const s = Math.min(1, mx / Math.max(i.width, i.height)), c = document.createElement('canvas');
        c.width = Math.round(i.width * s); c.height = Math.round(i.height * s);
        const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(i, 0, 0, c.width, c.height);
        const b = atob(c.toDataURL('image/jpeg', 0.85).split(',')[1]), a = new Uint8Array(b.length);
        for (let k = 0; k < b.length; k++) a[k] = b.charCodeAt(k);
        ok({ d: a, w: c.width, h: c.height });
      } catch (er) { ok(null); }
    };
    i.src = src;
  });

  A.pdf = () => run(async () => {
    toast('Menyiapkan laporan PDF...');
    const d = await Store.load();
    const c = d.cfg || S.cfg, k = d.kand || S.kand;
    const cts = cnt(d.suara), tot = d.suara.length, total = d.pem.length;
    const sudah = d.pem.filter(p => p.sudah_memilih).length, blm = total - sudah;
    const pc = total ? Math.round(sudah / total * 100) : 0;
    const lg = await jpg(c.logo, 160);
    const pdf = mkPdf(), M = 44, R = pdf.W - M, CW = R - M;
    const tgl = new Date().toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
    let y = 0;

    const head = () => {
      pdf.add();
      pdf.rect(0, 0, pdf.W, 86, '#0F1D52');
      pdf.rect(0, 86, pdf.W, 4, '#2F6BFF');
      let x = M;
      if (lg) { const s = Math.min(50 / lg.w, 50 / lg.h); pdf.img(lg, M, 18 + (50 - lg.h * s) / 2, lg.w * s, lg.h * s); x = M + 62; }
      pdf.txt(c.nama_sekolah || 'NAMA SEKOLAH', x, 37, { size: 15, bold: true, color: '#FFFFFF' });
      pdf.txt('LAPORAN RESMI HASIL PEMILIHAN KETUA & WAKIL KETUA OSIS', x, 54, { size: 9, color: '#93C5FD' });
      pdf.txt(tgl, R, 71, { size: 8, align: 'r', color: '#CBD5E1' });
      y = 112;
    };
    const need = h => { if (y + h > pdf.H - 54) head(); };
    const sec = t => { need(36); pdf.rect(M, y, 4, 15, '#2F6BFF'); pdf.txt(t, M + 11, y + 12, { size: 11, bold: true }); y += 26; };
    const tbl = (hd, wd, rows, al = []) => {
      const th = () => {
        pdf.rect(M, y, CW, 24, '#0F1D52');
        let x = M;
        hd.forEach((h, i) => { pdf.txt(h, x + (al[i] == 'r' ? wd[i] - 8 : al[i] == 'c' ? wd[i] / 2 : 8), y + 15, { size: 8.5, bold: true, color: '#FFFFFF', align: al[i] }); x += wd[i]; });
        y += 24;
      };
      need(52); th();
      rows.forEach((r, idx) => {
        const ls = r.map((v, i) => pdf.wrap(v ?? '', wd[i] - 16, 9)), ln = Math.max(1, ...ls.map(a => a.length)), rh = ln * 12 + 10;
        if (y + rh > pdf.H - 54) { head(); th(); }
        if (idx % 2) pdf.rect(M, y, CW, rh, '#F8FAFC');
        pdf.line(M, y + rh, R, y + rh, '#E2E8F0', 0.4);
        let x = M;
        ls.forEach((a, i) => a.forEach((t, j) => pdf.txt(t, x + (al[i] == 'r' ? wd[i] - 8 : al[i] == 'c' ? wd[i] / 2 : 8), y + 14 + j * 12, { size: 9, align: al[i] })));
        y += rh;
      });
      y += 16;
    };

    head();
    pdf.txt(c.judul || 'Pemilihan Ketua OSIS', M, y + 12, { size: 15, bold: true });
    pdf.txt(`Status pemilihan: ${c.voting_aktif ? 'Dibuka' : 'Ditutup'}`, M, y + 28, { size: 9.5, color: '#64748B' });
    y += 44;

    const bw = (CW - 30) / 4;
    [['Total Pemilih', total, '#2F6BFF'], ['Sudah Memilih', sudah, '#16A34A'], ['Belum Memilih', blm, '#D97706'], ['Partisipasi', pc + '%', '#6D4AFF']].forEach(([l, v, cl], i) => {
      const bx = M + i * (bw + 10);
      pdf.rect(bx, y, bw, 56, '#F1F5FF');
      pdf.rect(bx, y, bw, 3.5, cl);
      pdf.txt(l, bx + 11, y + 20, { size: 8.5, color: '#64748B' });
      pdf.txt(String(v), bx + 11, y + 43, { size: 18, bold: true });
    });
    y += 74;

    sec('REKAPITULASI PEROLEHAN SUARA');
    tbl(
      ['No', 'Pasangan Calon', 'Kelas', 'Suara', 'Persentase'],
      [34, 215, 118, 60, 80.28],
      k.length ? [...k].sort((a, b) => (cts[b.id] || 0) - (cts[a.id] || 0)).map(x => {
        const v = cts[x.id] || 0;
        return [x.nomor_urut, pas(x), x.nama_wakil ? `${x.kelas || '-'} & ${x.kelas_wakil || '-'}` : (x.kelas || '-'), v, (tot ? Math.round(v / tot * 100) : 0) + '%'];
      }) : [['-', 'Belum ada data kandidat', '-', 0, '0%']],
      ['c', 'l', 'l', 'r', 'r']
    );

    sec('PARTISIPASI PEMILIH PER KELAS');
    const kl = Object.entries(grpKelas(d.pem)).sort((a, b) => a[0].localeCompare(b[0], 'id', { numeric: true }));
    tbl(
      ['Kelas', 'Total Pemilih', 'Sudah Memilih', 'Belum Memilih', 'Partisipasi'],
      [147.28, 90, 95, 95, 80],
      kl.length ? kl.map(([nm, [s, t]]) => [nm, t, s, t - s, (t ? Math.round(s / t * 100) : 0) + '%']) : [['-', 0, 0, 0, '0%']],
      ['l', 'r', 'r', 'r', 'r']
    );

    need(115); y += 8;
    pdf.txt('Mengetahui,', R - 85, y, { size: 9.5, align: 'c' });
    pdf.txt('Ketua Panitia Pemilihan OSIS', R - 85, y + 14, { size: 9.5, align: 'c' });
    pdf.line(R - 155, y + 66, R - 15, y + 66, '#14204F', 0.7);
    pdf.txt('( ............................................ )', R - 85, y + 80, { size: 9, align: 'c', color: '#64748B' });

    for (let i = 0; i < pdf.n; i++) {
      pdf.at(i);
      pdf.line(M, pdf.H - 36, R, pdf.H - 36, '#CBD5E1', 0.5);
      pdf.txt(c.nama_sekolah || 'E-Voting OSIS', M, pdf.H - 22, { size: 8, color: '#64748B' });
      pdf.txt(`Halaman ${i + 1} dari ${pdf.n}`, R, pdf.H - 22, { size: 8, align: 'r', color: '#64748B' });
    }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(pdf.blob());
    a.download = `laporan-evoting-${new Date().toISOString().slice(0, 10)}.pdf`;
    a.click();
    toast('Laporan PDF berhasil diunduh');
  });

  A.refresh = () => run(async () => {
    const i = $('#ri');
    if (i) i.classList.add('spin');
    try {
      await Q('admin.load', { _fresh: true }, { paksa: true });
      HC = {};
      await view();
    } finally {
      const i2 = $('#ri');
      if (i2) i2.classList.remove('spin');
    }
  });

  function tick() {
    const n = new Date();
    const d = n.toLocaleDateString('id-ID', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
    const t = n.toLocaleTimeString('id-ID', { hour12: false }).replace(/\./g, ':');
    document.querySelectorAll('.ck-d').forEach(e => e.textContent = d);
    document.querySelectorAll('.ck-t').forEach(e => e.textContent = t);
  }

  // ==========================================================================
  // 6. BOOT APLIKASI & PULIHKAN CACHE SESI
  // ==========================================================================
  Data.pulihkanSesi();
  if (!API.isDemo) API.hangatkan('public');

  $('#app').innerHTML = `
    ${API.isDemo ? '<div id="pv">MODE DEMO LOKAL — Token pemilih: ABC123 | Isi GAS_API_URL di js/config.js untuk koneksi online</div>' : ''}
    <div id="fr">
      <aside id="sb"></aside>
      <div id="mn">
        <div id="pb"></div>
        <header id="ph"></header>
        <main id="vw"></main>
        <footer id="ft">© 2026 E-Voting OSIS • Sistem Pemilihan Digital Sekolah</footer>
      </div>
    </div>
    <nav id="bn"></nav>
    <div id="fs"></div>
    <div id="md" onclick="if(event.target==this)A.close()"></div>
    <div id="ts"></div>
  `;
  setInterval(tick, 1000);
  view();
})();
