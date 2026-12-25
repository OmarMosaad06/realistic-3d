// Modelling helpers. Every one of them rounds its edges, because an edge with no radius never
// catches light, and that is the first thing that makes a model look computer-made.
// Units are yours to pick; keep one per project and say it in a comment.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeVertices, mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// How finely everything below is divided. 1 is for pages and pictures. Call setDetail before build() for lighter models:
// 'game' for props seen up close in a game, 'mobile' for phones and crowds, 'chunky' for a deliberate low-poly look.
// It builds clean light shapes from the start, which beats squashing a heavy model afterwards.
let K = 1; export const setDetail = d => { K = { full: 1, game: .32, mobile: .18, chunky: .12 }[d] ?? d; };
const div = (n, least = 3) => K === 1 ? n : Math.max(least, Math.round(n * K));
export const V = (x, y, z) => new THREE.Vector3(x, y, z);
export const rng = seed => { let s = seed * 7919 % 2147483646 + 1; return () => (s = s * 16807 % 2147483647) / 2147483647; };

export function add(parent, geometry, material, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geometry, material);
  m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; parent?.add(m);
  return m;
}

// Box standing on y.
export function box(parent, material, w, h, d, x = 0, y = 0, z = 0, r = Math.min(w, h, d) * .12) {
  const max = Math.min(w, h, d) / 2.02;
  return add(parent, new RoundedBoxGeometry(w, h, d, K < 1 ? 1 : r > max * .4 ? 5 : 3, Math.min(r, max)), material, x, y + h / 2, z);
}

// Rounds the corners of a [[x, y], ...] outline and adds a holding point beside each curve, so flat
// faces stay flat in the shading instead of picking up a gradient from the bend.
export function fillet(points, r, closed = false, steps = K < .3 ? 1 : K < 1 ? 2 : 5) {
  const n = points.length, out = [];
  for (let i = 0; i < n; i++) {
    const b = points[i];
    if (!closed && (i === 0 || i === n - 1)) { out.push([b[0], b[1]]); continue; }
    const a = points[(i - 1 + n) % n], c = points[(i + 1) % n], la = Math.hypot(a[0] - b[0], a[1] - b[1]), lc = Math.hypot(c[0] - b[0], c[1] - b[1]);
    const k = Math.min(b[2] ?? r, la * .45, lc * .45);
    if (k < 1e-5) { out.push([b[0], b[1]]); continue; }
    const at = (q, l, d) => [b[0] + (q[0] - b[0]) / l * d, b[1] + (q[1] - b[1]) / l * d], p = at(a, la, k), q = at(c, lc, k);
    if (la > k * 2.4) out.push(at(a, la, Math.min(k * 1.25, la * .49)));
    for (let j = 0; j <= steps; j++) { const t = j / steps, u = 1 - t; out.push([u * u * p[0] + 2 * u * t * b[0] + t * t * q[0], u * u * p[1] + 2 * u * t * b[1] + t * t * q[1]]); }
    if (lc > k * 2.4) out.push(at(c, lc, Math.min(k * 1.25, lc * .49)));
  }
  return out;
}

// Anything turned: cups, knobs, wheels, bottles, lamp bases. profile = [[radius, height], ...], in either
// direction. Give a point a third number to set its own corner radius.
export function turned(parent, material, profile, { r = .02, seg = 64, x = 0, y = 0, z = 0 } = {}) {
  let p = fillet(profile, r);
  // Outlines must run counter-clockwise or the surface faces inwards and renders black.
  const area = p.reduce((s, [a, b], i) => { const [c, d] = p[(i + 1) % p.length]; return s + a * d - b * c; }, 0);
  if (area < 0) p = p.reverse();
  return add(parent, new THREE.LatheGeometry(p.map(([a, b]) => new THREE.Vector2(Math.max(a, 0), b)), div(seg, 8)), material, x, y, z);
}
export const cyl = (parent, material, radius, h, x = 0, y = 0, z = 0, { r = Math.min(radius, h) * .15, top = radius, seg = 48 } = {}) =>
  turned(parent, material, [[0, 0], [radius, 0], [top, h], [0, h]], { r, seg, x, y, z });

// A cut plate with bevelled edges. outline = [[x, y], ...]; holes = list of outlines. Lies in XY, thickness along Z.
export function plate(parent, material, outline, depth, { round = .05, bevel = .02, holes = [], x = 0, y = 0, z = 0 } = {}) {
  const path = (pts, C) => new C(fillet(pts, round, true).map(p => new THREE.Vector2(p[0], p[1])));
  const s = path(outline, THREE.Shape); s.holes = holes.map(h => path(h, THREE.Path));
  bevel = Math.min(bevel, depth / 2.05);
  let g = new THREE.ExtrudeGeometry(s, { depth: depth - bevel * 2, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: K < 1 ? 1 : 4, curveSegments: 24 });
  g.translate(0, 0, bevel - depth / 2);
  return add(parent, crease(g, 32), material, x, y, z);
}
// Smooth where faces nearly agree, sharp where they don't. Use after any geometry with hard steps.
export function crease(g, degrees = 32) {
  g = g.index ? g.toNonIndexed() : g; const p = g.attributes.position, n = p.count, fn = [], map = new Map(), cos = Math.cos(degrees * Math.PI / 180), a = V(), b = V(), c = V(), nor = new Float32Array(n * 3);
  const key = i => `${Math.round(p.getX(i) * 1e4)},${Math.round(p.getY(i) * 1e4)},${Math.round(p.getZ(i) * 1e4)}`;
  for (let i = 0; i < n; i += 3) { a.fromBufferAttribute(p, i); b.fromBufferAttribute(p, i + 1); c.fromBufferAttribute(p, i + 2); const f = b.sub(a).cross(c.sub(a)).clone(); fn.push(f); for (let j = i; j < i + 3; j++) { const k = key(j); (map.get(k) || map.set(k, []).get(k)).push(i / 3); } }
  const unit = fn.map(f => f.clone().normalize());
  for (let i = 0; i < n; i++) { const me = unit[i / 3 | 0], s = V(); for (const t of map.get(key(i))) if (unit[t].dot(me) > cos) s.add(fn[t]); s.normalize(); nor.set([s.x, s.y, s.z], i * 3); }
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); return g;
}

// Tube along points: handles, frames, cables, pipes, stems. radius may be a function of t (0..1). Ends are domed.
// For straps, belts and headbands: flat < 1 makes it thin, `up` says which way the thin side faces (a direction, or a
// function of t returning one), and `square` 3 to 5 gives it a rounded-rectangle section instead of an oval.
export function sweep(parent, material, points, radius = .05, { seg = 64, sides = 20, flat = 1, closed = false, tension = .5, up = null, square = 2 } = {}) {
  seg = div(seg, Math.min(seg, 6)); sides = div(sides, 5); const ends = K < 1 ? [.02, .7] : [.02, .38, .7, .92];
  const pts = points.map(p => p.isVector3 ? p : V(...p)), curve = new THREE.CatmullRomCurve3(pts, closed, 'catmullrom', tension), R = typeof radius === 'function' ? radius : () => radius;
  const f = curve.computeFrenetFrames(seg, closed), rings = [];
  const ring = (c, u, v, r) => Array.from({ length: sides }, (_, k) => { const a = k / sides * Math.PI * 2, e = q => Math.sign(q) * Math.abs(q) ** (2 / square); return c.clone().addScaledVector(u, e(Math.cos(a)) * r).addScaledVector(v, e(Math.sin(a)) * r * flat); });
  for (let i = 0; i <= seg; i++) {
    const t = i / seg, c = curve.getPointAt(t), r = R(t), d = f.tangents[i]; let u = f.normals[i], v = f.binormals[i];
    if (up) { const w = typeof up === 'function' ? up(t) : up; v = (w.isVector3 ? w.clone() : V(...w)); v.addScaledVector(d, -v.dot(d)).normalize(); u = v.clone().cross(d); }
    if (!closed && i === 0) for (const q of ends) rings.push(ring(c.clone().addScaledVector(d, -r * Math.cos(Math.asin(q))), u, v, r * q));
    rings.push(ring(c, u, v, r));
    if (!closed && i === seg) for (const q of [...ends].reverse()) rings.push(ring(c.clone().addScaledVector(d, r * Math.cos(Math.asin(q))), u, v, r * q));
  }
  const m = loft(parent, material, rings, { capped: false }); if (!closed) m.userData.path = { points: [0, .003, .25, .5, .75, .997, 1].map(t => curve.getPointAt(t).toArray()), radius: Math.max(R(0), R(1)), length: curve.getLength() }; return m;   // check.js follows long thin lines to their ends
}

// Skin over a list of rings (each a list of points, same count): car bodies, bottles that aren't round, ear pads, hulls.
// smooth: extra rings to interpolate between each pair, so 8 to 12 hand-placed sections give clean reflections.
export function loft(parent, material, rings, { capped = true, closed = false, smooth = 0, angle = 50 } = {}) {
  const n = rings[0].length, pos = [], idx = []; rings = rings.map(r => r.map(p => p.isVector3 ? p : V(...p)));
  if (smooth) {
    const N = rings.length, at = i => closed ? rings[(i + N) % N] : rings[Math.min(Math.max(i, 0), N - 1)], out = [];
    for (let i = 0; i < (closed ? N : N - 1); i++) for (let s = 0; s <= smooth; s++) { const t = s / (smooth + 1); out.push(at(i).map((p, k) => { const o = at(i - 1)[k], q = at(i + 1)[k], e = at(i + 2)[k], f = c => .5 * (2 * p[c] + (q[c] - o[c]) * t + (2 * o[c] - 5 * p[c] + 4 * q[c] - e[c]) * t * t + (3 * p[c] - o[c] - 3 * q[c] + e[c]) * t ** 3); return V(f('x'), f('y'), f('z')); })); }
    if (!closed) out.push(rings[N - 1]); rings = out;
  }
  if (closed) rings = [...rings, rings[0]];
  for (const r of rings) for (const p of r) pos.push(p.x, p.y, p.z);
  for (let i = 1; i < rings.length; i++) for (let k = 0; k < n; k++) { const a = (i - 1) * n + k, b = (i - 1) * n + (k + 1) % n; idx.push(a, b, a + n, b, b + n, a + n); }
  if (capped && !closed) for (const e of [0, rings.length - 1]) { const c = rings[e].reduce((s, p) => s.add(p), V()).divideScalar(n), q = pos.length / 3; pos.push(c.x, c.y, c.z); for (let k = 0; k < n; k++) { const a = e * n + k, b = e * n + (k + 1) % n; e ? idx.push(a, b, q) : idx.push(b, a, q); } }
  let g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
  outward(g, pos, idx);
  g = mergeVertices(g, 1e-5); return add(parent, crease(g, angle), material);
}
// If a closed skin came out inside-out (negative volume), flip it.
function outward(g, pos, idx) {
  let vol = 0; const a = V(), b = V(), c = V(); for (let i = 0; i < idx.length; i += 3) { a.fromArray(pos, idx[i] * 3); b.fromArray(pos, idx[i + 1] * 3); c.fromArray(pos, idx[i + 2] * 3); vol += a.dot(b.cross(c)); }
  if (vol < 0) { for (let i = 0; i < idx.length; i += 3) [idx[i + 1], idx[i + 2]] = [idx[i + 2], idx[i + 1]]; g.setIndex(idx); } return g;
}
// One ring for loft(): square = 2 is an ellipse, 4-6 a soft rectangle. Lies in XY at depth z unless axis says otherwise.
export function ringOf(w, h, { square = 2, n = 48, x = 0, y = 0, z = 0, axis = 'z' } = {}) {
  return Array.from({ length: n }, (_, k) => { const a = k / n * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), u = Math.sign(c) * Math.abs(c) ** (2 / square) * w / 2, v = Math.sign(s) * Math.abs(s) ** (2 / square) * h / 2; return axis === 'z' ? V(x + u, y + v, z) : axis === 'y' ? V(x + u, y, z + v) : V(x, y + v, z + u); });
}

// A body with openings, two-tone paint, trim and lettering that all follow its curves: vans, helmets, kettles, casings.
//   const body = skin(g, (u, v) => V(x, y, z), { nu, nv, closed, paint: (u, v, p) => material });
// surface: any smooth function of u and v (0..1). closed: u wraps round. paint picks a material for each small cell:
// return null for a hole, or { material, inset } to set it back (window glass). Cut edges are stepped at cell size,
// so cover them with body.line() along the same outline, a little wider than a cell, and let u advance evenly. Give `lining` a dark material when you can see inside.
//   body.at(u, v, off)                        a point on the surface, moved out by off
//   body.line(material, [[u, v], ...], r)     seals, shut lines, chrome trim; { closed, off, flat } optional
//   body.print(u0, u1, v0, v1, draw)          painted lettering; draw(g, w, h) paints a canvas
//   roundRect(u0, u1, v0, v1, ru, rv)         outline for line(); .has(u, v) tells paint() what is inside it
export function skin(parent, surface, { nu = 240, nv = 100, closed = false, paint, lining = null, thickness = .01 } = {}) {
  nu = div(nu, 24); nv = div(nv, 12); const pos = [], cols = closed ? nu : nu + 1, sets = new Map(), all = []; let size = 0;
  for (let j = 0; j <= nv; j++) for (let i = 0; i < cols; i++) { const p = surface(i / nu, j / nv); pos.push(p.x, p.y, p.z); size = Math.max(size, p.length()); }
  // Which way is out? Compare the middle normal with the direction from the centre.
  const box = new THREE.Box3().setFromArray(pos), mid = box.getCenter(V()); let sum = 0;
  const P = i => V().fromArray(pos, i * 3), cell = (i, j) => { const a = j * cols + i, b = j * cols + (i + 1) % cols; return [a, b, a + cols, b + cols]; };
  for (let j = 1; j < nv; j += 3) for (let i = 0; i < nu; i += 5) { const [a, b, c] = cell(i, j), o = P(a); sum += P(b).sub(o).cross(P(c).sub(o)).dot(o.sub(mid)); }
  const out = sum >= 0;
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
    const [a, b, c, d] = cell(i, j), tri = out ? [a, b, c, b, d, c] : [a, c, b, b, c, d]; for (const q of tri) all.push(q);
    let m = paint((i + .5) / nu, (j + .5) / nv, P(a).add(P(d)).multiplyScalar(.5)); if (!m) continue; if (m.isMaterial) m = { material: m, inset: 0 };
    const key = m.material.uuid + (m.inset || 0); if (!sets.has(key)) sets.set(key, { ...m, idx: [] }); for (const q of tri) sets.get(key).idx.push(q);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(all); g.computeVertexNormals(); const nor = g.attributes.normal;
  const back = d => { const q = g.attributes.position.clone(); for (let i = 0; i < q.count; i++) q.setXYZ(i, q.getX(i) - nor.getX(i) * d, q.getY(i) - nor.getY(i) * d, q.getZ(i) - nor.getZ(i) * d); return q; };
  const part = (idx, mat, d) => { const q = new THREE.BufferGeometry(); q.setAttribute('position', d ? back(d) : g.attributes.position); q.setAttribute('normal', nor); q.setIndex(idx); const m = add(parent, mergeVertices(q.toNonIndexed(), 1e-6), mat); if (mat.transparent) m.castShadow = false; return m; };
  const meshes = [...sets.values()].map(s => part(s.idx, s.material, s.inset));
  if (lining) { const m = lining.clone(); if (lining.onBeforeCompile) { m.onBeforeCompile = lining.onBeforeCompile; m.customProgramCacheKey = lining.customProgramCacheKey; } m.side = THREE.BackSide; part([...sets.values()].filter(s => !s.material.transparent).flatMap(s => s.idx), m, thickness); }
  const normal = (u, v) => { const e = 1e-3, w = x => closed ? (x % 1 + 1) % 1 : Math.min(1, Math.max(0, x)), k = y => Math.min(1, Math.max(0, y)), n = surface(w(u + e), k(v)).clone().sub(surface(w(u - e), k(v))).cross(surface(w(u), k(v + e)).clone().sub(surface(w(u), k(v - e)))).normalize(); return out ? n : n.negate(); };
  const at = (u, v, off = 0) => surface(closed ? (u % 1 + 1) % 1 : u, v).clone().addScaledVector(normal(u, v), off);
  return { meshes, at, normal,
    line(material, pts, r, { closed: loop = false, off = 0, flat = 1, step = .006 } = {}) {
      const uv = []; for (let i = 0; i < (loop ? pts.length : pts.length - 1); i++) { const a = pts[i], b = pts[(i + 1) % pts.length], n = Math.max(1, Math.ceil(Math.hypot(a[0] - b[0], a[1] - b[1]) / step)); for (let k = 0; k < n; k++) uv.push([a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n]); }
      if (!loop) uv.push(pts[pts.length - 1]); const N = uv.length, L = t => uv[Math.min(N - 1, Math.round(t * (loop ? N : N - 1)) % N)];
      return sweep(parent, material, uv.map(q => at(q[0], q[1], off)), r, { seg: N * 2, sides: 10, closed: loop, flat, up: t => normal(...L(t)) });
    },
    print(u0, u1, v0, v1, draw, { px = 2048, rough = .3, off = size * .0012, coat = .8 } = {}) {
      const nx = 64, ny = 24, p = [], uv = [], idx = []; let w = 0, h = 0;
      for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) { const q = at(u0 + (u1 - u0) * i / nx, v0 + (v1 - v0) * j / ny, off); p.push(q.x, q.y, q.z); uv.push(i / nx, j / ny); if (i < nx && j < ny) { const a = j * (nx + 1) + i, b = a + nx + 1; idx.push(a, a + 1, b, a + 1, b + 1, b); } }
      for (let i = 0; i < nx; i++) w += P2(p, (ny >> 1) * (nx + 1) + i).distanceTo(P2(p, (ny >> 1) * (nx + 1) + i + 1)); for (let j = 0; j < ny; j++) h += P2(p, j * (nx + 1) + 32).distanceTo(P2(p, (j + 1) * (nx + 1) + 32));
      const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); q.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); q.setIndex(idx); q.computeVertexNormals();
      const c = Object.assign(document.createElement('canvas'), { width: px, height: Math.round(px * h / w) }); draw(c.getContext('2d'), c.width, c.height); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
      const m = add(parent, q, new THREE.MeshPhysicalMaterial({ map: t, transparent: true, depthWrite: false, roughness: rough, clearcoat: coat, clearcoatRoughness: .06, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2 })); m.castShadow = false; return m;
    } };
}
const P2 = (p, i) => V().fromArray(p, i * 3);
export function roundRect(u0, u1, v0, v1, ru, rv = ru) {
  const pts = [[u1 - ru, v1 - rv, 0], [u0 + ru, v1 - rv, 1], [u0 + ru, v0 + rv, 2], [u1 - ru, v0 + rv, 3]].flatMap(([u, v, q]) => Array.from({ length: 9 }, (_, i) => { const a = (q + i / 8) * Math.PI / 2; return [u + Math.cos(a) * ru, v + Math.sin(a) * rv]; }));
  pts.has = (u, v) => u > u0 && u < u1 && v > v0 && v < v1 && Math.hypot(Math.max(u0 + ru - u, u - u1 + ru, 0) / ru, Math.max(v0 + rv - v, v - v1 + rv, 0) / rv) <= 1; return pts;
}

// Stuffed or organic mass: cushions, pads, bread, stones, clouds. Higher `square` = flatter faces.
export function soft(parent, material, w, h, d, x = 0, y = 0, z = 0, { square = 4, puff = 0, wrinkle = 0, seed = 1, seg = 20 } = {}) {
  seg = div(seg, 3);
  let g = new THREE.BoxGeometry(2, 2, 2, seg, seg, seg); g.deleteAttribute('uv'); g.deleteAttribute('normal'); g = mergeVertices(g, 1e-4);
  const p = g.attributes.position, r = rng(seed), ph = Array.from({ length: 5 }, () => r() * 6.28), q = V(), bend = 1 + Math.min(1, Math.max(0, square - 2) / 5), to = c => Math.sign(c) * (1 - (1 - Math.min(1, Math.abs(c))) ** bend);   // points gather where the surface bends
  for (let i = 0; i < p.count; i++) {
    q.fromBufferAttribute(p, i); q.set(to(q.x), to(q.y), to(q.z)); q.multiplyScalar((Math.abs(q.x) ** square + Math.abs(q.y) ** square + Math.abs(q.z) ** square) ** (-1 / square));
    q.y *= 1 + puff * (1 - q.x * q.x) * (1 - q.z * q.z);
    const f = 1 + wrinkle * (Math.sin(q.x * 6 + ph[0] + q.z * 3) + .8 * Math.sin(q.z * 8 + ph[1] - q.y * 4) + .5 * Math.sin(q.x * 13 + q.y * 9 + ph[2]) + .4 * Math.sin(q.z * 17 - q.x * 7 + ph[3]));
    p.setXYZ(i, q.x * f * w / 2, q.y * f * h / 2, q.z * f * d / 2);
  }
  g.computeVertexNormals(); return add(parent, g, material, x, y + h / 2, z);
}

// Sewn cushion: two panels and a band between them, with cord sewn into both seams. For seats, mattresses, car seats, bags.
// band: height of the side as a share of h, 0 for a pillow with one seam. bow: how far the sides swell out; below 0 they pull in and
// the corners become points. Lies flat, turns around its middle: stand it up with rotation.
export function cushion(parent, material, w, h, d, x = 0, y = 0, z = 0, { cord = null, cordR = Math.min(w, d) * .011, band = .55, r = Math.min(w, d) * (band ? .14 : .05), bow = band ? .012 : -.05, wrinkle = .004, seed = 1 } = {}) {
  const g = new THREE.Group(); g.position.set(x, y + h / 2, z); parent?.add(g);
  const E = Math.min(w, d) / 2, hs = h * band / 2, lip = Math.min((h / 2 - hs) * (band ? .62 : .5), r), rise = h / 2 - hs - lip, C = div(7, 2), L = div(14, 3), R = rng(seed), ph = Array.from({ length: 4 }, () => R() * 6.28);
  // The outline e inside the seam, always with the same number of points: corner, side, corner, side ...
  const outline = (e, out = 0) => {
    const k = 1 - e / E, a = w / 2 - e, b = d / 2 - e, q = Math.min(r * k, a, b), pts = [], corner = [[1, 1], [-1, 1], [-1, -1], [1, -1]];
    corner.forEach(([sx, sz], c) => {
      for (let i = 0; i <= C; i++) { const t = (c + i / C) * Math.PI / 2; pts.push([sx * (a - q) + Math.cos(t) * (q + out), sz * (b - q) + Math.sin(t) * (q + out), 0, 0]); }
      const alongX = c % 2 === 0, [nx, nz] = corner[(c + 1) % 4], n = alongX ? [0, sz] : [sx, 0];
      for (let i = 1; i < L; i++) { const t = i / L, s = 1 - (2 * t - 1) ** 2, o = out + bow * 2 * E * s * k; pts.push(alongX ? [(a - q) * (sx + (nx - sx) * t), sz * b + n[1] * o, 0, s] : [sx * a + n[0] * o, (b - q) * (sz + (nz - sz) * t), 0, s]); }
    });
    return pts;
  };
  const p4 = (u, half) => 1 - Math.min(1, Math.abs(u) / half) ** 4, rings = [], push = (e, yAt, out) => rings.push(outline(e, out).map(([a, b, , s], i) => V(a, yAt(a, b, i, s), b)));
  const pucker = (i, e, s) => wrinkle * Math.exp(-e / E * 5) * (.12 + .88 * s) * (Math.sin(i * .9 + ph[0]) + .7 * Math.sin(i * 1.7 + ph[1])), hill = (a, b, e, i, s) => { const t = Math.min(1, e / lip); return hs + lip * Math.sqrt(1 - (1 - t) ** 2) + rise * Math.sqrt(Math.max(0, p4(a, w / 2) * p4(b, d / 2))) * Math.min(1, e / lip) + pucker(i, e, s) * t; };
  const A = div(6, 2), B = div(9, 3), es = [...Array.from({ length: A }, (_, i) => lip * (1 - Math.cos((i + 1) / A * Math.PI / 2))), ...Array.from({ length: B }, (_, i) => lip + (E - lip) * ((i + 1) / B) ** 1.25)];
  for (let i = es.length - 1; i >= 0; i--) push(es[i], (a, b, k, s) => -hill(a, b, es[i], k + 5, s));
  const S = band ? div(7, 2) : 0, nip = cordR * .5;
  for (let i = 0; i <= S; i++) { const t = S ? i / S * 2 - 1 : 0; push(0, () => hs * t, S ? (1 - t * t) * bow * E * 1.4 - (Math.abs(t) === 1 ? nip : 0) : -nip); }
  for (const e of es) push(e, (a, b, k, s) => hill(a, b, e, k, s));
  const n = rings[0].length, pos = [], idx = []; for (const q of rings) for (const v of q) pos.push(v.x, v.y, v.z);
  for (let i = 1; i < rings.length; i++) for (let k = 0; k < n; k++) { const a = (i - 1) * n + k, b = (i - 1) * n + (k + 1) % n; idx.push(a, a + n, b, b, a + n, b + n); }
  let q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); q.setIndex(idx); q = mergeVertices(outward(q, pos, idx), 1e-5); q.computeVertexNormals(); add(g, q, material);
  if (cord) for (const t of band ? [-1, 1] : [0]) { const line = outline(0, cordR * .15).map(([a, b]) => V(a, hs * t, b)); loopCord(g, cord, line, V(0, 1, 0), cordR); }
  return g;
}
// A cord through every given point of a flat closed loop, so bends stay round however tight they are. axis: at right angles to the loop.
function loopCord(parent, material, line, axis, R, sides = K < 1 ? 5 : 8) {
  line = line.filter((v, i) => i === 0 || v.distanceTo(line[i - 1]) > 1e-4); if (line[0].distanceTo(line.at(-1)) < 1e-4) line.pop(); const n = line.length;
  return loft(parent, material, line.map((p, i) => { const u = line[(i + 1) % n].clone().sub(line[(i + n - 1) % n]).normalize().cross(axis); return Array.from({ length: sides }, (_, k) => { const a = k / sides * Math.PI * 2; return p.clone().addScaledVector(u, Math.cos(a) * R).addScaledVector(axis, Math.sin(a) * R); }); }), { closed: true });
}
// Cord round one face of a box() made with the same numbers: arm rests, headboards, cases. face: 'x' 'y' 'z', side: 1 or -1.
export function piping(parent, material, w, h, d, x = 0, y = 0, z = 0, r = Math.min(w, h, d) * .12, { face = 'z', side = 1, size = Math.min(w, h, d) * .03 } = {}) {
  const [a, b, c] = face === 'x' ? [d, h, w] : face === 'y' ? [w, d, h] : [w, h, d], i = r * .293, o = roundRect(-a / 2 + i, a / 2 - i, -b / 2 + i, b / 2 - i, Math.max(r * .72, size)), k = side * (c / 2 - i);
  const pts = []; o.forEach((p, j) => { const q = o[(j + 1) % o.length], n = j % 9 === 8 ? 8 : 1; for (let t = 0; t < n; t++) pts.push([p[0] + (q[0] - p[0]) * t / n, p[1] + (q[1] - p[1]) * t / n]); });
  return loopCord(parent, material, pts.map(([u, v]) => { const q = face === 'x' ? [k, v, u] : face === 'y' ? [u, k, v] : [u, v, k]; return V(x + q[0], y + h / 2 + q[1], z + q[2]); }), V(...(face === 'x' ? [1, 0, 0] : face === 'y' ? [0, 1, 0] : [0, 0, 1])), size);
}
// One piece of cloth laid over things: throws, duvets, towels, table runners. path: the line its middle follows on the surface
// below, from one end to the other; across: the direction of its width. It waves where it hangs and lies still where it rests.
export function drape(parent, material, path, width, { across = [0, 0, 1], thick = .012, wave = .014, round = .04, seed = 1, seg = 48 } = {}) {
  const pts = path.map(p => p.isVector3 ? p.clone() : V(...p)), side = V(...across).normalize(), line = [];
  // Rounded bends between straight stretches
  pts.forEach((p, i) => { if (!i || i === pts.length - 1) return line.push(p); const a = pts[i - 1].clone().sub(p), b = pts[i + 1].clone().sub(p), t = Math.min(round, a.length() * .45, b.length() * .45); a.setLength(t).add(p); b.setLength(t).add(p); for (let k = 0; k <= 5; k++) { const u = k / 5; line.push(a.clone().multiplyScalar((1 - u) ** 2).addScaledVector(p, 2 * u * (1 - u)).addScaledVector(b, u * u)); } });
  const at = [0]; for (let i = 1; i < line.length; i++) at.push(at[i - 1] + line[i].distanceTo(line[i - 1])); const all = at.at(-1), R = rng(seed), ph = Array.from({ length: 5 }, () => R() * 6.28), N = div(22, 6), M = div(seg, 12);
  const point = s => { let i = 1; while (i < at.length - 1 && at[i] < s) i++; const t = (s - at[i - 1]) / (at[i] - at[i - 1] || 1); return line[i - 1].clone().lerp(line[i], t); };
  const top = [], bottom = [], hang = Array.from({ length: M + 1 }, (_, i) => { const a = point(Math.max(0, (i - 1) / M * all)), b = point(Math.min(all, (i + 1) / M * all)); return Math.abs(b.sub(a).normalize().y) ** 3; });
  for (let i = 0; i <= M; i++) {
    const s = i / M * all, c = point(s), dir = point(Math.min(all, s + all / M)).sub(point(Math.max(0, s - all / M))).normalize(), up = side.clone().cross(dir).normalize(), free = (hang[Math.max(0, i - 2)] + hang[i] + hang[Math.min(M, i + 2)]) / 3, end = Math.min(1, Math.min(s, all - s) / (thick * 1.2)), A = [], B = [];
    for (let j = 0; j <= N; j++) {
      const v = j / N * 2 - 1, hem = Math.min(1, (1 - Math.abs(v)) * width / 2 / (thick * 1.2)), half = thick * .5 * Math.max(.02, Math.sqrt(1 - (1 - Math.min(end, 1)) ** 2) * Math.sqrt(1 - (1 - hem) ** 2));
      const w = wave * (free * (1 + Math.sin(v * 5.2 + ph[0] + s * 1.5) + .5 * Math.sin(v * 11 + ph[1])) + .18 * (1 - free) * (1 + Math.sin(v * 7 + ph[2] + s * 9) * Math.sin(s * 13 + ph[3])));
      const p = c.clone().addScaledVector(side, v * width / 2 * (1 + .012 * Math.sin(s * 9 + ph[4]) * Math.sign(v))).addScaledVector(up, w + thick * .5); A.push(p.clone().addScaledVector(up, half)); B.push(p.addScaledVector(up, -half));
    } top.push(A); bottom.push(B);
  }
  const pos = [], idx = [], n = N + 1; for (const f of [top, bottom]) for (const q of f) for (const v of q) pos.push(v.x, v.y, v.z); const o = (M + 1) * n;
  for (let i = 0; i < M; i++) for (let j = 0; j < N; j++) { const a = i * n + j; idx.push(a, a + 1, a + n, a + 1, a + n + 1, a + n); idx.push(o + a, o + a + n, o + a + 1, o + a + 1, o + a + n, o + a + n + 1); }
  for (let i = 0; i < M; i++) for (const [j, f] of [[0, 1], [N, 0]]) { const a = i * n + j, b = a + n; f ? idx.push(a, b, o + a, b, o + b, o + a) : idx.push(a, o + a, b, b, o + a, o + b); }
  for (let j = 0; j < N; j++) for (const [i, f] of [[0, 0], [M, 1]]) { const a = i * n + j, b = a + 1; f ? idx.push(a, b, o + a, b, o + b, o + a) : idx.push(a, o + a, b, b, o + a, o + b); }
  let g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g = mergeVertices(outward(g, pos, idx), 1e-5); g.computeVertexNormals(); return add(parent, g, material);
}

// Many copies in one draw call. place(i, o) positions a THREE.Object3D; return a brightness (about 0.8-1.2) to vary the colour.
export function many(parent, geometry, material, count, place) {
  const m = new THREE.InstancedMesh(geometry, material, count), o = new THREE.Object3D(), c = new THREE.Color();
  for (let i = 0; i < count; i++) { o.position.set(0, 0, 0); o.rotation.set(0, 0, 0); o.scale.set(1, 1, 1); const t = place(i, o); o.updateMatrix(); m.setMatrixAt(i, o.matrix); m.setColorAt(i, c.setScalar(t ?? 1)); }
  m.castShadow = m.receiveShadow = true; parent?.add(m); return m;
}
// Stitches, rivets or lights spaced evenly along a path; each points along it.
export function along(parent, geometry, material, points, spacing, { closed = false } = {}) {
  const c = new THREE.CatmullRomCurve3(points.map(p => p.isVector3 ? p : V(...p)), closed), n = Math.max(2, Math.round(c.getLength() / spacing));
  return many(parent, geometry, material, n, (i, o) => { const t = i / (closed ? n : n - 1); o.position.copy(c.getPointAt(t)); o.quaternion.setFromUnitVectors(V(0, 1, 0), c.getTangentAt(t)); });
}
export const stitches = (parent, material, points, { size = .012, spacing = size * 6, closed = false } = {}) => along(parent, new THREE.CapsuleGeometry(size, size * 3.2, 4, 8), material, points, spacing, { closed });

// A curved leaf or petal, folded along its middle.
// Curved in both directions, folded along the midrib, with a wavy edge and a slight twist. Use M.leaf(), which draws veins.
// shape: 'lance' (long, most houseplants), 'oval' (ficus, tea), 'heart' (pothos, philodendron), 'blade' (grass, snake plant).
export function leafGeometry(length, width, { shape = 'lance', bend = .6, fold = .3, wave = .12, twist = .25, curl = .35, seed = 1, seg = 26 } = {}) {
  seg = div(seg, 4);
  const r = rng(seed), ph = r() * 6.28, tw = (r() - .5) * 2 * twist, side = (r() - .5) * .3, across = K < 1 ? 2 : 10, pos = [], uv = [], idx = []; let y = 0, o = 0;
  const outline = { lance: t => Math.sin(Math.PI * Math.min(1, t * .97 + .03) ** .82) ** .85, oval: t => Math.sin(Math.PI * t ** .9) ** .6 * (1 - .15 * t), heart: t => (t < .22 ? .72 + .28 * Math.sin(t / .22 * 1.5708) : Math.cos((t - .22) / .78 * 1.5708) ** .75), blade: t => Math.min(1, t * 7 + .45) * (1 - t ** 3.2) ** .8 }[shape];
  for (let k = 0; k <= seg; k++) {
    const t = k / seg, a = bend * t * (1 + curl * t * t), step = length / seg; if (k) { y += Math.cos(a) * step; o += Math.sin(a) * step; }
    const w = Math.max(outline(t), .012) * width / 2, up = V(0, -Math.sin(a), Math.cos(a)), ax = V(1, 0, 0).applyAxisAngle(V(0, Math.cos(a), Math.sin(a)), tw * t), nn = ax.clone().cross(V(0, Math.cos(a), Math.sin(a)));
    for (let i = 0; i <= across; i++) {
      const s = i / across * 2 - 1, q = Math.abs(s), lift = w * (fold * (1.35 * q - .75 * q * q) + wave * q * q * Math.sin(t * 15 + ph + (s > 0 ? 1.9 : 0)));
      const notch = shape === 'heart' && t < .12 ? -(.12 - t) * length * q * (1 - q * .5) * 1.2 : 0;
      const p = V(side * length * t * t * .25, y + notch, o).addScaledVector(ax, s * w).addScaledVector(nn, -lift); pos.push(p.x, p.y, p.z); uv.push(i / across, t);
      if (k && i < across) { const b = k * (across + 1) + i, c = b - across - 1; idx.push(c, b, c + 1, c + 1, b, b + 1); }
    }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
// A growing plant: young, small, upright leaves in the middle; older, larger, darker ones arching outwards, each on a stem.
// place: height of the soil. Returns the group; add the pot yourself.
export function plant(parent, material, stemMaterial, { leaves = 16, height = 1, leaf = .5, width = .22, shape = 'lance', spread = .8, seed = 3, x = 0, y = 0, z = 0 } = {}) {
  const g = new THREE.Group(), r = rng(seed); g.userData.label = 'plant'; g.position.set(x, y, z); parent?.add(g);
  for (let i = 0; i < leaves; i++) {
    const age = (i + .5) / leaves, az = i * 2.39996 + (r() - .5) * .5, lean = (.08 + age ** 1.1 * spread) * (.85 + r() * .3), H = height * (1 - age * .55) * (.82 + r() * .3), L = leaf * (.55 + .55 * Math.sin(Math.min(1, age * 1.25 + .1) * 1.7)) * (.85 + r() * .3);
    const h = new THREE.Group(); h.rotation.y = az; g.add(h); const root = [0, -.02 * height, .03 * height * r()], tip = [(r() - .5) * .06 * height, H * Math.cos(lean), H * Math.sin(lean)], mid = [tip[0] * .4, tip[1] * .62, tip[2] * .32];
    sweep(h, stemMaterial, [root, mid, tip], t => leaf * (.02 - .011 * t), { seg: 14, sides: 8 });
    const m = material.clone(); m.onBeforeCompile = material.onBeforeCompile; m.customProgramCacheKey = material.customProgramCacheKey; m.userData = material.userData; m.color.offsetHSL((1 - age) * .025 - .01 + (r() - .5) * .015, (r() - .5) * .08, (1 - age) * .07 - .03 + (r() - .5) * .035);
    const l = add(h, leafGeometry(L, L * width / leaf * (.9 + r() * .2), { shape, bend: .5 + age * 1.1 + r() * .3, seed: i + seed * 31 }), m, ...tip); l.rotation.set(lean * 1.1, 0, (r() - .5) * .5);
  }
  return g;
}

// Where the ink is on a drawing, as a coarse grid of [u, v] points. check.js uses it to see whether anything covers the letters.
// decal and nameplate do this for you. For your own lettering: mesh.userData.ink2d = inkOf(canvas).
export function inkOf(c, cols = 96) {
  const W = c.width, H = c.height, d = c.getContext('2d').getImageData(0, 0, W, H).data, rows = Math.max(4, Math.round(cols * H / W)), out = [];
  // A full background isn't lettering: then compare with the most common colour instead of with nothing.
  let full = 0; for (let i = 3; i < d.length; i += 4000) full += d[i] > 128; const solid = full > d.length / 4000 * .85, bg = solid ? [...d.slice(((H >> 1) * W + 2) * 4, ((H >> 1) * W + 2) * 4 + 3)] : null;
  for (let r = 0; r < rows; r++) for (let q = 0; q < cols; q++) { const i = (Math.floor((r + .5) / rows * H) * W + Math.floor((q + .5) / cols * W)) * 4; if (d[i + 3] > 128 && (!bg || Math.abs(d[i] - bg[0]) + Math.abs(d[i + 1] - bg[1]) + Math.abs(d[i + 2] - bg[2]) > 90)) out.push([(q + .5) / cols, 1 - (r + .5) / rows]); }
  return out;
}

// Printed graphics: labels, dials, screens, logos. draw(g, w, h) paints a canvas. Sits just off the surface.
// bend: radius of an upright round surface to wrap around (bottle, mug, tin); z is then that surface's axis.
// face: 'x', '-x', '-z' or 'y' turns it to that side, instead of the front ('z').
// relief: how far the drawing stands out (+) or is cut in (-), in your units. Leave it at 0 only for ink and paint.
export function decal(parent, w, h, draw, { x = 0, y = 0, z = 0, px = 1024, rough = .5, metal = 0, emissive = 0, bend = 0, face = 'z', relief = 0 } = {}) {
  const plane = new THREE.PlaneGeometry(w, h, bend ? 48 : 1, 1); if (bend) { const p = plane.attributes.position; for (let i = 0; i < p.count; i++) { const a = p.getX(i) / bend; p.setX(i, Math.sin(a) * bend); p.setZ(i, Math.cos(a) * bend); } plane.computeVertexNormals(); }
  const c = Object.assign(document.createElement('canvas'), { width: px, height: Math.round(px * h / w) }); draw(c.getContext('2d'), c.width, c.height);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  const m = add(parent, plane, new THREE.MeshStandardMaterial({ map: t, transparent: true, roughness: rough, metalness: metal, polygonOffset: true, polygonOffsetFactor: -2, ...(emissive ? { emissive: '#ffffff', emissiveMap: t, emissiveIntensity: emissive } : {}) }), x, y, z);
  m.userData.ink2d = inkOf(c);
  if (relief) m.material.normalMap = reliefMaps(c, w, Math.abs(relief), relief > 0).normal;
  m.castShadow = false; m.rotation.set(face === 'y' ? -Math.PI / 2 : 0, { x: Math.PI / 2, '-x': -Math.PI / 2, '-z': Math.PI }[face] || 0, 0); return m;
}
// What a drawing looks like as relief: a normal map with sloped letter edges, and `low`, the shade that gathers beside them.
function reliefMaps(c, w, relief, raised, grain = 0) {
  const W = c.width, H = c.height, src = c.getContext('2d').getImageData(0, 0, W, H).data, n = W * H, unit = W / w;   // unit: pixels per unit
  const soften = (a, r) => { let from = a; for (let pass = 0; pass < 4; pass++) { const across = pass % 2 === 0, to = new Float32Array(n), lines = across ? H : W, len = across ? W : H, step = across ? 1 : W, jump = across ? W : 1;
    for (let l = 0; l < lines; l++) { const o = l * jump; let sum = 0; for (let i = -r; i <= r; i++) sum += from[o + Math.min(len - 1, Math.max(0, i)) * step]; for (let i = 0; i < len; i++) { to[o + i * step] = sum / (2 * r + 1); sum += from[o + Math.min(len - 1, i + r + 1) * step] - from[o + Math.max(0, i - r) * step]; } } from = to; } return from; };
  const mask = new Float32Array(n); for (let i = 0; i < n; i++) mask[i] = src[i * 4 + 3] / 255;
  const r = Math.max(1, Math.round(relief * unit * .45)), h = soften(mask, r), wide = soften(mask, r * 4), sign = raised ? 1 : -1, low = new Float32Array(n), k = relief * unit * sign / 2;
  const out = new ImageData(W, H), rnd = rng(7); let line = 0;
  for (let y = 0; y < H; y++) { line = grain * (rnd() - .5); for (let x = 0; x < W; x++) { const i = y * W + x, dx = (h[y * W + Math.min(W - 1, x + 1)] - h[y * W + Math.max(0, x - 1)]) * k, dy = (h[Math.min(H - 1, y + 1) * W + x] - h[Math.max(0, y - 1) * W + x]) * k + line * (1 - mask[i] * !raised), l = Math.hypot(dx, dy, 1);
    out.data.set([(-dx / l * .5 + .5) * 255, (dy / l * .5 + .5) * 255, (1 / l * .5 + .5) * 255, 255], i * 4); low[i] = Math.max(0, (wide[i] - h[i]) * sign); } }
  const q = Object.assign(document.createElement('canvas'), { width: W, height: H }); q.getContext('2d').putImageData(out, 0, 0);
  const normal = new THREE.CanvasTexture(q); normal.anisotropy = 8; return { normal, low, mask };
}

// A maker's plate, badge or number plate: a solid piece with a rounded edge, a raised rim, pins, and lettering with depth.
// draw(g, w, h) paints only the lettering, on nothing; keep it inside the middle 80% when there are pins.
// raised: letters stand up (cast, pressed) instead of being cut in and filled. letters: 'paint' keeps your colours, 'metal' is bare plate.
// field: colour of an enamelled background. bend: radius of the round surface it sits on; z is then that surface's axis, as in decal.
export function nameplate(parent, w, h, draw, { color = '#c9a562', metal = 1, rough = .3, depth = h * .14, round = h * .16, rim = h * .06, relief = h * .035, raised = false, letters = 'paint', field, pins = true, px = Math.min(2048, Math.round(220 * w / h) + 512), bend = 0, x = 0, y = 0, z = 0, face = 'z' } = {}) {
  const g = new THREE.Group(); g.userData.label = 'nameplate'; g.position.set(x, y, z); g.rotation.set(face === 'y' ? -Math.PI / 2 : 0, { x: Math.PI / 2, '-x': -Math.PI / 2, '-z': Math.PI }[face] || 0, 0); parent?.add(g);
  const on = (x, y, z) => bend ? [Math.sin(x / bend) * (bend + z), y, Math.cos(x / bend) * (bend + z)] : [x, y, z];
  // Body: the outline moved inwards step by step, following the edge, the rim and the sunk field.
  const b = Math.min(depth * .4, rim * .4), step = Math.min(depth * .3, rim * .6), a = w / 2, e = h / 2, long = bend ? div(48, 8) : 2, turn = div(8, 2);
  const outline = inset => { const r = Math.max(round - inset, 1e-5), X = a - inset - r, Y = Math.max(0, e - inset - r), pts = []; for (const [cx, cy, from] of [[X, Y, 0], [-X, Y, 1], [-X, -Y, 2], [X, -Y, 3]]) { for (let i = 0; i <= turn; i++) { const t = (from + i / turn) * Math.PI / 2; pts.push([cx + Math.cos(t) * r, cy + Math.sin(t) * r]); } if (from % 2 === 0) for (let i = 1; i < long; i++) pts.push([cx - 2 * cx * i / long, cy + Math.sin(Math.PI / 2 + from * Math.PI / 2) * r]); } return pts; };
  const rings = [[e - 1e-4 * h, 0], [b * .3, 0], [0, 0], [0, depth - b * 1.2], ...[0, 1, 2, 3, 4].map(i => { const t = i / 4 * Math.PI / 2; return [b * (1 - Math.cos(t)), depth - b * (1 - Math.sin(t))]; }), [b * 1.2, depth], [rim, depth], [rim + step * .15, depth - step * .1], [rim + step * .85, depth - step * .9], [rim + step, depth - step], [rim + step * 1.3, depth - step], [e - 1e-4 * h, depth - step]];
  const pos = [], uv = [], idx = []; let n = 0; rings.forEach(([i, up], k) => { const o = outline(i); n = o.length; for (const [X, Y] of o) { pos.push(...on(X, Y, up)); uv.push(X / w + .5, Y / h + .5); } if (k) for (let j = 0; j < n; j++) { const p = (k - 1) * n + j, q = (k - 1) * n + (j + 1) % n; idx.push(p, q, p + n, q, q + n, p + n); } });
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setIndex(idx); geo.computeVertexNormals();
  // Surface: lettering, enamel and the grime-free shade beside each edge go into colour, gloss and metal.
  const W = px, H = Math.round(px * h / w), sheet = () => Object.assign(document.createElement('canvas'), { width: W, height: H }), c = sheet(), ctx = c.getContext('2d', { willReadFrequently: true }); draw(ctx, W, H);
  const { normal, low, mask } = reliefMaps(c, w, relief, raised, metal ? .05 : 0), ink = ctx.getImageData(0, 0, W, H).data, under = sheet(), uc = under.getContext('2d', { willReadFrequently: true });
  uc.fillStyle = color; uc.fillRect(0, 0, W, H); const s = W / w, m0 = (rim + step * .8) * s; if (field) { uc.save(); uc.beginPath(); uc.roundRect(m0, m0, W - m0 * 2, H - m0 * 2, Math.max(1, round * s - m0)); uc.fillStyle = field; uc.fill(); uc.restore(); }
  const col = uc.getImageData(0, 0, W, H), orm = new ImageData(W, H), bare = new THREE.Color(color).getHex(THREE.SRGBColorSpace), base = [bare >> 16, bare >> 8 & 255, bare & 255], rnd = rng(3);
  for (let j = 0, i = 0; j < H; j++) { const streak = (rnd() - .5) * .08; for (let k = 0; k < W; k++, i++) { const t = mask[i], q = i * 4, inField = field && k > m0 && k < W - m0 && j > m0 && j < H - m0, dark = 1 - Math.min(.75, low[i] * 1.5), paint = letters === 'paint';
    for (let v = 0; v < 3; v++) col.data[q + v] = (col.data[q + v] * (1 - t) + (paint ? ink[q + v] : base[v]) * t) * dark;
    const mt = (inField ? 0 : metal) * (1 - t) + (paint ? 0 : metal) * t, rg = (inField ? .42 : rough + streak) * (1 - t) + (paint ? .38 : rough * .75) * t; orm.data[q] = 255; orm.data[q + 1] = rg * 255; orm.data[q + 2] = mt * 255; orm.data[q + 3] = 255; } }
  uc.putImageData(col, 0, 0); const oc = sheet(); oc.getContext('2d').putImageData(orm, 0, 0); const map = new THREE.CanvasTexture(under), gloss = new THREE.CanvasTexture(oc); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = gloss.anisotropy = 8;
  const face2 = add(g, geo, new THREE.MeshStandardMaterial({ map, normalMap: normal, roughnessMap: gloss, metalnessMap: gloss, roughness: 1, metalness: 1 }));
  face2.userData.ink2d = inkOf(c);
  if (pins) { const r = h * .075, pin = new THREE.MeshStandardMaterial({ color, roughness: rough * .8, metalness: metal || 1 }); for (const X of [-1, 1]) { const at = X * (a - rim - r * 2.4), m = add(g, new THREE.SphereGeometry(r, div(24, 8), div(12, 4)), pin, ...on(at, 0, depth - step)); m.scale.z = .5; if (bend) m.rotation.y = at / bend; } }
  return g;
}
// Fewer draw calls: joins parts that share a material. Call it in the page, after build() and before studio.fit(). Anything
// with a name may move, so it stays separate and is joined inside itself. Not for models with ink outlines.
export function joinStill(root) {
  root.updateWorldMatrix(true, true); const back = root.matrixWorld.clone().invert(), sets = new Map(), named = [], M = new THREE.Matrix4(), q = new THREE.Quaternion(), ONE = new THREE.Quaternion();
  (function walk(o) { for (const c of o.children) { if (c.name) { named.push(c); continue; } const m = c.material; if (c.isMesh && !c.isInstancedMesh && !c.children.length && c.visible && !Array.isArray(m) && !m.map && !m.transparent && !m.isMeshToonMaterial) {
    M.multiplyMatrices(back, c.matrixWorld); q.setFromRotationMatrix(M); const along = ['wood', 'brushed', 'cloth', 'knit'].includes(m.userData.kind);   // a grain that would end up running the wrong way
    if (M.determinant() > 0 && !(along && q.angleTo(ONE) > .02)) { const key = m.uuid + c.castShadow + c.receiveShadow; (sets.get(key) || sets.set(key, []).get(key)).push([c, M.clone()]); } } walk(c); } })(root);
  for (const list of sets.values()) { if (list.length < 2) continue; const first = list[0][0], g = mergeGeometries(list.map(([o, m]) => { const p = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone(); for (const k in p.attributes) if (k !== 'position' && k !== 'normal') p.deleteAttribute(k); p.clearGroups(); return p.applyMatrix4(m); }));
    const one = new THREE.Mesh(g, first.material); one.castShadow = first.castShadow; one.receiveShadow = first.receiveShadow; for (const [o] of list) o.removeFromParent(); root.add(one); }
  named.forEach(joinStill); return root;
}
export { mergeGeometries };
