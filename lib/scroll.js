// Endless side-scrolling SVG world, shared by Jungle Walk and Play Park.
// The world is built in chunks from a seeded random generator, so it never ends and never repeats exactly.
// Layers scroll at different speeds (parallax). Swipe to scroll, tap things to play; when left alone it drifts slowly.
(function () {
  if (window.AGScroll) return;
  const NS = 'http://www.w3.org/2000/svg';
  window.AGScroll = function (o) {
    const svg = o.svg, VH = 600;
    let vw = 1000, scale = 1;
    const layers = o.layers.map(L => {
      const g = document.createElementNS(NS, 'g');
      if (L.passive) g.setAttribute('pointer-events', 'none');
      svg.appendChild(g);
      return Object.assign({ chunks: new Map(), seed: 1 }, L, { g });
    });
    const top = document.createElementNS(NS, 'g'); svg.appendChild(top);   // screen-fixed layer (birds, effects)
    let cam = o.start || 0, vel = 0, auto = 0, idleSince = performance.now(), last = performance.now();
    let down = null, dragging = false;

    function resize() { scale = innerHeight / VH; vw = innerWidth / scale; svg.setAttribute('viewBox', `0 0 ${vw} ${VH}`); }
    function ensure(L) {
      const cx = cam * L.p, a = Math.floor((cx - 150) / L.w), b = Math.floor((cx + vw + 150) / L.w);
      for (let k = a; k <= b; k++) if (!L.chunks.has(k)) {
        const g = document.createElementNS(NS, 'g');
        g.setAttribute('transform', `translate(${k * L.w},0)`);
        g.innerHTML = L.gen(k, AGKit.rng(k * 7919 + L.seed * 104729 + 13));
        L.g.appendChild(g); L.chunks.set(k, g);
      }
      for (const [k, g] of L.chunks) if (k < a - 1 || k > b + 1) { g.remove(); L.chunks.delete(k); }
    }
    function frame(t) {
      const dt = Math.min(0.05, (t - last) / 1000); last = t;
      if (!dragging) {
        cam += vel * dt; vel *= Math.pow(0.04, dt); if (Math.abs(vel) < 4) vel = 0;
        const target = (t - idleSince > (o.idleMs || 6000) && !(o.paused && o.paused())) ? (o.auto || 16) : 0;
        auto += (target - auto) * Math.min(1, dt * 0.6); cam += auto * dt;
      }
      for (const L of layers) { L.g.setAttribute('transform', `translate(${(-cam * L.p).toFixed(1)},0)`); ensure(L); }
      o.onFrame && o.onFrame(t, dt, cam, vw);
      requestAnimationFrame(frame);
    }
    const pt = e => ({ x: e.clientX / scale, y: e.clientY / scale, cx: e.clientX, cy: e.clientY });
    svg.addEventListener('pointerdown', e => {
      if (down) return;
      down = { id: e.pointerId, x: e.clientX, y: e.clientY, cam, t: performance.now(), target: e.target, hist: [[performance.now(), e.clientX]] };
      dragging = false; vel = 0; auto = 0; idleSince = performance.now();
      try { svg.setPointerCapture(e.pointerId); } catch (_) {}
    });
    svg.addEventListener('pointermove', e => {
      if (!down || e.pointerId !== down.id) return;
      if (!dragging && Math.hypot(e.clientX - down.x, e.clientY - down.y) > 12) dragging = true;
      if (dragging) {
        cam = down.cam - (e.clientX - down.x) / scale;
        down.hist.push([performance.now(), e.clientX]); if (down.hist.length > 6) down.hist.shift();
      }
    });
    const up = e => {
      if (!down || e.pointerId !== down.id) return;
      if (dragging) {
        const h = down.hist, a = h[0], b = h[h.length - 1], dt = (b[0] - a[0]) / 1000;
        vel = dt > 0 ? Math.max(-2500, Math.min(2500, -(b[1] - a[1]) / dt / scale)) : 0;
      } else if (e.type === 'pointerup') {
        const ent = down.target && down.target.closest ? down.target.closest('[data-kind]') : null;
        o.onTap && o.onTap(ent, pt(e));
      }
      down = null; dragging = false; idleSince = performance.now();
    };
    svg.addEventListener('pointerup', up); svg.addEventListener('pointercancel', up);
    addEventListener('resize', resize); resize();
    requestAnimationFrame(t => { last = t; frame(t); });
    const api = { top, get cam() { return cam; }, get vw() { return vw; }, scale: () => scale, nudge(v) { vel += v; idleSince = performance.now(); }, jump(x) { cam = x; vel = 0; } };
    if (/debug/.test(location.hash)) window.__world = api;
    return api;
  };
})();
