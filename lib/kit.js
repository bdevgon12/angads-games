// Shared helpers for the newer games: gentle synthesized sound effects, settings,
// a seeded random generator, and the "press and hold" grown-ups panel (top-right corner).
(function () {
  if (window.AGKit) return;
  const K = window.AGKit = { soundOn: true };

  /* ---------- settings (localStorage, on this device only) ---------- */
  K.load = (key, defaults) => {
    const o = Object.assign({}, defaults);
    try { Object.assign(o, JSON.parse(localStorage.getItem(key) || '{}')); } catch (e) {}
    return o;
  };
  K.save = (key, obj) => { try { localStorage.setItem(key, JSON.stringify(obj)); return true; } catch (e) { return false; } };

  /* ---------- seeded random ---------- */
  K.rng = seed => {
    let a = (seed * 2654435761) >>> 0;
    const r = () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    r.range = (lo, hi) => lo + r() * (hi - lo);
    r.int = (lo, hi) => Math.floor(lo + r() * (hi - lo + 1));
    r.pick = arr => arr[Math.floor(r() * arr.length)];
    r.chance = p => r() < p;
    return r;
  };
  K.pick = arr => arr[Math.floor(Math.random() * arr.length)];

  /* ---------- sound ---------- */
  let ac = null, master = null;
  K.audio = () => {
    if (ac) { if (ac.state === 'suspended') ac.resume(); return ac; }
    try {
      ac = new (window.AudioContext || window.webkitAudioContext)();
      master = ac.createGain(); master.gain.value = 0.5;
      const comp = ac.createDynamicsCompressor();
      master.connect(comp).connect(ac.destination);
    } catch (e) { ac = null; }
    return ac;
  };
  addEventListener('pointerdown', () => K.audio(), true);
  const on = () => K.soundOn && ac && ac.state !== 'closed';
  const T = d => ac.currentTime + (d || 0);
  function env(g, t, d, vol, att) {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + (att || Math.min(0.03, d / 3)));
    g.gain.exponentialRampToValueAtTime(0.0001, t + d);
  }
  // A pitched tone gliding from f0 to f1.
  K.tone = (f0, f1, at, d, type, vol) => {
    if (!on()) return;
    const t = T(at), o = ac.createOscillator(), g = ac.createGain();
    o.type = type || 'sine';
    o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + d);
    env(g, t, d, vol || 0.2); o.connect(g).connect(master); o.start(t); o.stop(t + d + 0.05);
  };
  let noiseBuf = null;
  // Filtered noise burst (rustles, splashes, claps, whooshes). f1 lets the filter sweep.
  K.noise = (at, d, f0, vol, q, type, f1) => {
    if (!on()) return;
    if (!noiseBuf) { noiseBuf = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate); const c = noiseBuf.getChannelData(0); for (let i = 0; i < c.length; i++) c[i] = Math.random() * 2 - 1; }
    const t = T(at), s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
    s.buffer = noiseBuf; f.type = type || 'bandpass'; f.Q.value = q || 1;
    f.frequency.setValueAtTime(f0, t); if (f1) f.frequency.exponentialRampToValueAtTime(f1, t + d);
    env(g, t, d, vol || 0.2); s.connect(f).connect(g).connect(master); s.start(t, Math.random()); s.stop(t + d + 0.05);
  };
  // A voice-like syllable: a buzzy source shaped by two vowel formants ("hee", "ha", "oo"...).
  const VOWELS = { ee: [300, 2300], ih: [400, 2000], eh: [550, 1800], ah: [750, 1200], oh: [500, 900], oo: [330, 870], uh: [600, 1150], m: [250, 900] };
  K.syll = (at, d, f0, f1, vowel, vol) => {
    if (!on()) return;
    const t = T(at), o = ac.createOscillator(), vib = ac.createOscillator(), vg = ac.createGain(), g = ac.createGain();
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(40, f1), t + d);
    vib.frequency.value = 6; vg.gain.value = f0 * 0.02; vib.connect(vg).connect(o.frequency);
    const fm = VOWELS[vowel] || VOWELS.ah;
    fm.forEach((fr, i) => {
      const bp = ac.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = fr; bp.Q.value = i ? 9 : 5;
      const fg = ac.createGain(); fg.gain.value = i ? 0.6 : 1; o.connect(bp).connect(fg).connect(g);
    });
    env(g, t, d, (vol || 0.25) * 2.2, 0.015); g.connect(master);
    o.start(t); vib.start(t); o.stop(t + d + 0.05); vib.stop(t + d + 0.05);
  };

  // A rough animal voice: a buzzy source whose pitch follows `pts` ([[time, Hz], ...]), with random
  // jitter for growl, breath noise, vocal-tract formants and a little distortion. Used for the realistic animal calls.
  let curve = null;
  K.animal = (at, d, pts, o) => {
    if (!on()) return;
    o = o || {};
    const t = T(at), out = ac.createGain(), src = ac.createOscillator();
    src.type = o.wave || 'sawtooth';
    src.frequency.setValueAtTime(pts[0][1], t);
    pts.slice(1).forEach(([pt, f]) => src.frequency.linearRampToValueAtTime(f, t + pt));
    if (!noiseBuf) { noiseBuf = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate); const c = noiseBuf.getChannelData(0); for (let i = 0; i < c.length; i++) c[i] = Math.random() * 2 - 1; }
    // pitch jitter: slow noise wobbling the frequency (the "growl")
    const jn = ac.createBufferSource(), jf = ac.createBiquadFilter(), jg = ac.createGain();
    jn.buffer = noiseBuf; jn.loop = true; jf.type = 'lowpass'; jf.frequency.value = o.rough || 30; jg.gain.value = pts[0][1] * (o.jitter == null ? 0.08 : o.jitter) * 4;
    jn.connect(jf).connect(jg).connect(src.frequency);
    // breath noise
    const bn = ac.createBufferSource(), bf = ac.createBiquadFilter(), bg = ac.createGain();
    bn.buffer = noiseBuf; bn.loop = true; bf.type = 'bandpass'; bf.frequency.value = o.breathF || 1200; bf.Q.value = 0.7; bg.gain.value = o.noise == null ? 0.3 : o.noise;
    bn.connect(bf).connect(bg);
    const sum = ac.createGain(); sum.gain.value = 1;
    (o.formants || [[500, 4], [1200, 6]]).forEach(([f, q], i) => { const b = ac.createBiquadFilter(); b.type = 'bandpass'; b.frequency.value = f; b.Q.value = q; const g = ac.createGain(); g.gain.value = i ? 0.7 : 1.2; src.connect(b).connect(g).connect(sum); });
    bg.connect(sum);
    if (!curve) { curve = new Float32Array(1024); for (let i = 0; i < 1024; i++) { const x = i / 512 - 1; curve[i] = Math.tanh(x * 3); } }
    const sh = ac.createWaveShaper(); sh.curve = curve; const pre = ac.createGain(); pre.gain.value = o.drive || 2.5;
    const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = o.lp || 4000;
    sum.connect(pre).connect(sh).connect(lp).connect(out);
    const v = o.vol || 0.3, a = o.attack || 0.06, rel = o.release || 0.2;
    out.gain.setValueAtTime(0.0001, t); out.gain.exponentialRampToValueAtTime(v, t + a);
    out.gain.setValueAtTime(v, Math.max(t + a, t + d - rel)); out.gain.exponentialRampToValueAtTime(0.0001, t + d);
    out.connect(master);
    [src, jn, bn].forEach(n => { n.start(t); n.stop(t + d + 0.05); });
  };

  const r = (a, b) => a + Math.random() * (b - a);
  K.sfx = {
    giggle(p) { p = p || 1; for (let i = 0; i < 6; i++) { const f = (560 - i * 22) * p * r(0.95, 1.08); K.syll(i * 0.12, 0.075, f, f * 0.9, 'ee', 0.22); K.noise(i * 0.12 + 0.07, 0.05, 2500, 0.03, 1); } },
    laugh(p) { p = p || 1; for (let i = 0; i < 4; i++) { const f = (420 - i * 25) * p; K.syll(i * 0.2, 0.14, f, f * 0.85, 'ah', 0.24); K.noise(i * 0.2 + 0.13, 0.07, 1800, 0.04, 1); } },
    whee(p) { p = p || 1; K.syll(0, 0.75, 420 * p, 820 * p, 'ee', 0.2); },
    yay(p) { p = p || 1; K.syll(0, 0.18, 380 * p, 520 * p, 'eh', 0.2); K.syll(0.2, 0.35, 520 * p, 430 * p, 'ee', 0.2); },
    boing() { K.tone(160, 520, 0, 0.18, 'sine', 0.3); K.tone(520, 300, 0.16, 0.25, 'sine', 0.18); },
    pop() { K.tone(r(600, 900), r(1300, 1700), 0, 0.08, 'sine', 0.25); },
    chime() { [523, 659, 784, 1047].forEach((f, i) => K.tone(f, f, i * 0.08, 0.5, 'sine', 0.12)); },
    twinkle() { [1319, 1568, 2093].forEach((f, i) => K.tone(f, f, i * 0.06, 0.35, 'sine', 0.07)); },
    thump(v) { K.tone(130, 50, 0, 0.18, 'sine', 0.45 * (v || 1)); K.noise(0, 0.06, 900, 0.12 * (v || 1), 0.8, 'lowpass'); },
    whoosh() { K.noise(0, 0.5, 400, 0.18, 1.2, 'bandpass', 2400); },
    rustle() { for (let i = 0; i < 5; i++) K.noise(i * 0.07 + r(0, 0.03), 0.12, r(2500, 4500), 0.07, 0.9); },
    chirp() { for (let i = 0; i < 3; i++) K.tone(r(2600, 3000), r(3600, 4200), i * 0.11, 0.07, 'sine', 0.09); },
    clap() { K.noise(0, 0.07, 1400, 0.3, 0.7, 'bandpass'); },
    kiss() { K.noise(0, 0.05, 3000, 0.15, 2); K.syll(0.05, 0.22, 330, 300, 'm', 0.15); },
    yawn() { K.syll(0, 1.1, 330, 200, 'ah', 0.16); },
    sneeze() { K.syll(0, 0.35, 380, 560, 'ah', 0.16); K.noise(0.42, 0.22, 2600, 0.3, 0.6, 'highpass'); },
    snore() { K.noise(0, 0.9, 260, 0.08, 3, 'bandpass', 180); },
    splash() { K.noise(0, 0.6, 2500, 0.2, 0.8, 'lowpass', 400); for (let i = 0; i < 4; i++) K.tone(r(700, 1300), r(1500, 2500), 0.05 + i * 0.07, 0.06, 'sine', 0.06); },
    slide() { K.tone(700, 260, 0, 1.1, 'sine', 0.12); },
    creak() { K.tone(320, 280, 0, 0.25, 'triangle', 0.05); },
    music() { [392, 440, 523, 440, 392, 330, 392].forEach((f, i) => K.tone(f, f, i * 0.22, 0.2, 'triangle', 0.1)); },
    // animal calls, shaped to sound like the real animals (but never startling-loud)
    roar() { K.animal(0, 2.1, [[0, 105], [0.45, 150], [1.2, 125], [2.1, 70]], { formants: [[300, 3], [700, 4], [1500, 6]], jitter: 0.14, rough: 28, noise: 0.6, breathF: 600, vol: 0.5, lp: 2400, drive: 4, attack: 0.35, release: 0.7 });
      K.animal(2.3, 0.4, [[0, 95], [0.4, 70]], { formants: [[280, 3], [650, 4]], jitter: 0.15, rough: 25, noise: 0.5, breathF: 500, vol: 0.35, lp: 1800, drive: 4 });
      K.animal(2.85, 0.35, [[0, 90], [0.35, 65]], { formants: [[280, 3], [650, 4]], jitter: 0.15, rough: 25, noise: 0.5, breathF: 500, vol: 0.28, lp: 1800, drive: 4 }); },
    trumpet() { K.animal(0, 1.35, [[0, 380], [0.12, 880], [0.9, 840], [1.35, 560]], { formants: [[1100, 3], [2400, 4], [3600, 6]], jitter: 0.05, rough: 70, noise: 0.35, breathF: 2500, vol: 0.38, lp: 6500, drive: 5, attack: 0.04, release: 0.35 }); },
    monkey() { [0, 0.18, 0.36, 0.54].forEach((d, i) => K.animal(d, 0.15, [[0, 420 + i * 70], [0.15, 760 + i * 90]], { formants: [[330, 5], [900, 6]], jitter: 0.02, noise: 0.08, vol: 0.28, drive: 1.5, attack: 0.02, release: 0.05 }));
      [0.8, 1.05, 1.3].forEach(d => K.animal(d, 0.2, [[0, 1250], [0.2, 900]], { formants: [[1300, 3], [2600, 4]], jitter: 0.1, rough: 120, noise: 0.5, breathF: 2600, vol: 0.24, drive: 4, attack: 0.02, release: 0.08 })); },
    squawk() { [0, 0.34].forEach(d => K.animal(d, 0.24, [[0, 1700], [0.08, 2100], [0.24, 1350]], { formants: [[2200, 3], [3400, 4]], jitter: 0.18, rough: 220, noise: 0.5, breathF: 3000, vol: 0.22, drive: 6, attack: 0.01, release: 0.08 })); },
    ribbit() { [0, 0.3].forEach(d => K.animal(d, 0.22, [[0, 24], [0.22, 20]], { wave: 'square', formants: [[650, 4], [1500, 5]], jitter: 0.05, noise: 0.15, vol: 0.4, drive: 3, attack: 0.01, release: 0.05 }));
      K.animal(0.62, 0.14, [[0, 28], [0.14, 22]], { wave: 'square', formants: [[700, 4], [1600, 5]], jitter: 0.05, noise: 0.15, vol: 0.3, drive: 3, attack: 0.01, release: 0.04 }); },
    hippo() { [0, 0.34, 0.66, 0.96].forEach((d, i) => K.animal(d, 0.26, [[0, 95 - i * 5], [0.26, 75 - i * 5]], { formants: [[260, 3], [620, 4]], jitter: 0.12, rough: 22, noise: 0.5, breathF: 400, vol: 0.42 - i * 0.05, lp: 1400, drive: 4, attack: 0.03, release: 0.1 })); },
    neigh() { [0, 0.2, 0.4, 0.62].forEach((d, i) => K.animal(d, 0.15, [[0, 700 - i * 30], [0.15, 480]], { formants: [[850, 4], [1500, 5]], jitter: 0.1, rough: 90, noise: 0.35, breathF: 1500, vol: 0.26, drive: 3, attack: 0.01, release: 0.05 })); },
    munch() { for (let i = 0; i < 4; i++) K.noise(i * 0.15, 0.06, 1800, 0.12, 1.5); },
    snort() { K.noise(0, 0.35, 600, 0.3, 0.8, 'lowpass', 250); K.noise(0.45, 0.25, 700, 0.2, 0.8, 'lowpass', 300); },
    birdsong() { const b = r(2800, 3600); for (let i = 0; i < 6; i++) K.tone(b + (i % 2) * 600, b + 1400 - (i % 2) * 500, i * 0.075, 0.06, 'sine', 0.07); K.tone(b * 1.2, b * 0.8, 0.5, 0.25, 'sine', 0.06); },
    woof() { [0, 0.28].forEach(d => K.animal(d, 0.18, [[0, 320], [0.05, 360], [0.18, 220]], { formants: [[550, 3], [1150, 5]], jitter: 0.1, rough: 60, noise: 0.5, breathF: 900, vol: 0.38, drive: 4, attack: 0.01, release: 0.07 })); },
    meow() { K.animal(0, 0.75, [[0, 460], [0.25, 720], [0.75, 480]], { formants: [[750, 5], [1600, 6]], jitter: 0.03, rough: 40, noise: 0.15, vol: 0.28, drive: 2, attack: 0.05, release: 0.3 }); },
    growl() { K.animal(0, 1.0, [[0, 95], [0.4, 115], [1.0, 80]], { formants: [[300, 3], [650, 4]], jitter: 0.12, rough: 25, noise: 0.45, breathF: 500, vol: 0.32, lp: 1800, drive: 3, attack: 0.15, release: 0.35 }); },
    quack() { [0, 0.26].forEach(d => K.animal(d, 0.2, [[0, 560], [0.2, 430]], { formants: [[950, 7], [2300, 8]], jitter: 0.05, rough: 80, noise: 0.3, breathF: 2000, vol: 0.3, drive: 4, attack: 0.01, release: 0.07 })); },
    squeak() { K.tone(1500, 2200, 0, 0.09, 'sine', 0.12); K.tone(1600, 2300, 0.12, 0.09, 'sine', 0.12); },
    toot() { K.sfx.trumpet(); },
    hiss() { K.noise(0, 0.5, 5000, 0.06, 2); },
  };

  /* ---------- grown-ups panel: press and hold the dots, top-right ---------- */
  K.panel = function (opts) {
    const css = document.createElement('style');
    css.textContent = `
#agGrown{position:fixed;top:calc(10px + env(safe-area-inset-top));right:10px;width:48px;height:48px;border-radius:50%;z-index:50;
  background:rgba(255,255,255,.55);display:grid;place-items:center;touch-action:none;-webkit-user-select:none;user-select:none}
#agGrown svg{position:absolute;inset:-2px;width:52px;height:52px;transform:rotate(-90deg)}
#agGrown circle{fill:none;stroke:#7a8b6d;stroke-width:4;stroke-dasharray:138;stroke-dashoffset:138}
#agGrown i{width:16px;height:4px;background:radial-gradient(circle,rgba(77,74,68,.5) 2px,transparent 2.5px) 0 0/6px 4px repeat-x}
#agPanel{position:fixed;inset:0;z-index:60;background:rgba(77,74,68,.35);-webkit-backdrop-filter:blur(6px);backdrop-filter:blur(6px);display:none;place-items:center;padding:16px;overflow:auto}
#agPanel.open{display:grid}
#agPanel .card{width:min(460px,100%);background:#f8f3ea;color:#4d4a44;border-radius:24px;padding:22px;box-shadow:0 20px 50px rgba(0,0,0,.2);font:16px/1.45 Nunito,system-ui,sans-serif}
#agPanel h2{margin:0;font:800 28px/1.1 Nunito,system-ui}
#agPanel p{margin:4px 0 12px;color:#8a847a;font-size:15px}
#agPanel .lbl{display:block;font-weight:800;margin-top:14px;font-size:15px}
#agPanel .chips{display:flex;flex-wrap:wrap;gap:8px;margin-top:8px}
#agPanel .chip{min-height:44px;padding:0 14px;border-radius:999px;border:2px solid #e4dccd;background:#fff;font:700 15px Nunito,system-ui;color:#8a847a;cursor:pointer;display:inline-flex;align-items:center;gap:6px}
#agPanel .chip[aria-pressed=true]{background:#7a8b6d;border-color:#7a8b6d;color:#fff}
#agPanel .btn{display:flex;align-items:center;justify-content:center;width:100%;min-height:50px;margin-top:10px;border:0;border-radius:14px;background:#e4dccd;color:#4d4a44;font:800 17px Nunito,system-ui;cursor:pointer}
#agPanel .btn.main{background:#7a8b6d;color:#fff}
#agPanel input[type=text]{width:100%;min-height:46px;margin-top:8px;border:2px solid #e4dccd;border-radius:12px;padding:0 12px;font:700 17px Nunito,system-ui;color:#4d4a44;background:#fff}
#agPanel small{display:block;margin-top:12px;color:#8a847a;font-size:13px}
#agPanel :focus-visible{outline:3px solid #8fa3ae;outline-offset:2px}`;
    document.head.appendChild(css);
    const grown = document.createElement('div');
    grown.id = 'agGrown'; grown.setAttribute('aria-label', 'Grown-ups: press and hold');
    grown.innerHTML = '<svg viewBox="0 0 48 48"><circle cx="24" cy="24" r="22"/></svg><i></i>';
    const panel = document.createElement('div');
    panel.id = 'agPanel'; panel.setAttribute('role', 'dialog');
    panel.innerHTML = `<div class="card"><h2>${opts.title}</h2><p>${opts.intro || ''}</p>${opts.body || ''}
      <div class="chips"><button class="chip" data-t="sound"></button></div>
      <button class="btn main" data-close>Start playing</button>
      <small>To come back here, press and hold the dots in the top corner. To go back to all games, press and hold the house.</small></div>`;
    document.body.append(grown, panel);
    const ring = grown.querySelector('circle');
    const S = opts.settings;
    function paint() {
      panel.querySelector('[data-t=sound]').textContent = 'Sounds: ' + (S.sound ? 'on' : 'off');
      panel.querySelector('[data-t=sound]').setAttribute('aria-pressed', S.sound);
      K.soundOn = S.sound;
    }
    panel.querySelectorAll('[data-t]').forEach(b => b.onclick = () => { const k = b.dataset.t; S[k] = !S[k]; paint(); opts.save(); });
    const api = {
      el: panel,
      open() { paint(); opts.onOpen && opts.onOpen(panel); panel.classList.add('open'); },
      close() { panel.classList.remove('open'); opts.onClose && opts.onClose(); },
      isOpen: () => panel.classList.contains('open'),
    };
    panel.querySelector('[data-close]').onclick = api.close;
    let start = 0, raf = 0;
    const tick = () => { const k = Math.min(1, (performance.now() - start) / 900); ring.style.strokeDashoffset = 138 * (1 - k); if (k >= 1) { end(); api.open(); } else raf = requestAnimationFrame(tick); };
    const end = () => { cancelAnimationFrame(raf); ring.style.strokeDashoffset = 138; };
    grown.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); start = performance.now(); tick(); });
    ['pointerup', 'pointerleave', 'pointercancel'].forEach(t => grown.addEventListener(t, end));
    paint();
    return api;
  };

  document.addEventListener('contextmenu', e => e.preventDefault());
})();
