// Optional: turns the model into a GLB for Blender, website builders, game engines and apps. Not needed for pages or pictures.
// The kit's projected textures become ordinary UVs over the same small repeating images, so files stay light.
// Not carried over: wear, light passing through leaves and wax, baked light, and the studio's lights.
import * as THREE from 'three';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';

const V = () => new THREE.Vector3(), canvas = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h });
const cache = {}, wrap = t => { t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; };
// Same picture, resized and optionally remapped pixel by pixel.
function image(tex, key, size, f) {
  return cache[key + size] ||= (() => { const c = canvas(size, size), x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(tex.image, 0, 0, size, size); if (f) { const d = x.getImageData(0, 0, size, size); for (let i = 0; i < d.data.length; i += 4) f(d.data, i); x.putImageData(d, 0, 0); } const t = wrap(new THREE.CanvasTexture(c)); t.colorSpace = tex.colorSpace; t.name = key; return t; })();
}
// A leaf's veins painted into a picture, matching the kit's shader.
function leafImage() {
  return cache.leaf ||= (() => { const W = 256, H = 512, c = canvas(W, H), x = c.getContext('2d'), d = x.createImageData(W, H), up = new Float32Array(W * H), S = (a, b, t) => { t = Math.min(1, Math.max(0, (t - a) / (b - a))); return t * t * (3 - 2 * t); };
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const v = 1 - (j + .5) / H, s = Math.abs((i + .5) / W * 2 - 1), m = .04 * (1.15 - v), q = v * 10 - s * 2.1 + s * s * .7, w = .5 - Math.abs(q - Math.floor(q) - .5), vein = Math.max(1 - S(m, m + .03, s), (1 - S(.02, .09, w)) * (1 - S(.6, .98, s)) * .5), k = .56 + .15 * (s * .7 + v * .3) + vein * .42, e = S(.9, 1, Math.max(s, v)) * .3; up[j * W + i] = Math.sin(Math.min(1, w * 2) * 1.5708) * (1 - s * s) * .6 - vein * .4; d.data.set([255 * Math.min(1, k + vein * .12 + e * .2), 255 * Math.min(1, k + e * .05), 255 * k * (1 - e * .5), 255], (j * W + i) * 4); }
    x.putImageData(d, 0, 0); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.name = 'leaf';
    const c2 = canvas(W, H), x2 = c2.getContext('2d'), e = x2.createImageData(W, H), at = (i, j) => up[Math.min(H - 1, Math.max(0, j)) * W + Math.min(W - 1, Math.max(0, i))];
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const a = (at(i - 1, j) - at(i + 1, j)) * 3, b = (at(i, j + 1) - at(i, j - 1)) * 3, l = Math.hypot(a, b, 1); e.data.set([(a / l * .5 + .5) * 255, (b / l * .5 + .5) * 255, (1 / l * .5 + .5) * 255, 255], (j * W + i) * 4); }
    x2.putImageData(e, 0, 0); const n = new THREE.CanvasTexture(c2); n.name = 'leaf relief'; return { map: t, normalMap: n }; })();
}
function convert(m, size) {
  if (m.userData.toon) { const o = new THREE.MeshStandardMaterial({ color: m.color, roughness: m.userData.shine ? .35 : .9, metalness: 0, emissive: m.userData.glow ? m.color : '#000', emissiveIntensity: m.userData.glow || 1, transparent: m.transparent, opacity: m.opacity, side: m.side }); o.name = 'toon ' + m.color.getHexString(); return o; }
  const T = m.userData.triplanar; if (!T) return m;
  const o = m.clone(), kind = m.userData.kind; o.onBeforeCompile = () => {}; o.customProgramCacheKey = () => ''; o.userData = {}; o.name = kind + ' ' + m.color.getHexString();
  if (m.userData.veins) { Object.assign(o, leafImage()); o.color.multiplyScalar(1.5); return o; }
  if (kind !== 'smudge' && T.tTint.value > 0) o.map = image(T.tMap.value, kind + ' colour', size);
  if (T.tBump.value > 0) { o.normalMap = image(T.tNor.value, kind + ' relief', size); o.normalScale.setScalar(Math.min(T.tBump.value, 2)); }
  if (T.tVary.value > .5) { o.roughnessMap = image(T.tRgh.value, kind + ' gloss', size, (d, i) => { const g = (1 + (d[i + 1] / 255 - .5) * .9) / 1.45 * 255; d[i] = 0; d[i + 1] = g; d[i + 2] = 255; }); o.metalnessMap = o.roughnessMap; o.roughness = Math.min(1, m.roughness * 1.45); }
  if (o.anisotropy) o.anisotropyRotation = Math.PI / 2;
  return o;
}
// Gives every triangle the UVs of the side it faces most, exactly as the shader projects it.
function unwrap(g, m, scale) {
  if (m.userData.veins) return g; g = g.index ? g.toNonIndexed() : g.clone(); const T = m.userData.triplanar, grain = m.userData.grain, k = T ? T.tScale.value : 1, p = g.attributes.position, uv = new Float32Array(p.count * 2), P = [V(), V(), V()], n = V();
  const sw = v => grain === 'y' ? v.set(v.y, v.x, v.z) : grain === 'z' ? v.set(v.z, v.y, v.x) : v;
  for (let i = 0; i < p.count; i += 3) { for (let j = 0; j < 3; j++) P[j].fromBufferAttribute(p, i + j).multiply(scale); n.copy(P[1]).sub(P[0]).cross(V().copy(P[2]).sub(P[0])).normalize();
    if (grain === 'spin') { const cap = Math.abs(n.y) > .7; const a0 = Math.atan2(P[0].z + P[1].z + P[2].z, P[0].x + P[1].x + P[2].x); for (let j = 0; j < 3; j++) uv.set([(a0 + (Math.hypot(P[j].x, P[j].z) < 1e-6 ? 0 : Math.atan2(Math.sin(Math.atan2(P[j].z, P[j].x) - a0), Math.cos(Math.atan2(P[j].z, P[j].x) - a0)))) / Math.PI / 2, (cap ? Math.hypot(P[j].x, P[j].z) : P[j].y) * k], (i + j) * 2); continue; }
    sw(n); const a = [Math.abs(n.x), Math.abs(n.y), Math.abs(n.z)], side = a.indexOf(Math.max(...a)); for (let j = 0; j < 3; j++) { const q = sw(P[j]).multiplyScalar(k); uv.set(side === 0 ? [q.z + .37, q.y] : side === 1 ? [q.x + .71, q.z] : [q.x, q.y], (i + j) * 2); } }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); return g;
}
// What a part is made of and shaped like, for parts that nobody named: 'metal tube', 'glass', 'lettering'.
function madeOf(m) {
  const k = m.userData.kind, light = m.emissiveIntensity > 0 && m.emissive?.getHex() > 0; if (m.userData.veins) return 'leaf'; if (light && !m.userData.toon) return 'light'; if (m.transmission > 0 || m.transparent && !m.map) return 'glass'; if (m.userData.toon) return 'toon';
  if (k === 'smudge' || !k) return m.metalness > .6 ? 'metal' : m.clearcoat > 0 ? 'gloss' : m.map ? 'printed' : 'plain';
  return { cloth: 'fabric', brushed: 'brushed metal', cast: m.roughness > .7 ? 'rough' : 'plastic' }[k] || k;
}
const labelOf = o => o.name || o.userData.label || '';
const guess = (o, m) => o.userData.ink2d ? 'lettering' : madeOf(m) + (o.userData.seam !== undefined ? ' line' : o.userData.path ? ' tube' : /Box/.test(o.geometry.type) ? ' box' : /Cylinder/.test(o.geometry.type) ? ' cylinder' : /Sphere/.test(o.geometry.type) ? ' ball' : o.isInstancedMesh ? ' copies' : '');
// stand: puts the origin at the middle of the model on its own y = 0, where game engines expect a prop to touch the ground.
// The model's own tree is kept: a door stays in one group with its handle, turns round the same origin, and keeps its name
// (name, or userData.label). Returns an ArrayBuffer. unit: metres per unit (GLB is always in metres). size: texture size in pixels.
export async function toGLB(model, { unit = 1, size = 1024, stand = false } = {}) {
  const root = new THREE.Group(); root.name = labelOf(model) || 'model'; root.scale.setScalar(unit); model.updateWorldMatrix(true, true);
  const mats = new Map(), mat = m => mats.get(m) || mats.set(m, (() => { let c = convert(m, size); if (c === m) c = m.clone(); c.name = m.name || madeOf(m) + ' ' + (m.emissiveIntensity > 0 && m.emissive?.getHex() > 0 ? m.emissive : m.color).getHexString(); return c; })()).get(m);
  const inv = model.matrixWorld.clone().invert(), s = V(), im = new THREE.Matrix4();
  // One mesh becomes one mesh per material, in the mesh's own space.
  const shapes = (o, name) => { const M = inv.clone().multiply(o.matrixWorld), list = [o.material].flat(), groups = Array.isArray(o.material) && o.geometry.groups.length ? o.geometry.groups : [{ start: 0, count: Infinity, materialIndex: 0 }], base = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry, out = [];
    for (const gr of groups) { const m = list[gr.materialIndex || 0]; if (!m) continue; let g = m.userData.veins ? o.geometry.clone() : new THREE.BufferGeometry(), c; g.deleteAttribute('studioId');
      if (!m.userData.veins) { const end = Math.min(base.attributes.position.count, gr.start + gr.count); for (const k of ['position', 'normal', ...(m.userData.triplanar ? [] : ['uv'])]) { const a = base.attributes[k]; if (a) g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(a.array.slice(gr.start * a.itemSize, end * a.itemSize)), a.itemSize)); } }
      if (o.isInstancedMesh) {           // copies are joined into one mesh, because few apps read instancing
        const N = o.count, v = V(), nm = new THREE.Matrix3(), P = [], Q = [], U = [], C = []; o.getMatrixAt(0, im); im.decompose(V(), new THREE.Quaternion(), s); const one = m.userData.triplanar ? unwrap(g, m, s) : g; const src = one.index ? one.toNonIndexed() : one, col = new THREE.Color();
        let peak = 1; if (o.instanceColor) for (const x of o.instanceColor.array) peak = Math.max(peak, x);   // GLB colours stop at 1
        for (let i = 0; i < N; i++) { o.getMatrixAt(i, im); nm.getNormalMatrix(im); o.instanceColor ? o.getColorAt(i, col) : col.set('#fff'); for (let j = 0; j < src.attributes.position.count; j++) { v.fromBufferAttribute(src.attributes.position, j).applyMatrix4(im); P.push(v.x, v.y, v.z); v.fromBufferAttribute(src.attributes.normal, j).applyMatrix3(nm).normalize(); Q.push(v.x, v.y, v.z); if (src.attributes.uv) U.push(src.attributes.uv.getX(j), src.attributes.uv.getY(j)); C.push(col.r / peak, col.g / peak, col.b / peak); } }
        const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); q.setAttribute('normal', new THREE.Float32BufferAttribute(Q, 3)); if (U.length) q.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); if (o.instanceColor) q.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
        const mm = mat(m).clone(); mm.vertexColors = !!o.instanceColor; mm.color.multiplyScalar(peak); mm.color.setRGB(Math.min(1, mm.color.r), Math.min(1, mm.color.g), Math.min(1, mm.color.b)); c = new THREE.Mesh(mergeVertices(q, 1e-6), mm);
      } else { M.decompose(V(), new THREE.Quaternion(), s); let q = m.userData.triplanar ? unwrap(g, m, s) : g.clone(); if (!q.index) q = mergeVertices(q, 1e-6); c = new THREE.Mesh(q, mat(m)); }
      c.name = groups.length > 1 ? (name ? name + ' ' : '') + madeOf(m) : name || guess(o, m); out.push(c); }
    return out; };
  // Same tree, same origins. Hidden parts and ink outlines stay behind, and so do groups with nothing in them.
  const copy = o => { if (!o.visible || o.userData.ink) return null; const kids = o.children.map(copy).filter(Boolean), own = o.isMesh ? shapes(o, labelOf(o)) : []; if (!kids.length && !own.length) return null;
    const c = own.length === 1 ? own[0] : new THREE.Group(); if (own.length !== 1) { c.name = labelOf(o) || (own.length ? 'part' : 'group'); own.forEach(x => c.add(x)); } kids.forEach(k => c.add(k)); if (o !== model) o.matrix.decompose(c.position, c.quaternion, c.scale); return c; };
  const all = copy(model); if (all) { if (all.isMesh) root.add(all); else root.add(...all.children); }
  if (stand) { const b = new THREE.Box3().setFromObject(root), c = b.getCenter(V()); root.position.set(-c.x, 0, -c.z); const top = new THREE.Group(); top.name = root.name; top.add(root); return new GLTFExporter().parseAsync(top, { binary: true, maxTextureSize: size }); }
  return new GLTFExporter().parseAsync(root, { binary: true, maxTextureSize: Math.max(size, 2048) });
}
// For a button on the page: await download(model, 'radio.glb', { unit: .1 })
export async function download(model, name = 'model.glb', o) { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([await toGLB(model, o)], { type: 'model/gltf-binary' })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1e4); }
