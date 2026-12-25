// Finds what makes a model feel broken: parts that touch nothing, faces that flicker, lines that stop in mid-air, holes, lettering that something cuts.
// scripts/check.py runs it without drawing anything, so it takes seconds. In a page: console.log(inspect(model).text).
// On purpose? Set mesh.userData.floats = true (a drone, steam) or mesh.userData.open = true (a lampshade, a sleeve).
import * as THREE from 'three';
import { MeshBVH } from 'three-mesh-bvh';

// The floor is the lowest point, unless roots or posts go into the ground: then set model.userData.floor = 0.
export function inspect(model, { gap = .0015, fight = .0003, show = 25, baked = false } = {}) {
  model.updateWorldMatrix(true, true); const all = new THREE.Box3().setFromObject(model), reach = all.getSize(new THREE.Vector3()).length() / 2, floor = model.userData.floor ?? all.min.y;
  const near = reach * gap, eps = reach * fight, v = new THREE.Vector3(), im = new THREE.Matrix4(), items = [];
  model.traverse(o => {
    if (!o.isMesh || o.userData.ink) return; for (let q = o; q; q = q.parent) if (!q.visible) return;
    const copies = o.isInstancedMesh ? o.count : 1, skip = Math.max(1, Math.ceil(copies / 40));   // of many copies, look at 40
    for (let c = 0; c < copies; c += skip) {
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(Float32Array.from({ length: o.geometry.attributes.position.count * 3 }, (_, i) => o.geometry.attributes.position.array[i] ?? 0), 3)); if (o.geometry.attributes.position.isInterleavedBufferAttribute) { const p = o.geometry.attributes.position; for (let i = 0; i < p.count; i++) g.attributes.position.setXYZ(i, p.getX(i), p.getY(i), p.getZ(i)); }
      g.setIndex(o.geometry.index ? Array.from(o.geometry.index.array) : [...Array(g.attributes.position.count).keys()]); if (!g.index.count) continue;
      if (o.isInstancedMesh) { o.getMatrixAt(c, im); g.applyMatrix4(im); } g.applyMatrix4(o.matrixWorld); g.computeBoundingBox();
      const tree = g.boundsTree = new MeshBVH(g); items.push({ o, g, box: g.boundingBox, tree, id: items.length });
    }
  });
  const say = it => { const s = it.box.getSize(new THREE.Vector3()), c = it.box.getCenter(new THREE.Vector3()), f = n => +n.toPrecision(3), m = [it.o.material].flat()[0]; let p = it.o, name = ''; while (p && p !== model && !name) { name = p.name || p.userData.label; p = p.parent; } return `${name || 'part'} #${m?.color?.getHexString() || ''} at (${c.toArray().map(f)}) size (${s.toArray().map(f)})`; };
  const hit = {}, touch = (a, p, max) => a.tree.closestPointToPoint(p, hit, 0, max) ? hit.distance : Infinity;
  const points = (g, most) => { const p = g.attributes.position, k = Math.max(1, Math.ceil(p.count / most)), out = []; for (let i = 0; i < p.count; i += k) out.push(new THREE.Vector3().fromBufferAttribute(p, i)); return out; };
  const distance = (a, b, max) => { if (a.tree.intersectsGeometry(b.g, new THREE.Matrix4())) return 0; let d = Infinity; for (const [x, y] of [[a, b], [b, a]]) { const lim = y.box.clone().expandByScalar(Math.min(max, d)); for (const p of x.pts ||= points(x.g, 300)) { if (!lim.containsPoint(p)) continue; d = Math.min(d, touch(y, p, Math.min(max, d))); if (d <= near) return d; } } return d; };
  const pairs = []; for (const a of items) { const grown = a.box.clone().expandByScalar(near); for (const b of items) if (b.id > a.id && grown.intersectsBox(b.box)) pairs.push([a, b]); }

  const ray = new THREE.Ray(), open = (p, own) => { for (let q = 0; q < 14; q++) { const y = 1 - (q + .5) / 7, r = Math.sqrt(1 - y * y); ray.origin.copy(p); ray.direction.set(Math.cos(q * 2.4) * r, y, Math.sin(q * 2.4) * r); if (!items.some(o => o !== own && ray.intersectsBox(o.box) && o.tree.raycastFirst(ray, THREE.DoubleSide))) return true; } return false; };

  // 1. Floating: join everything that touches, then look for groups that reach neither the main body nor the floor.
  const up = items.map((_, i) => i), root = i => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; };
  for (const [a, b] of pairs) if (root(a.id) !== root(b.id) && distance(a, b, near * 2) <= near) up[root(a.id)] = root(b.id);
  const groups = new Map(); for (const it of items) { const r = root(it.id); (groups.get(r) || groups.set(r, []).get(r)).push(it); }
  const size = g => { const b = new THREE.Box3(); g.forEach(i => b.union(i.box)); return b.getSize(v).length(); }, sorted = [...groups.values()].sort((a, b) => size(b) - size(a)), main = sorted[0] || [], floating = [], standing = [];
  for (const g of sorted.slice(1)) { if (g.some(i => i.o.userData.floats)) continue; const low = Math.min(...g.map(i => i.box.min.y)); if (low <= floor + reach * .02) { standing.push(g); continue; }
    // Buried inside something else: nobody will ever see it.
    if (g.every(i => (i.pts ||= points(i.g, 300)).filter((_, k, l) => k % Math.ceil(l.length / 6) === 0).every(p => !open(p, i)))) continue;
    let best = Infinity, to; for (const other of items) if (!g.includes(other) && other.box.distanceToPoint(g[0].box.getCenter(v)) < reach * .3) { const d = distance(g[0], other, Math.min(best, reach * .3)); if (d < best) { best = d; to = other; } }
    floating.push(`${say(g[0])}${g.length > 1 ? ` and ${g.length - 1} more` : ''}: ${to ? `${+(best).toPrecision(2)} away from ${say(to)}` : 'nothing near it'}`); }

  // 2. Flicker (z-fighting): two parts with a face on the same plane, facing the same way, in the open.
  // Two parts of one plain colour may share a face unseen. With a pattern, or with baked light, each has its own, so they fight too.
  const fights = m => baked || !!m.map || ['wood', 'cloth', 'knit', 'leather', 'stone', 'concrete', 'brushed'].includes(m.userData.kind);
  const tri = new THREE.Triangle(), n1 = new THREE.Vector3(), n2 = new THREE.Vector3(), flicker = [];
  const clear = (p, n, k) => { ray.origin.copy(p).addScaledVector(n, eps * 4); ray.direction.copy(n); if (k) { v.set(Math.sin(k * 1.7), Math.cos(k * 2.3), Math.sin(k * 3.1)); ray.direction.addScaledVector(v, .8).normalize(); if (ray.direction.dot(n) < .15) return false; } return !items.some(i => ray.intersectsBox(i.box) && i.tree.raycastFirst(ray, THREE.DoubleSide)); }, free = (p, n) => [0, 1, 2, 3, 4].some(k => clear(p, n, k)), out = (p, n) => [0, 1, 2, 3, 4].filter(k => clear(p, n, k)).length > 2;
  const spots = it => it.spots ||= (() => { const ix = it.g.index.array, p = it.g.attributes.position, list = []; let total = 0; for (let i = 0; i < ix.length; i += 3) { tri.setFromAttributeAndIndices(p, ix[i], ix[i + 1], ix[i + 2]); total += tri.getArea(); } const each = Math.max(total / 1500, 1e-12); let carry = .5;
    for (let i = 0; i < ix.length; i += 3) { tri.setFromAttributeAndIndices(p, ix[i], ix[i + 1], ix[i + 2]); carry += tri.getArea() / each; const k = Math.floor(carry); carry -= k; tri.getNormal(n1); for (let j = 0; j < k; j++) { let r1 = (list.length * .7548776662) % 1, r2 = (list.length * .5698402910) % 1; if (r1 + r2 > 1) { r1 = 1 - r1; r2 = 1 - r2; } list.push([new THREE.Vector3().copy(tri.a).addScaledVector(v.copy(tri.b).sub(tri.a), r1).addScaledVector(v.copy(tri.c).sub(tri.a), r2), n1.clone()]); } } it.each = each; return list; })();
  for (const [a, b] of pairs) { const A = [a.o.material].flat()[0], B = [b.o.material].flat()[0]; if (A.polygonOffset || B.polygonOffset || A === B && !fights(A)) continue; const [s, t] = a.box.getSize(new THREE.Vector3()).length() < b.box.getSize(new THREE.Vector3()).length() ? [a, b] : [b, a]; const lim = t.box.clone().expandByScalar(eps); let bad = 0, seen = 0, at, tried = 0;
    for (const [p, n] of spots(s)) { if (!lim.containsPoint(p) || touch(t, p, eps) > eps) continue; const f = hit.faceIndex * 3, ix = t.g.index.array; tri.setFromAttributeAndIndices(t.g.attributes.position, ix[f], ix[f + 1], ix[f + 2]).getNormal(n2); if (n.dot(n2) < .999) continue; bad++; if (tried < 40) { tried++; if (free(p, n)) { seen++; at ||= p.clone(); } } }
    const area = bad * s.each * (seen / Math.max(1, tried)); if (seen && area > (reach * .006) ** 2) flicker.push(`${say(s)} and ${say(t)} share a face near (${at.toArray().map(x => +x.toPrecision(3))})`); }

  // 3. Unfinished lines: shut lines, and any long thin strip or trim, must close or end on another line, edge or part,
  // not halfway across the surface they lie on.
  const lines = []; for (const it of items) { const s = it.o.userData.path, seam = it.o.userData.seam; if (!s || it.o.isInstancedMesh || !(seam || (s.radius < reach * .008 && s.length > reach * .3))) continue;
    const P = s.points.map(e => new THREE.Vector3(...e).applyMatrix4(it.o.matrixWorld)), r = s.radius * 3.5, on = (i, e, r) => i !== it && i.box.distanceToPoint(e) < r && touch(i, e, r) <= r; if (P[0].distanceTo(P[6]) < r) continue;
    // What it lies on: whatever it touches along the way (a body painted in two colours is two parts). Rails, stems and wires stand free.
    const mids = [2, 3, 4].map(k => items.filter(i => on(i, P[k], r))); if (!mids.every(m => m.length)) continue; const hosts = new Set(mids.flat());
    for (const [e, before] of [[P[0], P[1]], [P[6], P[5]]]) { const met = items.filter(i => on(i, e, r)), spot = `(${e.toArray().map(x => +x.toPrecision(3))})`; if (!met.length) { lines.push(`${say(it)} runs past the edge into the air at ${spot}`); continue; } if (met.some(i => !hosts.has(i))) continue;
      const ahead = e.clone().sub(before).normalize().multiplyScalar(r).add(e); if (met.filter(i => on(i, ahead, r * .6)).length > met.length / 2) lines.push(`${say(it)} stops halfway at ${spot}`); } }

  // 4. Holes: open edges in the clear, where you'd look into a hollow shell.
  const holes = []; for (const it of items) { const m = [it.o.material].flat()[0]; if (it.o.userData.open || m.side === THREE.DoubleSide || m.polygonOffset || m.transparent) continue; const p = it.g.attributes.position, key = new Map(), q = eps * .5, id = i => { const k = [p.getX(i), p.getY(i), p.getZ(i)].map(x => Math.round(x / q)).join(); return key.get(k) ?? (key.set(k, i), i); }, e = new Map(), ix = it.g.index.array;
    for (let i = 0; i < ix.length; i += 3) { const t = [id(ix[i]), id(ix[i + 1]), id(ix[i + 2])]; if (t[0] === t[1] || t[1] === t[2] || t[2] === t[0]) continue; for (let j = 0; j < 3; j++) { const a = t[j], b = t[(j + 1) % 3], k = a < b ? a + '_' + b : b + '_' + a; e.set(k, (e.get(k) || 0) + 1); } }
    // An edge counts when the surface really ends there (cut shapes have harmless split edges) and open air can reach it.
    const third = new Map(); for (let i = 0; i < ix.length; i += 3) { const t = [id(ix[i]), id(ix[i + 1]), id(ix[i + 2])]; for (let j = 0; j < 3; j++) { const a = t[j], b = t[(j + 1) % 3]; third.set(a < b ? a + '_' + b : b + '_' + a, t[(j + 2) % 3]); } }
    let bare = 0, at; const edges = [...e].filter(x => x[1] === 1), k = Math.max(1, Math.ceil(edges.length / 150)), A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3(), d = eps * 3;
    for (let i = 0; i < edges.length; i += k) { const [a, b] = edges[i][0].split('_').map(Number); A.fromBufferAttribute(p, a); B.fromBufferAttribute(p, b); C.fromBufferAttribute(p, third.get(edges[i][0])); const w = A.clone().add(B).multiplyScalar(.5), len = A.distanceTo(B); if (w.y <= floor + near * 2) continue;
      const along = B.clone().sub(A).normalize(), back = C.sub(w); back.addScaledVector(along, -back.dot(along)).normalize(); const turn = along.clone().cross(back); let goesOn = false; for (let q = 1; q < 12 && !goesOn; q++) { const t = q / 12 * Math.PI * 2; v.copy(w).addScaledVector(back, Math.cos(t) * d).addScaledVector(turn, Math.sin(t) * d); goesOn = touch(it, v, d) < d * .45; } if (goesOn) continue;
      if (items.some(o => o !== it && o.box.distanceToPoint(w) <= near && touch(o, w, near) <= near)) continue;
      let air = false; for (let q = 0; q < 14 && !air; q++) { const y = 1 - (q + .5) / 7, r = Math.sqrt(1 - y * y); ray.direction.set(Math.cos(q * 2.4) * r, y, Math.sin(q * 2.4) * r); ray.origin.copy(w).addScaledVector(ray.direction, d); air = !items.some(o => ray.intersectsBox(o.box) && o.tree.raycastFirst(ray, THREE.DoubleSide)); } if (air) { bare += len * k; at ||= w; } }
    if (bare > reach * .03) holes.push(`${say(it)} has ${+bare.toPrecision(2)} of open edge, near (${at.toArray().map(x => +x.toPrecision(3))})`); }

  // 5. Clashes: lettering is a keep-out zone. Look at each inked spot from the front; anything in the way, or within a
  // stroke's width, cuts the word. Mark a cover on purpose, such as glass over a dial, with userData.cover = true.
  const clashes = []; for (const it of items) { const ink = it.o.userData.ink2d, uv = it.o.geometry.attributes.uv; if (!ink?.length || !uv || it.o.isInstancedMesh) continue;
    // Find the 3D place of each inked spot through the triangle that holds its uv.
    const P = it.o.geometry.attributes.position, ix = it.o.geometry.index?.array || [...Array(P.count).keys()], tris = []; for (let i = 0; i < ix.length; i += 3) tris.unshift([ix[i], ix[i + 1], ix[i + 2]].map(k => [uv.getX(k), uv.getY(k), k]));   // front faces come last in a plate
    const wide = it.box.getSize(new THREE.Vector3()).length(), room = wide * .006, hits = new Map(), seen = []; let count = 0; const A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3(), N = new THREE.Vector3(), at = new THREE.Vector3();
    for (const [u, w] of ink) { for (const [a, b, c] of tris) { const D = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1]); if (Math.abs(D) < 1e-12) continue; const p = ((b[1] - c[1]) * (u - c[0]) + (c[0] - b[0]) * (w - c[1])) / D, q = ((c[1] - a[1]) * (u - c[0]) + (a[0] - c[0]) * (w - c[1])) / D; if (p < -1e-4 || q < -1e-4 || p + q > 1.0001) continue;
        A.fromBufferAttribute(P, a[2]).applyMatrix4(it.o.matrixWorld); B.fromBufferAttribute(P, b[2]).applyMatrix4(it.o.matrixWorld); C.fromBufferAttribute(P, c[2]).applyMatrix4(it.o.matrixWorld); at.copy(A).multiplyScalar(p).addScaledVector(B, q).addScaledVector(C, 1 - p - q); N.crossVectors(B.sub(A), C.sub(A)).normalize();
        count++; seen.push([at.clone(), N.clone()]); ray.origin.copy(at).addScaledVector(N, wide * .12); ray.direction.copy(N).negate();
        for (const o of items) { if (o === it || o.o.userData.cover || o.o.userData.ink2d || !ray.intersectsBox(o.box) && o.box.distanceToPoint(at) > room) continue; const h = o.tree.raycastFirst(ray, THREE.DoubleSide), over = h && h.distance < wide * .12 - eps * .5, close = !over && (o.o.userData.seam || o.o.userData.path) && touch(o, at, room) < room; if (over || close) { const e = hits.get(o) || hits.set(o, { n: 0, at: at.clone() }).get(o); e.n++; } }
        break; } }
    // And from where people stand: in front of the lettering, a little above, from three sides. A knob or handle may hide a word there.
    if (seen.length) { const mid = seen.reduce((s, x) => s.add(x[1]), new THREE.Vector3()).normalize(), turn = Math.hypot(mid.x, mid.z) > .2 ? Math.atan2(mid.x, mid.z) : 0, blockers = new Map(); let bad = 0, views = 0;
      for (const a of [-.6, 0, .6]) for (const h of [.2, .5]) { const to = new THREE.Vector3(Math.sin(turn + a) * Math.cos(h), Math.sin(h), Math.cos(turn + a) * Math.cos(h)); let all = 0, hid = 0;
        for (const [p, n] of seen) { if (n.dot(to) < .25) continue; all++; ray.origin.copy(p).addScaledVector(n, Math.max(eps * 2, wide * .004)); ray.direction.copy(to); const o = items.find(o => o !== it && !o.o.userData.cover && ![o.o.material].flat()[0].transparent && ray.intersectsBox(o.box) && o.tree.raycastFirst(ray, THREE.DoubleSide)); if (o) { hid++; blockers.set(o, (blockers.get(o) || 0) + 1); } }
        if (all < seen.length * .3) continue; views++; if (hid > all * .12) bad++; }
      if (views && bad > views / 2) clashes.push(`${say(it)} (lettering) is partly hidden behind ${say([...blockers].sort((a, b) => b[1] - a[1])[0][0])} from most viewing angles`); }
    for (const [o, e] of hits) if (e.n >= Math.max(1, count * .002)) clashes.push(`${say(it)} (lettering) is cut by ${say(o)} near (${e.at.toArray().map(x => +x.toPrecision(3))})`); }

  // 6. Specks: a part that is nearly all buried, with a last bit poking out through what covers it. It reads as dirt.
  // Something seen through a gap has little open air in front of it, and is fine.
  const specks = []; for (const it of items) { if (it.o.isInstancedMesh || it.o.userData.seam) continue; const all = spots(it), some = (n, max) => { const list = []; for (let i = 0, k = Math.max(1, Math.floor(all.length / n)); i < all.length && list.length <= max; i += k) { const [p, m] = all[i]; if (out(p, m)) list.push(p); } return list; };
    if (some(24, 3).length > 3) continue; const poke = some(all.length, 200); if (!poke.length || poke.length > 200) continue; if (poke.length * it.each > (reach * .02) ** 2) continue;
    // A long line that shows along its whole length, such as a groove or a bead, is meant to be there. Specks are short.
    const left = new Set(poke); let long = false, bits = 0; for (const p of poke) { if (!left.delete(p)) continue; const b = new THREE.Box3(p.clone(), p.clone()), todo = [p]; while (todo.length) { const q = todo.pop(); for (const o of left) if (o.distanceTo(q) < reach * .036) { left.delete(o); b.expandByPoint(o); todo.push(o); } } long ||= b.getSize(v).length() > reach * .05; bits++; } if (long || bits > 4 || all.filter(([p, m]) => free(p, m)).length > poke.length * 2.5) continue;   // the last one: it lies in an opening, such as a groove of a tyre under its arch const m = [it.o.material].flat()[0], far = items.filter(o => o !== it && touch(o, poke[0], reach * .02) < reach * .02); if (!far.length || far.every(o => [o.o.material].flat()[0].color?.equals?.(m.color))) continue;
    specks.push(`${say(it)} is buried except for a speck near (${poke[0].toArray().map(x => +x.toPrecision(3))})`); }

  // For information: coloured parts that nobody can ever see. Fine for pins and joints, a mistake for a flame inside a flame.
  const unseen = []; for (const it of items) { if (it.o.isInstancedMesh || it.o.userData.seam) continue; const m = [it.o.material].flat()[0], size = it.box.getSize(new THREE.Vector3()).length(); if (size < reach * .06) continue; const all = spots(it), k = Math.max(1, Math.floor(all.length / 120)); if (all.some(([p, n], i) => i % k === 0 && free(p, n))) continue; if (items.some(o => o !== it && o.box.intersectsBox(it.box) && [o.o.material].flat()[0] === m)) continue; unseen.push(say(it)); }

  const part = (title, list, fix) => list.length ? `${title}: ${list.length}\n` + list.slice(0, show).map(x => '  - ' + x).join('\n') + (list.length > show ? `\n  ... and ${list.length - show} more (check.py --all lists them)` : '') + `\n  Fix: ${fix}\n` : '';
  const text = (part('FLOATING PARTS', floating, 'sink each part 1 to 2 mm into what holds it, or add the bracket, stalk or pin that would hold it') + part('FLICKERING FACES', flicker, 'move one face by at least 0.1% of the model, or end one part inside the other') + part('UNFINISHED LINES', lines, 'close the loop, or run it to the next line, edge or trim') + part('OPEN SHELLS', holes, 'cap it, give it thickness, or hide the edge in another part') + part('CLASHES', clashes, 'move or shrink the lettering until it sits inside one panel, or move the part; keep a stroke\'s width clear all round') + part('SPECKS', specks, 'remove the part, sink it fully, or move it out into the open') || 'Connected, closed and steady: nothing found.\n') + `${items.length} parts. ${standing.length + 1} separate objects stand on the floor${standing.length ? ': ' + standing.slice(0, 12).map(g => say(g[0])).join('; ') + '. If one of these belongs to the main object, join it.' : '.'}${unseen.length ? `\nNever visible, fine for pins and joints: ${unseen.slice(0, 6).join('; ')}${unseen.length > 6 ? ` and ${unseen.length - 6} more` : ''}.` : ''}`;
  return { floating, flicker, lines, holes, clashes, specks, unseen, standing: standing.length, text };
}
