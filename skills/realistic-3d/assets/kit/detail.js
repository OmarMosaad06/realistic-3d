// Cuts, panel lines, small machine detail and real surface displacement.
// Cutting needs two extra entries in the page's import map (the template already has them): three-bvh-csg, three-mesh-bvh.
import * as THREE from 'three';
import { Brush, Evaluator, SUBTRACTION, ADDITION, INTERSECTION } from 'three-bvh-csg';
import { V, rng, add, box, loft, ringOf, turned, sweep, crease, mergeGeometries } from './shapes.js';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';

// A cutter with a flared mouth, so the cut gets a real bevel that catches light. It enters from +z: put it on the
// surface with z facing out. w = h and square = 2 make a drill; square = 8 a slot; long and thin makes a panel line.
// sides: 32 is plenty for small holes, 64 for one that fills the picture.
export function cutter(w, h, depth, { square = 8, bevel = Math.min(w, h) * .12, sides = square < 3 ? 32 : 48, x = 0, y = 0, z = 0, face = 'z' } = {}) {
  const over = bevel * 2 + depth * .02, R = (gw, d) => ringOf(w + gw * 2, h + gw * 2, { square, n: sides, z: d });
  const m = loft(null, new THREE.MeshBasicMaterial(), [R(0, -depth), R(0, -bevel), R(bevel * .3, -bevel * .3), R(bevel, 0), R(bevel + over, over)], { angle: 40 });
  m.position.set(x, y, z); m.rotation.set({ y: -Math.PI / 2, '-y': Math.PI / 2 }[face] || 0, { x: Math.PI / 2, '-x': -Math.PI / 2, '-z': Math.PI }[face] || 0, 0); return m;
}
const brush = (m, groups = false) => { m.updateMatrix(); let g = m.geometry; g = g.index ? g.toNonIndexed() : g.clone(); for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k); if (!groups) g.clearGroups(); const b = new Brush(g); b.applyMatrix4(m.matrix); b.updateMatrixWorld(); return b; };
function combine(op, mesh, others, inside) {
  // Cutters that don't touch go in together, eight at a time: joining them first, or using them all at once, is far slower.
  const ev = new Evaluator(), batches = []; ev.attributes = ['position', 'normal'];
  if (op === INTERSECTION) batches.push(...others.map(o => ({ list: [brush(o).geometry.applyMatrix4(o.matrix)] })));
  else for (const o of others) { const t = brush(o), g = t.geometry.applyMatrix4(t.matrixWorld); g.computeBoundingBox(); const at = batches.find(q => q.list.length < 8 && !q.boxes.some(k => k.intersectsBox(g.boundingBox))); at ? (at.list.push(g), at.boxes.push(g.boundingBox)) : batches.push({ list: [g], boxes: [g.boundingBox] }); }
  for (const q of batches) {
    const tool = new Brush(mergeGeometries(q.list)), a = brush(mesh, Array.isArray(mesh.material)); tool.updateMatrixWorld(); ev.useGroups = !!inside; if (inside) { a.material = mesh.material; tool.material = inside; }
    const out = ev.evaluate(a, tool, op); mesh.geometry = out.geometry; if (inside) mesh.material = out.material;
  }
  return mesh;
}
// Cut shapes out of a mesh. Mesh and cutters share one parent space. inside: material for the cut faces.
// Bodies must be closed (box, turned, plate, loft, soft are). Cut the plain body first, then add parts.
// A shut line: the thin dark gap round a door, hatch or lid. points lie on the surface. It has to close on itself or end on
// another line, an edge or a trim; scripts/check.py reports the ones that stop in mid-air.
export function seam(parent, material, points, width, { closed = false, seg = points.length * 2 } = {}) {
  const m = sweep(parent, material, points, width / 2, { seg, sides: 8, closed }); m.castShadow = false; m.userData.seam = !closed; return m;
}
export const cut = (mesh, cutters, { inside } = {}) => combine(SUBTRACTION, mesh, [cutters].flat(), inside);
export const join = (mesh, others) => combine(ADDITION, mesh, [others].flat());
export const keep = (mesh, others) => combine(INTERSECTION, mesh, [others].flat());

// Rows of slots or holes ready for cut(): speaker grilles, vents. Lies in XY facing +z.
export function grille(cols, rows, pitch, make, { x = 0, y = 0, stagger = false, inside = () => true } = {}) {
  const out = []; for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) { const px = (i - (cols - 1) / 2 + (stagger && j % 2 ? .5 : 0)) * pitch, py = (j - (rows - 1) / 2) * pitch * (stagger ? .866 : 1); if (inside(px, py)) { const c = make(); c.position.x += x + px; c.position.y += y + py; out.push(c); } } return out;
}

// Screw head with a real recess. Sits in XY, facing +z.
export function screw(parent, material, r, { x = 0, y = 0, z = 0, turn = .4 } = {}) {
  const g = new THREE.Group(); g.userData.label = 'screw'; g.position.set(x, y, z); g.rotation.set(Math.PI / 2, 0, 0); parent.add(g);
  const m = turned(g, material, [[0, -r * .3], [r * .98, -r * .3], [r, r * .12], [r * .8, r * .3], [0, r * .34]], { r: r * .08, seg: 40 }), hex = loft(null, material, [ringOf(r * .95, r * .95, { n: 6, axis: 'y', y: r * .02 }), ringOf(r * .95, r * .95, { n: 6, axis: 'y', y: r * .6 })], { angle: 20 }); cut(m, hex); m.rotation.y = turn; return g;
}

// Small functional-looking parts over a rectangle in XY, facing +z, for machines, ships and engine rooms. It lays out
// plates, vents, pipes and bolts with gaps, few large and many small, and leaves about a quarter empty so the eye can rest.
export function greeble(parent, [plateMat, darkMat, metalMat], w, h, { depth = Math.min(w, h) * .08, cell = Math.min(w, h) * .16, seed = 1, x = 0, y = 0, z = 0 } = {}) {
  const g = new THREE.Group(), r = rng(seed), sets = new Map(); g.userData.label = 'machinery'; g.position.set(x, y, z); parent.add(g); const tmp = new THREE.Group(), put = m => m;
  const fill = (x0, y0, a, b) => {
    if ((a > cell * 1.7 || b > cell * 1.7) && (Math.max(a, b) > cell * 3 || r() < .8)) { const f = .32 + r() * .36; if (a > b) { fill(x0, y0, a * f, b); fill(x0 + a * f, y0, a * (1 - f), b); } else { fill(x0, y0, a, b * f); fill(x0, y0 + b * f, a, b * (1 - f)); } return; }
    const gap = cell * .07, W = a - gap * 2, H = b - gap * 2, cx = x0 + a / 2, cy = y0 + b / 2, k = r(), d = depth * (.25 + r() ** 2 * .75), R = Math.min(W, H, d) * .18; if (W < cell * .15 || H < cell * .15) return;
    const plateAt = (m, pw, ph, pd, px, py, pz = 0) => { const q = box(tmp, m, pw, ph, pd, px, py - ph / 2, pz + pd / 2, Math.min(R, pd * .3)); return q; };
    if (k < .24 && a * b < cell * cell * 4) return;                                                                            // left empty on purpose
    plateAt(k < .8 ? plateMat : darkMat, W, H, d, cx, cy);
    if (k > .42 && k < .6) { const n = Math.max(3, Math.floor(H / (cell * .16))); for (let i = 0; i < n; i++) plateAt(darkMat, W * .74, H / n * .45, d * .1 + depth * .03, cx, cy - H * .38 + H * .76 * (i + .5) / n, d - depth * .02); }
    else if (k >= .6 && k < .72) { const q = Math.min(W, H) * .3, c = turned(tmp, metalMat, [[0, 0], [q, 0], [q, depth * .3], [q * .72, depth * .3], [q * .66, depth * .1], [0, depth * .1]], { r: q * .05, seg: 40 }); c.rotation.x = Math.PI / 2; c.position.set(cx, cy, d); }
    if (Math.min(W, H) > cell * .7 && k < .72) for (const sx of [-1, 1]) for (const sy of [-1, 1]) { const q = cell * .035, c = turned(tmp, metalMat, [[0, 0], [q, 0], [q, q * .7], [0, q * .8]], { r: q * .2, seg: 14 }); c.rotation.x = Math.PI / 2; c.position.set(cx + sx * (W / 2 - q * 3), cy + sy * (H / 2 - q * 3), d); }
  };
  fill(-w / 2, -h / 2, w, h); tmp.updateMatrixWorld(true);
  tmp.traverse(o => { if (!o.isMesh) return; let q = o.geometry.clone().applyMatrix4(o.matrixWorld); if (q.index) q = q.toNonIndexed(); for (const n of Object.keys(q.attributes)) if (n !== 'position' && n !== 'normal') q.deleteAttribute(n); q.clearGroups(); (sets.get(o.material) || sets.set(o.material, []).get(o.material)).push(q); });
  for (const [m, list] of sets) add(g, mergeGeometries(list), m); return g;
}

// Smooth 3D noise, about -1 to 1, and its layered version for terrain, rock, bark and bread.
const H3 = (x, y, z) => { let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 2147483647 ^ 1274126177); h = Math.imul(h ^ h >>> 13, 1274126177); return ((h ^ h >>> 16) >>> 0) / 2147483648 - 1; };
export function noise3(x, y, z) { const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z), s = t => t * t * t * (t * (t * 6 - 15) + 10), u = s(x - X), v = s(y - Y), w = s(z - Z), m = (a, b, t) => a + (b - a) * t, L = k => m(m(H3(X, Y, Z + k), H3(X + 1, Y, Z + k), u), m(H3(X, Y + 1, Z + k), H3(X + 1, Y + 1, Z + k), u), v); return m(L(0), L(1), w); }
export function fbm(x, y, z, octaves = 5) { let s = 0, a = .5, f = 1; for (let i = 0; i < octaves; i++) { s += a * noise3(x * f + i * 17.1, y * f, z * f); a *= .5; f *= 2.03; } return s; }
// Moves the actual surface, so the outline changes too, unlike a bump. height(p, n) returns a distance along the normal.
// detail: longest triangle edge to allow first, in your units. angle: keep edges sharper than this crisp (0 = all smooth).
export function displace(mesh, height, { detail = 0, angle = 0, max = 400000 } = {}) {
  let g = mesh.geometry.clone(); for (const k of Object.keys(g.attributes)) if (k !== 'position') g.deleteAttribute(k); g = mergeVertices(g, 1e-5);
  const a = V(), b = V(), c = V();
  for (let pass = 0; detail && pass < 8; pass++) {
    const p = Array.from(g.attributes.position.array), ix = g.index.array; let long = 0; for (let i = 0; i < ix.length; i += 3) { a.fromArray(p, ix[i] * 3); b.fromArray(p, ix[i + 1] * 3); c.fromArray(p, ix[i + 2] * 3); long = Math.max(long, a.distanceTo(b), b.distanceTo(c), c.distanceTo(a)); }
    if (long <= detail || ix.length / 3 * 2 > max) break;
    // Split only the long edges; both neighbours see the same midpoint, so no cracks open up.
    const mid = new Map(), next = [], split = (i, j) => { a.fromArray(p, i * 3); b.fromArray(p, j * 3); if (a.distanceTo(b) <= detail) return -1; const k = i < j ? i + '_' + j : j + '_' + i; if (!mid.has(k)) { mid.set(k, p.length / 3); p.push((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2); } return mid.get(k); };
    for (let i = 0; i < ix.length; i += 3) { const [A, B, C] = [ix[i], ix[i + 1], ix[i + 2]], x = split(A, B), y = split(B, C), z = split(C, A), n = (x >= 0) + (y >= 0) + (z >= 0);
      if (!n) next.push(A, B, C); else if (n === 3) next.push(A, x, z, x, B, y, z, y, C, x, y, z);
      else if (n === 1) x >= 0 ? next.push(A, x, C, x, B, C) : y >= 0 ? next.push(B, y, A, y, C, A) : next.push(C, z, B, z, A, B);
      else x < 0 ? next.push(C, z, y, z, A, y, A, B, y) : y < 0 ? next.push(A, x, z, x, B, z, B, C, z) : next.push(B, y, x, y, C, x, C, A, x); }
    g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(next);
  }
  g.computeVertexNormals(); const P = g.attributes.position, N = g.attributes.normal; for (let i = 0; i < P.count; i++) { a.fromBufferAttribute(P, i); b.fromBufferAttribute(N, i); a.addScaledVector(b, height(a.clone(), b)); P.setXYZ(i, a.x, a.y, a.z); }
  g.boundingBox = g.boundingSphere = null; g.computeVertexNormals(); mesh.geometry = angle ? crease(g, angle) : g; return mesh;
}
