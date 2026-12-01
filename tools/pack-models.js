// Converts Quaternius .gltf animals (embedded base64) into compact .glb files for Animal Friend:
// keeps the mesh, skin and the gentle animations only, and drops everything else.
// Usage: node tools/pack-models.js <folder with .gltf files>
const fs = require('fs'), path = require('path');
const SRC = process.argv[2], OUT = path.join(__dirname, '..', 'models');
const ANIMALS = { ShibaInu: 'puppy', Husky: 'husky', Fox: 'fox', Horse: 'horse', Horse_White: 'pony', Cow: 'cow', Donkey: 'donkey', Alpaca: 'alpaca', Deer: 'deer' };
const KEEP = /^(Idle|Idle_2|Idle_2_HeadLow|Idle_Headlow|Idle_HitReact1|Idle_HitReact2|Eating|Walk|Gallop|Gallop_Jump|Jump_ToIdle|Jump_toIdle)$/;
const SIZE = { 5120: 1, 5121: 1, 5122: 2, 5123: 2, 5125: 4, 5126: 4 }, COMP = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };
for (const [file, id] of Object.entries(ANIMALS)) {
  const g = JSON.parse(fs.readFileSync(path.join(SRC, file + '.gltf'), 'utf8'));
  const bin = Buffer.from(g.buffers[0].uri.split(',')[1], 'base64');
  g.animations = g.animations.filter(a => KEEP.test(a.name)).map(a => ({ ...a, name: a.name.replace('toIdle', 'ToIdle').replace('Idle_Headlow', 'Idle_2_HeadLow') }));
  // thin out the animations: drop keyframes that a straight line between neighbours already gives,
  // collapse bones that never move to a single key, and store rotations as 16-bit numbers
  const read = i => { const acc = g.accessors[i], bv = g.bufferViews[acc.bufferView], n = acc.count * COMP[acc.type];
    return { acc, vals: Array.from(new Float32Array(bin.buffer.slice(bin.byteOffset + (bv.byteOffset || 0) + (acc.byteOffset || 0), bin.byteOffset + (bv.byteOffset || 0) + (acc.byteOffset || 0) + n * 4))) }; };
  const extra = [];   // new accessors appended after the originals: [{type, componentType, normalized, data(Buffer), count, min, max}]
  const seen = new Map();   // identical keyframe data (very common: bones that never move) is stored once
  const addAcc = a => { const k = a.componentType + a.type + a.data.toString('base64'); if (seen.has(k)) return seen.get(k);
    extra.push(a); const i = g.accessors.length + extra.length - 1; seen.set(k, i); return i; };
  g.animations.forEach(an => an.channels.forEach(c => {
    const sm = an.samplers[c.sampler], path = c.target.path, nc = path === 'rotation' ? 4 : 3;
    const T = read(sm.input).vals, V = read(sm.output).vals, n = T.length, eps = path === 'rotation' ? 0.0007 : 0.0008;
    const at = i => V.slice(i * nc, i * nc + nc);
    const err = (a, b, i) => { const k = (T[i] - T[a]) / (T[b] - T[a] || 1), A = at(a), B = at(b), X = at(i); return Math.max(...X.map((x, j) => Math.abs(A[j] + (B[j] - A[j]) * k - x))); };
    let keep = [0];
    for (let i = 1; i < n - 1; i++) { const last = keep[keep.length - 1]; let ok = true; for (let j = last + 1; j <= i; j++) if (err(last, i + 1, j) > eps) { ok = false; break; } if (!ok) keep.push(i); }
    if (n > 1) keep.push(n - 1);
    if (keep.length === 2 && err(0, n - 1, 0) < eps && Math.max(...Array.from({ length: n }, (_, i) => err(0, 0, i))) < eps) keep = [0];
    const times = Buffer.from(new Float32Array(keep.map(i => T[i])).buffer);
    const input = addAcc({ componentType: 5126, type: 'SCALAR', count: keep.length, min: [T[keep[0]]], max: [T[keep[keep.length - 1]]], data: times });
    let out;
    if (path === 'rotation') { const q = new Int16Array(keep.length * 4); keep.forEach((i, k) => at(i).forEach((v, j) => q[k * 4 + j] = Math.round(Math.max(-1, Math.min(1, v)) * 32767)));
      out = addAcc({ componentType: 5122, normalized: true, type: 'VEC4', count: keep.length, data: Buffer.from(q.buffer) }); }
    else out = addAcc({ componentType: 5126, type: 'VEC3', count: keep.length, data: Buffer.from(new Float32Array(keep.flatMap(i => at(i))).buffer) });
    an.samplers.push({ input, output: out, interpolation: 'LINEAR' }); c.sampler = an.samplers.length - 1;
  }));
  g.animations.forEach(an => { const usedS = [...new Set(an.channels.map(c => c.sampler))]; const m = new Map(usedS.map((s, i) => [s, i])); an.samplers = usedS.map(s => an.samplers[s]); an.channels.forEach(c => c.sampler = m.get(c.sampler)); });
  // collect the accessors still in use and pack their bytes tightly into one new buffer
  const used = new Set();
  g.meshes.forEach(m => m.primitives.forEach(p => { Object.values(p.attributes).forEach(i => used.add(i)); used.add(p.indices); }));
  g.skins.forEach(s => used.add(s.inverseBindMatrices));
  g.animations.forEach(a => a.samplers.forEach(s => { used.add(s.input); used.add(s.output); }));
  const remap = new Map(), accessors = [], views = [], parts = []; let off = 0;
  [...used].sort((a, b) => a - b).forEach(i => {
    let acc, data;
    if (i >= g.accessors.length) { const e = extra[i - g.accessors.length]; data = e.data; acc = { ...e }; delete acc.data; }
    else { acc = g.accessors[i]; const bv = g.bufferViews[acc.bufferView], es = SIZE[acc.componentType] * COMP[acc.type];
      const stride = bv.byteStride || es, start = (bv.byteOffset || 0) + (acc.byteOffset || 0); data = Buffer.alloc(es * acc.count);
      for (let k = 0; k < acc.count; k++) bin.copy(data, k * es, start + k * stride, start + k * stride + es); }
    const pad = (4 - (off % 4)) % 4; if (pad) { parts.push(Buffer.alloc(pad)); off += pad; }
    views.push({ buffer: 0, byteOffset: off, byteLength: data.length }); parts.push(data); off += data.length;
    remap.set(i, accessors.length); accessors.push({ ...acc, bufferView: views.length - 1, byteOffset: 0 });
  });
  g.meshes.forEach(m => m.primitives.forEach(p => { for (const k in p.attributes) p.attributes[k] = remap.get(p.attributes[k]); p.indices = remap.get(p.indices); }));
  g.skins.forEach(s => s.inverseBindMatrices = remap.get(s.inverseBindMatrices));
  g.animations.forEach(a => a.samplers.forEach(s => { s.input = remap.get(s.input); s.output = remap.get(s.output); }));
  const body = Buffer.concat(parts);
  Object.assign(g, { accessors, bufferViews: views, buffers: [{ byteLength: body.length }] });
  let json = Buffer.from(JSON.stringify(g)); json = Buffer.concat([json, Buffer.alloc((4 - json.length % 4) % 4, 0x20)]);
  const binPad = Buffer.concat([body, Buffer.alloc((4 - body.length % 4) % 4)]);
  const head = Buffer.alloc(12); head.writeUInt32LE(0x46546C67, 0); head.writeUInt32LE(2, 4); head.writeUInt32LE(12 + 8 + json.length + 8 + binPad.length, 8);
  const ch = (buf, type) => { const h = Buffer.alloc(8); h.writeUInt32LE(buf.length, 0); h.writeUInt32LE(type, 4); return Buffer.concat([h, buf]); };
  fs.writeFileSync(path.join(OUT, id + '.glb'), Buffer.concat([head, ch(json, 0x4E4F534A), ch(binPad, 0x004E4942)]));
  console.log(id.padEnd(7), (fs.statSync(path.join(OUT, id + '.glb')).size / 1024).toFixed(0) + ' KB', 'joints', g.skins[0].joints.length, '|', g.animations.map(a => a.name).join(' '));
}
