// Cartoon look: flat colour in clear steps of light, soft shade in corners, and ink outlines.
// Use these instead of materials.js for the whole model, since cartoon and realistic surfaces look wrong side by side.
import * as THREE from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';

const ramps = {};
const ramp = steps => ramps[steps] ||= (() => { const n = 64, d = new Uint8Array(n * 4); for (let i = 0; i < n; i++) { const x = i / (n - 1) * steps, k = Math.min(steps - 1, Math.floor(x)), e = Math.min(1, (x - k) / .12), v = 255 * Math.min(1, (Math.max(0, k - 1) + (k ? e : 0)) / (steps - 1)); d.set([v, v, v, 255], i * 4); } const t = new THREE.DataTexture(d, n, 1); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return t; })();
// steps: 2 for comics, 3 for most things. shade: colour of the dark side, tinted rather than grey (blue-violet suits most).
// shine: 0 to 1, one crisp highlight for wet, glossy or metal things. rim: light along the edge.
export function toon(color, { steps = 3, shade = '#5a4b8c', shine = 0, rim = .25, glow = 0, ...o } = {}) {
  const m = new THREE.MeshToonMaterial({ color, gradientMap: ramp(steps), emissive: glow ? color : '#000', emissiveIntensity: glow, ...o }), u = { tShade: { value: new THREE.Color(shade) }, tShine: { value: shine }, tRim: { value: rim } };
  m.userData = { toon: true, shine, glow };
  m.onBeforeCompile = s => { Object.assign(s.uniforms, u); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 tShade; uniform float tShine, tRim;').replace('#include <opaque_fragment>', `
    { vec3 n = normalize(normal), v = normalize(vViewPosition), sun = vec3(0.);
      #ifdef STUDIO_LIGHTS
        sun = ( viewMatrix * vec4( studioSun, 0. ) ).xyz;
      #elif NUM_DIR_LIGHTS > 0
        sun = directionalLights[0].direction;
      #endif
      float lum = dot(outgoingLight, vec3(.333)) / max(dot(diffuseColor.rgb, vec3(.333)), .02);
      outgoingLight = mix(diffuseColor.rgb * tShade * 1.1, outgoingLight, smoothstep(.0, .55, lum)) + totalEmissiveRadiance * .5;
      float h = pow(max(dot(n, normalize(sun + v)), 0.), mix(20., 90., tShine)); float speck = 1. - smoothstep(.015, .05, length(fwidth(n)));   // a highlight smaller than a few pixels only twinkles
      outgoingLight += smoothstep(.45, .55, h) * tShine * .8 * speck;
      outgoingLight += diffuseColor.rgb * smoothstep(.62, .72, 1. - dot(n, v)) * tRim * max(n.y * .5 + .5, 0.); }
    #include <opaque_fragment>`); };
  m.customProgramCacheKey = () => 'toon'; return m;
}
// Ink lines round every part. Call once, after building. width in your units; keep it under 2% of the object's height.
// Thin parts such as stems and wires get thinner lines by themselves. Set mesh.userData.noOutline = true to skip one.
export function outline(model, { width = .02, color = '#2a1f33' } = {}) {
  const list = []; model.traverse(o => { if (o.isMesh && !o.userData.noOutline && !o.userData.ink && !(o.material.transparent && o.material.opacity < .5)) list.push(o); });
  const mats = new Map(), ink = w => mats.get(w) || mats.set(w, (() => { const m = new THREE.MeshBasicMaterial({ color, side: THREE.BackSide, toneMapped: false }); m.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('#include <begin_vertex>', `vec3 transformed = position + normalize(normal) * ${w.toFixed(5)};`).replace('#include <common>', '#include <common>\n#define USE_INK'); }; m.customProgramCacheKey = () => 'ink' + w.toFixed(5); return m; })()).get(w);
  for (const o of list) {
    // Lines need one shared normal per corner, or they split open at hard edges.
    let g = o.geometry.clone(); for (const k of Object.keys(g.attributes)) if (k !== 'position') g.deleteAttribute(k); g = mergeVertices(g, 1e-4); g.computeVertexNormals(); g.computeBoundingBox(); const s = g.boundingBox.getSize(new THREE.Vector3()), thin = [s.x, s.y, s.z].sort((a, b) => a - b)[1];
    const w = +Math.min(width, thin * .12 + width * .15).toFixed(4), m = o.isInstancedMesh ? new THREE.InstancedMesh(g, ink(w), o.count) : new THREE.Mesh(g, ink(w)); if (o.isInstancedMesh) m.instanceMatrix = o.instanceMatrix;
    m.userData.ink = true; m.castShadow = m.receiveShadow = false; m.raycast = () => {}; o.add(m);
  }
  return model;
}
