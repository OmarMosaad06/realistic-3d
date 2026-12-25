// Loads what scripts/bake.py made: still geometry merged per material, plus one light map per lamp
// and one for the sky. Each lamp still switches and dims by itself, with bounced light and soft
// shadows that cost almost nothing, even on a phone.
//   const baked = await loadBaked(model); baked.lamp('desk', 1.2); baked.sky('#dfe9ff', .8);
// A lamp's power is the brightness of the brightest spot it lights: 1 to 2.5 is a normal evening.
import * as THREE from 'three';

// Every mesh that never moves, with its material number. userData.part = 'name' on a group keeps it as a
// separate piece you can still move or hide as a whole: a wall, a roof, a lid. The baker finishes and lights what it hides.
export function stillMeshes(root) {
  const meshes = [], materials = [];
  (function walk(o, part) {
    if (o.userData.live || o.isSprite || o.isLight || o.isPoints || o.isLine) return;
    part = o.userData.part ?? part;
    if (o.isMesh && o.material.isMeshStandardMaterial && !o.material.transparent && !(o.material.transmission > 0)) { let i = materials.indexOf(o.material); if (i < 0) i = materials.push(o.material) - 1; meshes.push({ mesh: o, part, material: i }); }
    for (const c of o.children) walk(c, part);
  })(root, 'still');
  return { meshes, materials };
}
const bytes = text => { if (Uint8Array.fromBase64) return Uint8Array.fromBase64(text).buffer; const s = atob(text), b = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i); return b.buffer; };
const get = async url => { const r = await fetch(url); if (!r.ok) throw new Error('Missing ' + url + '. Run scripts/bake.py'); return r.json(); };

export async function loadBaked(root, { folder = 'baked/', progress = () => {} } = {}) {
  const tl = new THREE.TextureLoader(), meta = await get(folder + 'scene.json'); let got = 0; const total = meta.lamps.length + 2, step = p => p.then(x => { progress(++got / total); return x; });
  const map = (n, red) => step(tl.loadAsync(folder + n + '.jpg')).then(t => { t.flipY = false; t.generateMipmaps = false; t.minFilter = THREE.LinearFilter;   /* smaller copies would mix neighbouring patches */ if (red) t.format = THREE.RedFormat; t.needsUpdate = true; return t; });
  const [bin, sky, ...maps] = await Promise.all([step(get(folder + 'scene.bin.json')), map('sky'), ...meta.lamps.map((_, i) => map('lamp' + i, true))]);
  const raw = bytes(bin.data), { meshes, materials } = stillMeshes(root);
  if (materials.length !== meta.materials) throw new Error('The bake is older than the model. Run scripts/bake.py again.');
  const n = meta.lamps.length, u = { lmSky: { value: sky }, skyColor: { value: new THREE.Color('#dfe8f6') }, room: { value: .35 } };
  meta.lamps.forEach((_, i) => { u['lm' + i] = { value: maps[i] }; u['lk' + i] = { value: new THREE.Color(0, 0, 0) }; u['lp' + i] = { value: new THREE.Vector3(...meta.lampAt[i]) }; });
  const at = (a, T, s, norm) => new THREE.BufferAttribute(new T(raw, a[0], a[1]), s, norm);
  const place = (n, s) => { const q = new Uint16Array(raw, meta[n][0], meta[n][1]), [lo, size] = meta.boxes[n], f = new Float32Array(q.length); for (let i = 0; i < q.length; i++) f[i] = lo[i % s] + q[i] / 65535 * size[i % s]; return new THREE.BufferAttribute(f, s); };
  const attrs = { position: place('position', 3), normal: at(meta.normal, Int8Array, 4, true), tpos: place('tpos', 3), tnor: at(meta.tnor, Int8Array, 4, true), lm: at(meta.lm, Uint16Array, 2, true), tint: at(meta.tint, Uint8Array, 1, true), uv: place('pic', 2), la: at(meta.la, Uint8Array, 4, true), lb: at(meta.lb, Uint8Array, 4, true) }, index = new Uint32Array(raw, meta.index[0], meta.index[1]);
  const box = new THREE.Box3().setFromObject(root), sphere = box.getBoundingSphere(new THREE.Sphere()), lit = materials.map(m => withLight(m, u, n)), parts = {};
  const holder = new THREE.Group(); holder.applyMatrix4(new THREE.Matrix4().fromArray(meta.home).invert());   // the model may have been moved since
  for (const g of meta.groups) { const geo = new THREE.BufferGeometry(); for (const k in attrs) geo.setAttribute(k, attrs[k]); geo.setIndex(new THREE.BufferAttribute(index.subarray(g.start, g.start + g.count), 1)); geo.boundingSphere = sphere; const m = new THREE.Mesh(geo, lit[g.material]); m.castShadow = m.receiveShadow = true; m.raycast = () => {}; m.userData.live = true; (parts[g.part] ||= holder.add(new THREE.Group()).children.at(-1)).add(m); }
  holder.userData.live = true; root.add(holder); for (const { mesh } of meshes) mesh.visible = false;      // still there, so taps can hit them
  const cuts = new Map();
  return { parts, uniforms: u, range: meta.range,
    // Cuts these pieces off along a THREE.Plane, so a wall can slide down into the floor and disappear there. Never squash a
    // piece flat to hide it: its windows, frames and curtains get crushed with it. Needs renderer.localClippingEnabled = true.
    cut(names, plane) { for (const n of [names].flat()) for (const m of parts[n].children) { let c = cuts.get(m.material); if (!c) { c = withLight(m.material.userData.source, u, meta.lamps.length); c.clippingPlanes = [plane]; c.clipShadows = true; cuts.set(m.material, c); } m.material = c; } return this; },
    lamp(name, power, color = '#ffb56b') { const i = meta.lamps.indexOf(name); u['lk' + i].value.set(color).multiplyScalar(power); return this; }, sky(color, power) { u.skyColor.value.set(color).multiplyScalar(power); u.room.value = Math.min(1, power); return this; } };
}

function withLight(src, u, n) {
  const m = src.clone(), first = src.onBeforeCompile, L = [...Array(n).keys()], C = THREE.ShaderChunk; m.userData = { ...src.userData, source: src }; m.defines = { ...m.defines, BAKED: '' };
  m.onBeforeCompile = (s, r) => {
    first?.call(src, s, r); Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 lm; attribute float tint; attribute vec4 la, lb; varying vec4 vLa, vLb; centroid varying vec2 vLm; centroid varying float vTint;' + (m.userData.triplanar ? '' : 'attribute vec3 tpos, tnor;')).replace('#include <uv_vertex>', '#include <uv_vertex>\nvLm = lm; vLa = la; vLb = lb; vTint = tint * 2.;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec4 vLa, vLb;   // light kept in the points of small round parts, used where vLb.w is 1
      centroid varying vec2 vLm; centroid varying float vTint; uniform sampler2D lmSky; uniform vec3 skyColor; uniform float room;
      ${L.map(i => `uniform sampler2D lm${i}; uniform vec3 lk${i}, lp${i};`).join('\n')}
      vec3 lampLight(sampler2D t, float p, vec3 k){ float e = vLb.w > .5 ? p : texture2D(t, vLm).r; return k * e * e; }`)
      .replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.rgb *= vTint;')
      // Lamps and small lights come from the maps; only the sun-like key light stays live.
      .replace('#include <lights_fragment_begin>', C.lights_fragment_begin.replace('( NUM_POINT_LIGHTS > 0 )', '( 0 > 1 )').replace('( NUM_SPOT_LIGHTS > 0 )', '( 0 > 1 )') + `
      vec3 open = vLb.w > .5 ? vLb.rgb : texture2D(lmSky, vLm).rgb; open *= open; vec3 lamps = vec3(0.), one, dir;
      ${L.map(i => `one = lampLight(lm${i}, vLa[${i}], lk${i}); lamps += one; dir = normalize((viewMatrix * vec4(lp${i}, 1.)).xyz - geometryPosition); reflectedLight.directSpecular += one * 2.2 * smoothstep(0., .3, dot(geometryNormal, dir)) * BRDF_GGX(dir, geometryViewDir, geometryNormal, material);`).join('\n')}
      irradiance = PI * (open * skyColor + lamps);`)
      .replace('#include <lights_fragment_maps>', C.lights_fragment_maps.replace(/iblIrradiance \+= getIBLIrradiance\( geometryNormal \)[^;]*;/, '') + `
      radiance *= (smoothstep(0., .75, dot(open, vec3(.333))) * .9 + .1) * room; radiance += lamps * .1 * (1. - material.roughness);`);
  };
  m.customProgramCacheKey = () => 'baked' + n + src.customProgramCacheKey(); return m;
}
