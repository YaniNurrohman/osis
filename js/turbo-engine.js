/**
 * ============================================================================
 * MESIN PERFORMA FRONTEND — GAS SCALE TURBO 2
 * ============================================================================
 * Fitur Inti:
 * 1. POST text/plain tanpa preflight CORS + ulang otomatis untuk baca & SERVER_BUSY
 * 2. Lapisan Data SWR (30 dtk) + sessionStorage per sesi (F5 = 0 ms menunggu)
 * 3. Penggabung permintaan pada tick yang sama -> 1 HTTP batch (maks. 10 aksi)
 * 4. _sesudah write-through: simpan / login sekaligus memperbarui data layar berikutnya
 * 5. Prefetch idle & intent (mouseover / touchstart / focusin)
 */
(function () {
  var CFG = window.CONFIG || {};
  var IS_DEMO = !CFG.GAS_API_URL || CFG.GAS_API_URL.indexOf('TEMPEL_URL') === 0 || CFG.GAS_API_URL.indexOf('http') !== 0;

  function debounce(fn, ms) {
    var t;
    return function () {
      var a = arguments, s = this;
      clearTimeout(t);
      t = setTimeout(function () { fn.apply(s, a); }, ms);
    };
  }

  function jeda(ms) {
    return new Promise(function (ok) { setTimeout(ok, ms); });
  }

  function hashData(d) {
    var s = JSON.stringify(d || ''), h = 5381;
    for (var i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
    return h;
  }

  function ApiError(code, message, fields) {
    this.code = code || 'SERVER';
    this.message = message || 'Terjadi kesalahan.';
    this.fields = fields || null;
  }
  ApiError.prototype = Object.create(Error.prototype);

  var BACA = {};
  function aksiBaca(daftar) {
    daftar.split(/\s+/).forEach(function (a) { if (a) BACA[a] = 1; });
  }
  aksiBaca('boot.public cfg.get kand.list hasil.pub admin.load migrasi.pindai');

  // ==========================================================================
  // ADAPTOR MODE DEMO LOKAL (AKTIF HANYA BILA GAS_API_URL BELUM DIISI)
  // ==========================================================================
  var nowIso = function () { return new Date().toISOString(); };
  var demoId = 100;
  var DEMO_DB = {
    cfg: {
      id: 1,
      judul: 'Pemilihan Ketua OSIS 2026/2027',
      nama_sekolah: 'SMA Negeri 1 Contoh',
      logo: '',
      voting_aktif: true,
      hasil_dikunci: false
    },
    kand: [
      { id: 1, nomor_urut: 1, nama: 'Alya Putri', kelas: 'XI IPA 1', foto_url: '', nama_wakil: 'Bima Saputra', kelas_wakil: 'X IPA 2', foto_wakil: '', visi: 'Mewujudkan OSIS yang kreatif, inklusif, dan aspiratif.', misi: 'Program kerja rutin, kotak aspirasi digital, dan kolaborasi antar ekstrakurikuler.' },
      { id: 2, nomor_urut: 2, nama: 'Raka Pratama', kelas: 'XI IPS 2', foto_url: '', nama_wakil: 'Citra Lestari', kelas_wakil: 'X IPS 1', foto_wakil: '', visi: 'OSIS aktif, berprestasi, dan transparan bagi seluruh siswa.', misi: 'Laporan kegiatan terbuka, pekan olahraga & seni antar kelas.' }
    ],
    pem: [
      { id: 1, nis: '1001', nama: 'Siswa Contoh', kelas: 'X-1', token: 'ABC123', aktif: true, sudah_memilih: false, waktu_memilih: null },
      { id: 2, nis: '1002', nama: 'Siswa Dua', kelas: 'X-2', token: 'XYZ789', aktif: true, sudah_memilih: true, waktu_memilih: nowIso() }
    ],
    suara: [
      { id: 1, kandidat_id: 1, created_at: nowIso() },
      { id: 2, kandidat_id: 2, created_at: nowIso() }
    ]
  };

  function demoExec(req) {
    var a = req.action, p = req.payload || {};
    var pubCalc = function () {
      if (DEMO_DB.cfg.hasil_dikunci) return { locked: true };
      var hasil = {}, kelas = {}, sudah = 0;
      DEMO_DB.suara.forEach(function (s) { hasil[s.kandidat_id] = (hasil[s.kandidat_id] || 0) + 1; });
      DEMO_DB.pem.forEach(function (x) {
        var kl = (x.kelas || '').trim() || '-';
        kelas[kl] = kelas[kl] || [0, 0];
        kelas[kl][1]++;
        if (x.sudah_memilih) { sudah++; kelas[kl][0]++; }
      });
      return { locked: false, hasil: hasil, total: DEMO_DB.pem.length, sudah: sudah, kelas: kelas };
    };

    if (a === 'boot.public') return { ok: true, data: { cfg: Object.assign({}, DEMO_DB.cfg), kand: DEMO_DB.kand.slice(), pub: pubCalc() } };
    if (a === 'cfg.get') return { ok: true, data: Object.assign({}, DEMO_DB.cfg) };
    if (a === 'kand.list') return { ok: true, data: DEMO_DB.kand.slice().sort(function (x, y) { return x.nomor_urut - y.nomor_urut; }) };
    if (a === 'hasil.pub') return { ok: true, data: pubCalc() };
    if (a === 'voter.login') {
      var tk = String(p.token || '').trim().toUpperCase();
      var found = DEMO_DB.pem.find(function (x) { return x.token === tk; });
      if (!found) return { ok: false, error: { code: 'NOT_FOUND', message: 'Token tidak ditemukan (Coba: ABC123)' } };
      if (!found.aktif) return { ok: false, error: { code: 'FORBIDDEN', message: 'Token dinonaktifkan panitia.' } };
      return { ok: true, data: { tokenVoter: 'demo_voter_' + found.id, voter: Object.assign({}, found), cfg: Object.assign({}, DEMO_DB.cfg), kand: DEMO_DB.kand.slice() } };
    }
    if (a === 'voter.vote') {
      var pid = Number(String(req.token || '').replace('demo_voter_', ''));
      var pem = DEMO_DB.pem.find(function (x) { return x.id === pid; });
      if (!pem) return { ok: true, data: { status: 'CREDENTIAL' } };
      if (!pem.aktif) return { ok: true, data: { status: 'NONAKTIF' } };
      if (pem.sudah_memilih) return { ok: true, data: { status: 'SUDAH' } };
      if (!DEMO_DB.cfg.voting_aktif) return { ok: true, data: { status: 'TUTUP' } };
      pem.sudah_memilih = true;
      pem.waktu_memilih = nowIso();
      DEMO_DB.suara.push({ id: ++demoId, kandidat_id: Number(p.kandidat_id), created_at: nowIso() });
      return { ok: true, data: { status: 'OK' } };
    }
    if (a === 'auth.login') {
      return { ok: true, data: { token: 'demo_admin_token', admin: { email: p.username || 'admin@demo', nama: 'Panitia (Mode Demo)' } } };
    }
    if (a === 'admin.load') {
      return { ok: true, data: { cfg: Object.assign({}, DEMO_DB.cfg), kand: DEMO_DB.kand.slice(), pem: DEMO_DB.pem.slice(), suara: DEMO_DB.suara.slice() } };
    }
    if (a === 'cfg.set') { Object.assign(DEMO_DB.cfg, p); return { ok: true, data: Object.assign({}, DEMO_DB.cfg) }; }
    if (a === 'kand.save') {
      if (p.id) Object.assign(DEMO_DB.kand.find(function (x) { return x.id == p.id; }), p);
      else DEMO_DB.kand.push(Object.assign({}, p, { id: ++demoId }));
      return { ok: true, data: DEMO_DB.kand.slice() };
    }
    if (a === 'kand.del') {
      DEMO_DB.kand = DEMO_DB.kand.filter(function (x) { return x.id != p.id; });
      DEMO_DB.suara = DEMO_DB.suara.filter(function (x) { return x.kandidat_id != p.id; });
      return { ok: true, data: { ok: true } };
    }
    if (a === 'pem.save') {
      if (p.id) Object.assign(DEMO_DB.pem.find(function (x) { return x.id == p.id; }), p);
      else DEMO_DB.pem.push(Object.assign({ aktif: true, sudah_memilih: false, waktu_memilih: null }, p, { id: ++demoId }));
      return { ok: true, data: { ok: true } };
    }
    if (a === 'pem.del') { DEMO_DB.pem = DEMO_DB.pem.filter(function (x) { return x.id != p.id; }); return { ok: true, data: { ok: true } }; }
    if (a === 'pem.impor') {
      (p.rows || []).forEach(function (r) {
        var ex = DEMO_DB.pem.find(function (x) { return x.nis === r.nis; });
        if (ex) Object.assign(ex, r);
        else DEMO_DB.pem.push(Object.assign({ aktif: true, sudah_memilih: false, waktu_memilih: null }, r, { id: ++demoId }));
      });
      return { ok: true, data: { ok: true } };
    }
    if (a === 'pem.aktif') {
      DEMO_DB.pem.forEach(function (x) { if (!p.ids || p.ids.indexOf(x.id) > -1) x.aktif = !!p.aktif; });
      return { ok: true, data: { ok: true } };
    }
    if (a === 'suara.reset') {
      DEMO_DB.suara = [];
      DEMO_DB.pem.forEach(function (x) { x.sudah_memilih = false; x.waktu_memilih = null; });
      return { ok: true, data: { ok: true } };
    }
    if (a === 'admin.cacheClear' || a === 'admin.keamanan') return { ok: true, data: { ok: true } };
    if (a === 'migrasi.pindai' || a === 'migrasi.eksekusi') {
      return {
        ok: true,
        data: {
          dryRun: a === 'migrasi.pindai',
          kandidat: { inserted: 0, updated: 0, skipped: 2 },
          pemilih: { inserted: 12, updated: 1, skipped: 1 },
          suara: { inserted: 10, updated: 0, skipped: 2 }
        }
      };
    }
    return { ok: false, error: { code: 'NOT_FOUND', message: 'Aksi demo tidak dikenal: ' + a } };
  }

  // ==========================================================================
  // KLIEN API REST (POST TEXT/PLAIN + RETRY + _SESUDAH)
  // ==========================================================================
  var API = {
    isDemo: IS_DEMO,
    token: sessionStorage.getItem('ev_admin_token') || '',
    voterToken: sessionStorage.getItem('ev_voter_token') || '',
    lastMs: 0,
    versiServer: '',

    setAdminToken: function (t) {
      this.token = t || '';
      if (t) sessionStorage.setItem('ev_admin_token', t);
      else sessionStorage.removeItem('ev_admin_token');
    },

    setVoterToken: function (t) {
      this.voterToken = t || '';
      if (t) sessionStorage.setItem('ev_voter_token', t);
      else sessionStorage.removeItem('ev_voter_token');
    },

    panggil: function (action, payload, o) {
      o = o || {};
      var self = this;
      var aktifToken = o.useVoterToken ? this.voterToken : this.token;
      var req = { action: action, token: aktifToken, payload: Object.assign({}, payload || {}) };
      if (o.sesudah) req.payload._sesudah = o.sesudah;

      if (!o.diam && window.AppHook && window.AppHook.prog) window.AppHook.prog(1);

      return this._kirim(req, o, 0).then(function (res) {
        if (!o.diam && window.AppHook && window.AppHook.prog) window.AppHook.prog(0);
        if (res.tokenBaru) {
          if (o.useVoterToken) self.setVoterToken(res.tokenBaru);
          else self.setAdminToken(res.tokenBaru);
        }
        if (res.ms != null) self.lastMs = res.ms;
        if (res.v) self.versiServer = res.v;

        if (!res.ok) {
          var er = res.error || {};
          if (er.code === 'AUTH_REQUIRED' && !o.useVoterToken && action !== 'auth.login') {
            if (window.AppHook && window.AppHook.onAuthExpired) window.AppHook.onAuthExpired(er.message);
          }
          throw new ApiError(er.code, er.message, er.fields);
        }

        if (!BACA[action] && action !== 'batch') {
          Data.setelahTulis(o.sesudah, res.sesudah);
        }
        return o.lengkap ? res : res.data;
      }, function (err) {
        if (!o.diam && window.AppHook && window.AppHook.prog) window.AppHook.prog(0);
        throw err instanceof ApiError ? err : new ApiError('JARINGAN', (err && err.message) || 'Koneksi gagal.');
      });
    },

    _kirim: function (req, o, coba) {
      if (IS_DEMO) {
        return jeda(60).then(function () {
          var sesudah = req.payload && req.payload._sesudah;
          if (sesudah) delete req.payload._sesudah;
          if (req.action === 'batch') {
            var calls = (req.payload && req.payload.calls) || [];
            return {
              ok: true, ms: 12, v: 'demo',
              data: calls.map(function (c) { return demoExec({ action: c.action, token: req.token, payload: c.payload || {} }); })
            };
          }
          var r = demoExec(req);
          if (r.ok && sesudah) {
            var tok = (r.data && (r.data.token || r.data.tokenVoter)) || req.token;
            r.sesudah = sesudah.map(function (c) { return demoExec({ action: c[0], token: tok, payload: c[1] || {} }); });
          }
          r.ms = 15;
          r.v = 'demo';
          return r;
        });
      }

      var self = this;
      var ctrl = window.AbortController ? new AbortController() : null;
      var batas = setTimeout(function () { if (ctrl) ctrl.abort(); }, o.batasMs || 45000);
      var bolehUlang = BACA[req.action] || req.action === 'batch';

      return fetch(CFG.GAS_API_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' }, // Simple request: tanpa preflight CORS
        body: JSON.stringify(req),
        redirect: 'follow',
        signal: ctrl ? ctrl.signal : undefined
      }).then(function (r) {
        clearTimeout(batas);
        if (!r.ok) throw new Error('HTTP ' + r.status);
        return r.text();
      }).then(function (t) {
        try { return JSON.parse(t); }
        catch (e) { throw new Error('Respons server bukan JSON. Pastikan URL Web App berakhiran /exec dan akses disetel "Anyone".'); }
      }).then(function (res) {
        if (!res.ok && res.error && res.error.code === 'SERVER_BUSY' && coba < 2) {
          return jeda(700 * (coba + 1)).then(function () { return self._kirim(req, o, coba + 1); });
        }
        return res;
      }, function (err) {
        clearTimeout(batas);
        if (bolehUlang && coba < 2) {
          return jeda(600 * (coba + 1)).then(function () { return self._kirim(req, o, coba + 1); });
        }
        throw new ApiError('JARINGAN', err && err.name === 'AbortError' ? 'Server tidak merespons (batas waktu). Coba lagi.' : 'Tidak dapat terhubung ke server GAS.');
      });
    },

    hangatkan: function (lingkup) {
      if (IS_DEMO) return;
      try {
        var k = 'warm_' + lingkup, t = +sessionStorage.getItem(k) || 0;
        if (Date.now() - t < 240000) return;
        sessionStorage.setItem(k, Date.now());
        fetch(CFG.GAS_API_URL + '?w=' + encodeURIComponent(lingkup), { mode: 'no-cors' }).catch(function () {});
      } catch (e) {}
    }
  };

  // ==========================================================================
  // LAPISAN DATA: SWR CACHE + DEDUPE + EPOCH + TICK BATCHER + PREFETCH
  // ==========================================================================
  var Data = {
    c: {},
    inflight: {},
    epoch: 0,
    dipakai: {},
    antre: null,
    SEGAR: 30000,

    kunci: function (a, p) {
      var kopi = Object.assign({}, p || {});
      delete kopi._fresh;
      return a + '|' + JSON.stringify(kopi);
    },

    ambil: function (a, p, o) {
      o = o || {};
      var k = this.kunci(a, p);
      var e = this.c[k];
      var segar = o.ttl == null ? this.SEGAR : o.ttl;
      this.dipakai[k] = 1;

      if (e && !o.paksa && !e.tulis) {
        if (e.basi || Date.now() - e.t > segar) {
          this._jaringan(a, p, k, true);
        }
        return Promise.resolve(e.d);
      }
      return this._jaringan(a, p, k, false);
    },

    _jaringan: function (a, p, k, latar) {
      var self = this, ep = this.epoch;
      if (this.inflight[k]) return this.inflight[k];

      var pr = this._antre(a, p, latar).then(function (d) {
        delete self.inflight[k];
        if (ep !== self.epoch && latar) return d;
        var lama = self.c[k], h = hashData(d);
        self.c[k] = { d: d, t: Date.now(), h: h };
        self.simpanSesi();
        if (latar && lama && lama.h !== h && self.dipakai[k]) {
          if (window.AppHook && window.AppHook.segarkanDiam) window.AppHook.segarkanDiam();
        }
        return d;
      }, function (er) {
        delete self.inflight[k];
        if (latar) return null;
        throw er;
      });

      this.inflight[k] = pr;
      return pr;
    },

    _antre: function (a, p, diam) {
      var self = this;
      return new Promise(function (ok, gagal) {
        if (!self.antre) {
          self.antre = [];
          setTimeout(function () { self._kirimAntre(); }, 0);
        }
        self.antre.push({ a: a, p: p || {}, ok: ok, gagal: gagal, diam: diam });
      });
    },

    _kirimAntre: function () {
      var q = this.antre;
      this.antre = null;
      while (q && q.length) {
        var paket = q.splice(0, 10);
        if (paket.length === 1) {
          var j = paket[0];
          API.panggil(j.a, j.p, { diam: j.diam }).then(j.ok, j.gagal);
          continue;
        }
        (function (paket) {
          API.panggil('batch', {
            calls: paket.map(function (j) { return { action: j.a, payload: j.p }; })
          }, { diam: paket.every(function (j) { return j.diam; }) }).then(function (hasil) {
            paket.forEach(function (j, i) {
              var r = hasil[i] || {};
              if (r.tokenBaru) API.setAdminToken(r.tokenBaru);
              if (r.ok) j.ok(r.data);
              else j.gagal(new ApiError((r.error || {}).code, (r.error || {}).message));
            });
          }, function (er) {
            paket.forEach(function (j) { j.gagal(er); });
          });
        })(paket);
      }
    },

    setelahTulis: function (minta, hasil) {
      this.epoch++;
      var c = this.c, self = this;
      Object.keys(c).forEach(function (k) { c[k].basi = true; c[k].tulis = true; });
      (hasil || []).forEach(function (r, i) {
        var q = minta && minta[i];
        if (r && r.ok && q) {
          self.c[self.kunci(q[0], q[1])] = { d: r.data, t: Date.now(), h: hashData(r.data) };
        }
      });
      this.simpanSesi();
    },

    hapusSemua: function () {
      this.c = {};
      this.inflight = {};
      this.epoch++;
      try { sessionStorage.removeItem('ev_swr_cache'); } catch (e) {}
    },

    prefetch: function (daftar, segera) {
      var self = this;
      var f = function () {
        daftar.forEach(function (x) {
          var k = self.kunci(x[0], x[1]);
          if (!self.c[k] && !self.inflight[k]) self._jaringan(x[0], x[1] || {}, k, true);
        });
      };
      if (segera) f();
      else if (window.requestIdleCallback) requestIdleCallback(f, { timeout: 2200 });
      else setTimeout(f, 800);
    },

    simpanSesi: debounce(function () {
      try {
        var o = {};
        Object.keys(Data.c)
          .sort(function (a, b) { return Data.c[b].t - Data.c[a].t; })
          .slice(0, 20)
          .forEach(function (k) { o[k] = Data.c[k]; });
        sessionStorage.setItem('ev_swr_cache', JSON.stringify(o));
      } catch (e) {}
    }, 800),

    pulihkanSesi: function () {
      try {
        var o = JSON.parse(sessionStorage.getItem('ev_swr_cache') || '{}');
        Object.keys(o).forEach(function (k) { o[k].basi = true; Data.c[k] = o[k]; });
      } catch (e) {}
    }
  };

  window.API = API;
  window.Data = Data;
  window.Q = function (a, p, o) { return Data.ambil(a, p, o); };
  window.T = function (a, p, o) { return API.panggil(a, p, o); };
})();
