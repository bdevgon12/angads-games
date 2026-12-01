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
  // A soft xylophone / music-box note: a sine with a quieter octave above, quick attack, gentle ring.
  K.mallet = (f, at, vol, len) => {
    if (!on()) return;
    const t = T(at), d = len || 0.5, v = vol || 0.18;
    [[1, 1], [2, 0.25], [3.01, 0.08]].forEach(([m, g]) => {
      const o = ac.createOscillator(), gg = ac.createGain();
      o.type = 'sine'; o.frequency.value = f * m;
      gg.gain.setValueAtTime(0.0001, t); gg.gain.exponentialRampToValueAtTime(v * g, t + 0.008); gg.gain.exponentialRampToValueAtTime(0.0001, t + d / m);
      o.connect(gg).connect(master); o.start(t); o.stop(t + d + 0.05);
    });
  };
  const N = n => 261.63 * Math.pow(2, n / 12);          // semitones above middle C
  const tune = (notes, step, vol, base) => notes.forEach((n, i) => n !== null && K.mallet(N(n + (base || 0)), i * step, vol || 0.16));

  // Every sound is gentle and musical: no imitation voices or growls.
  const r = (a, b) => a + Math.random() * (b - a);
  K.sfx = {
    giggle(p) { const b = Math.round(12 * Math.log2(p || 1)); tune([12, 16, 19, 24, 19, 24], 0.07, 0.11, b); },
    laugh() { tune([7, 12, 16, 12, 16, 19], 0.11, 0.13); },
    whee(p) { K.tone(420 * (p || 1), 1250 * (p || 1), 0, 0.7, 'sine', 0.12); },
    yay() { tune([12, 16, 19, 24], 0.09, 0.14); },
    boing() { K.tone(160, 520, 0, 0.18, 'sine', 0.3); K.tone(520, 300, 0.16, 0.25, 'sine', 0.18); },
    pop() { K.tone(r(600, 900), r(1300, 1700), 0, 0.08, 'sine', 0.25); },
    chime() { [523, 659, 784, 1047].forEach((f, i) => K.mallet(f, i * 0.08, 0.13, 0.8)); },
    twinkle() { [1319, 1568, 2093].forEach((f, i) => K.mallet(f, i * 0.06, 0.07, 0.5)); },
    thump(v) { K.tone(130, 50, 0, 0.18, 'sine', 0.45 * (v || 1)); K.noise(0, 0.06, 900, 0.12 * (v || 1), 0.8, 'lowpass'); },
    step(v) { K.tone(220, 120, 0, 0.07, 'sine', 0.12 * (v || 1)); },
    whoosh() { K.noise(0, 0.5, 400, 0.12, 1.2, 'bandpass', 2400); },
    rustle() { for (let i = 0; i < 5; i++) K.noise(i * 0.07 + r(0, 0.03), 0.12, r(2500, 4500), 0.06, 0.9); },
    chirp() { for (let i = 0; i < 3; i++) K.tone(r(2600, 3000), r(3600, 4200), i * 0.11, 0.07, 'sine', 0.08); },
    birdsong() { const b = r(2800, 3600); for (let i = 0; i < 6; i++) K.tone(b + (i % 2) * 600, b + 1400 - (i % 2) * 500, i * 0.075, 0.06, 'sine', 0.06); },
    clap() { K.noise(0, 0.07, 1400, 0.22, 0.7, 'bandpass'); },
    kiss() { K.tone(1400, 2200, 0, 0.09, 'sine', 0.14); },
    yawn() { tune([12, 9, 5, 0], 0.22, 0.1); },
    sneeze() { K.pop(); },
    snore() { tune([0, null, 0], 0.5, 0.06, -12); },
    splash() { K.noise(0, 0.5, 2500, 0.14, 0.8, 'lowpass', 400); for (let i = 0; i < 4; i++) K.tone(r(700, 1300), r(1500, 2500), 0.05 + i * 0.07, 0.06, 'sine', 0.06); },
    slide() { K.tone(1000, 300, 0, 1.0, 'sine', 0.11); },
    creak() { K.tone(320, 280, 0, 0.25, 'triangle', 0.05); },
    munch() { tune([7, 4, 7, 4], 0.14, 0.08, 12); },
    music() { tune([7, 9, 12, 9, 7, 4, 7], 0.22, 0.12); },
    // each animal has its own little tune instead of an imitation call
    roar() { tune([-5, 0, 4, 7], 0.13, 0.17, -12); },       // lion
    trumpet() { tune([0, 7, 12, 12], 0.12, 0.15); },        // elephant
    monkey() { tune([12, 14, 12, 14, 19], 0.08, 0.13); },
    squawk() { tune([19, 24, 19], 0.07, 0.11); },           // parrot
    ribbit() { tune([0, 0, 7], 0.12, 0.13, -5); },          // frog
    hippo() { tune([0, -5, 0], 0.18, 0.16, -12); },
    neigh() { tune([7, 11, 14, 19], 0.09, 0.13); },         // zebra, horse
    snort() { tune([4, 0], 0.12, 0.1, -5); },
    woof() { tune([7, 7], 0.16, 0.15); },                   // dog
    meow() { tune([12, 16, 12], 0.12, 0.12); },
    growl() { tune([0, 4, 0], 0.15, 0.14, -12); },          // bear
    quack() { tune([9, 9, 9], 0.1, 0.12); },
    squeak() { tune([24, 28], 0.07, 0.09); },
    toot() { K.sfx.trumpet(); },
    moo() { tune([0, -2, -5], 0.22, 0.14, -12); },
  };
  K.pop = K.sfx.pop;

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
