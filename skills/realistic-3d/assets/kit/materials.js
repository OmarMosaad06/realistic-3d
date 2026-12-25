// Surfaces with colour, relief and gloss variation from tex/ (made by scripts/textures.py).
// Textures are projected from three sides in the object's own space, so nothing needs UVs,
// the pattern keeps one real-world scale everywhere, and there are no stretched sides.
import * as THREE from 'three';

const loader = new THREE.TextureLoader(), cache = {}, waiting = [];
export const texturesReady = () => Promise.all(waiting);
let base = 'tex/'; export const setTextureFolder = p => { base = p; };
// How used things look. 'clean' is the default and stays the default: new, spotless, with only the slight gloss variation
// every real material has. 'lived': softer shine where hands go, a few faint marks close up. 'worn': rubbed edges,
// scratches, dust on top faces. Pick worn only when the subject has a reason to be old or used, or the user asks.
// Give one part its own level with { wear: 0..1 } (0 clean, .35 lived, 1 worn); under is the colour a rubbed edge exposes.
// bare: 1 when wear goes through paint to metal. Without `under`, plastic only polishes lighter, leather and wood go paler.
const UNDER = { wood: ['#e0c49a'], leather: ['#cfa67c'], cloth: ['#ffffff'], cast: ['#ffffff'] }, UNDER_MIX = { wood: .5, leather: .4, cloth: .2, cast: .22 };
const LEVELS = { clean: 0, lived: .35, worn: 1 }, wearAll = { value: 0 }, wearSize = { value: 1 }, marks = { value: null };
export function setWear(level = 'clean') { wearAll.value = LEVELS[level] ?? level; if (wearAll.value > 0) marks.value = map('marks_c'); }
export const setWearSize = s => { wearSize.value = s; };            // studio.fit() calls this with the subject's size
const map = (file, srgb) => (cache[file] ||= (() => {
  let ok; waiting.push(new Promise(r => { ok = r; }));
  const t = loader.load(base + file + '.jpg', ok, undefined, () => { console.error('Missing texture ' + base + file + '.jpg. Run scripts/textures.py'); ok(); });
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t;
})());

// plain(): one colour, still with a breath of gloss variation so highlights don't look printed.
export const plain = (color, rough = .5, { metal = 0, ...o } = {}) => surface('smudge', color, { rough, metal, tile: 1.2, bump: 0, ...o });

// kind: wood, cloth, knit, leather, plaster, concrete, stone, brushed, cast, paper, smudge
// vary: how uneven the gloss is, 0 to 1. Keep it low on paint, polish and varnish.
// tile: size of one repeat in your units. grain: axis the pattern's long direction follows ('x','y','z'), or 'spin' for
// rings around y, as on turned and polished metal. anisotropy (0..1) stretches highlights across the grain.
// through: colour of light coming through or bleeding inside (leaves, wax, skin, lampshades); thin: how much, 0 to 1.
export function surface(kind, color = '#ffffff', { rough, metal = 0, tile = 1, bump = 1, grain = 'x', tint = 1, vary = 1, wear, under, bare, veins = false, through, thin = .5, ...physical } = {}) {
  const typical = { wood: .75, cloth: 1, knit: 1, leather: .62, plaster: .95, concrete: .95, stone: .35, brushed: .38, cast: .55, paper: .95, smudge: .5 };
  const M = Object.keys(physical).some(k => /clearcoat|sheen|transmission|thickness|ior|iridescence|anisotropy|specular|attenuation/.test(k)) ? THREE.MeshPhysicalMaterial : THREE.MeshStandardMaterial;
  const m = new M({ color, roughness: rough ?? typical[kind], metalness: metal, ...physical });
  const u = { tMap: { value: map(kind + '_c', true) }, tNor: { value: map(kind + '_n') }, tRgh: { value: map(kind + '_r') }, tScale: { value: 1 / tile }, tBump: { value: bump }, tTint: { value: tint }, tVary: { value: vary }, tWear: wear === undefined ? wearAll : { value: wear }, tMarks: marks, tSize: wearSize, tBare: { value: bare ?? -1 }, tUnder: { value: under ? new THREE.Color(under) : new THREE.Color(color).lerp(new THREE.Color(...UNDER[kind] || ['#ffffff']), metal > .5 ? .4 : UNDER_MIX[kind] ?? .3) }, tThrough: { value: new THREE.Color(through ?? '#000') }, tThin: { value: thin } };
  if (wear > 0) marks.value = map('marks_c');
  // The grain's direction is a value and not a shader of its own: fewer shaders, faster start.
  const spin = grain === 'spin', axis = spin ? 'normalize(cross(vec3(0.,1.,0.), vTp + vec3(1e-5)))' : 'tOrder[0]'; u.tOrder = { value: new THREE.Matrix3(...{ y: [0, 1, 0, 1, 0, 0, 0, 0, 1], z: [0, 0, 1, 0, 1, 0, 1, 0, 0] }[grain] || [1, 0, 0, 0, 1, 0, 0, 0, 1]) };
  m.userData = { kind, triplanar: u, grain, veins };
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n#ifdef BAKED\nattribute vec3 tpos; attribute vec3 tnor;\n#endif\nvarying vec3 vTp, vTn; varying vec2 vLeaf;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
      #ifdef BAKED
        vTp = tpos; vTn = tnor; vLeaf = vec2(9.);
      #else
        vLeaf = vec2(uv.x * 2. - 1., uv.y);
        mat4 tM = modelMatrix;
        #ifdef USE_INSTANCING
          tM = tM * instanceMatrix;
        #endif
        vTp = position * vec3(length(tM[0].xyz), length(tM[1].xyz), length(tM[2].xyz)); vTn = normal;
        #ifdef USE_INSTANCING
          vTp += vec3(instanceMatrix[3].xyz) * 3.7;   // so neighbours don't share the same patch
        #endif
      #endif`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      uniform mat3 normalMatrix; varying vec3 vTp, vTn; varying vec2 vLeaf; float tVein = 0.;
      // Vein pattern of a leaf: x midrib and side veins, y how far the blade swells between them.
      vec2 tLeaf(vec2 l, vec2 aa){ float s = abs(l.x), m = .04 * (1.15 - l.y), mid = 1. - smoothstep(m, m + aa.x * 1.5 + .012, s), q = l.y * 10. - s * 2.1 + s * s * .7, w = .5 - abs(fract(q) - .5), side = (1. - smoothstep(.02, .07 + aa.y * 12., w)) * (1. - smoothstep(.6, .98, s)); float v = max(mid, side * .5); return vec2(v, sin(clamp(w * 2., 0., 1.) * 1.5708) * (1. - s * s) * .6 - v * .4); } uniform sampler2D tMap, tNor, tRgh; uniform float tScale, tBump, tTint, tVary, tWear, tSize, tThin; uniform sampler2D tMarks; uniform vec3 tUnder, tThrough; uniform float tBare;
      uniform mat3 tOrder; vec3 tSwap(vec3 p){ return tOrder * p; }
      vec3 tW; vec2 tX, tY, tZ; vec4 gX, gY, gZ;
      // Most faces look along one axis, so only the sides that count are read: a third of the work on boxes, walls and floors.
      vec4 tOne(sampler2D t, vec2 p, vec4 g, float w){ return w > 0. ? textureGrad(t, p, g.xy, g.zw) : vec4(.5, .5, 1., 1.); }
      vec4 tri(sampler2D t){ return tOne(t, tX, gX, tW.x) * tW.x + tOne(t, tY, gY, tW.y) * tW.y + tOne(t, tZ, gZ, tW.z) * tW.z; }
      vec3 tView(vec3 d){
        #ifdef BAKED
          return (viewMatrix * vec4(d, 0.)).xyz;
        #else
          return normalMatrix * d;
        #endif
      }
      // Axes for stretched highlights: x runs across the grain, where brushed metal scatters most.
      mat3 tFrame(vec3 n){ vec3 g = tView(${axis}); g -= n * dot(g, n); g = normalize(g + vec3(1e-5)); return mat3(cross(n, g), g, n); }
      vec4 tUsed;   // x: rubbed edge, y: scratch, z: print, w: dust`)
      .replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replace(/getTangentFrame\( - vViewPosition, normal,[\s\S]*?\);/, 'tFrame( normal );'))
      .replace('#include <map_fragment>', `#include <map_fragment>
      { vec3 p = tSwap(vTp) * tScale; tW = pow(abs(tSwap(normalize(vTn))), vec3(5.)); tW = max(tW / (tW.x + tW.y + tW.z) - .02, 0.); tW /= tW.x + tW.y + tW.z; tX = p.zy + .37; tY = p.xz + .71; tZ = p.xy;
        ${spin ? 'float a = atan(vTp.z, vTp.x), f = abs(normalize(vTn).y); tW = vec3(0., f, 1. - f); tX = vec2(0.); tY = vec2(.5 + sin(a) * .2, length(vTp.xz) * tScale); tZ = vec2(.5 + sin(a) * .2, vTp.y * tScale);' : ''}
        gX = vec4(dFdx(tX), dFdy(tX)); gY = vec4(dFdx(tY), dFdy(tY)); gZ = vec4(dFdx(tZ), dFdy(tZ)); }
      diffuseColor.rgb *= mix(vec3(1.), tri(tMap).rgb, tTint);
      ${veins ? `if (vLeaf.x < 5.) {
        float s = abs(vLeaf.x); tVein = tLeaf(vLeaf, fwidth(vLeaf)).x;
        vec3 deep = diffuseColor.rgb * mix(.62, .95, s * .7 + vLeaf.y * .3) * (.86 + .28 * texture2D(tRgh, vTp.xy * tScale * .7 + vTp.z).g);
        diffuseColor.rgb = mix(deep, mix(diffuseColor.rgb, vec3(.62, .72, .36), .5) * 1.12, tVein * .26);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.50, .47, .16), smoothstep(.9, 1., max(s, vLeaf.y)) * .35);
        if (!gl_FrontFacing) diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.36, .46, .26), .3);
      }` : ''}
      tUsed = vec4(0.);
      if (tWear > 0.) {
        vec3 k = vTp / (tSize * .8), w = pow(abs(normalize(vTn)), vec3(5.)); w /= w.x + w.y + w.z;
        vec3 mk = texture2D(tMarks, k.zy).rgb * w.x + texture2D(tMarks, k.xz).rgb * w.y + texture2D(tMarks, k.xy).rgb * w.z;
        float patchy = texture2D(tMarks, k.xy * .31 + k.z * .23).b;
        // Outward curvature: large on rounded edges, small on faces. That is where hands and tables rub.
        vec3 N0 = normalize(vNormal), P0 = -vViewPosition, nx = dFdx(N0), ny = dFdy(N0), px = dFdx(P0), py = dFdy(P0);
        float bend = (dot(nx, px) + dot(ny, py)) / max(dot(px, px) + dot(py, py), 1e-12) * tSize * (gl_FrontFacing ? 1. : -1.);
        float fine = texture2D(tMarks, k.xy * 3.1 + k.z * 2.3).b, where = smoothstep(.48, .66, patchy);
        float rim = smoothstep(16., 60., bend) * (fine * .55 + mk.b * .3 + where * .42);
        float rub = smoothstep(.72, .76, rim), ring = smoothstep(.66, .72, rim) - rub;
        float up = inverseTransformDirection(N0 * (gl_FrontFacing ? 1. : -1.), viewMatrix).y, old = smoothstep(.4, 1., tWear);
        tUsed = vec4(rub * old, mk.r * tWear, mk.g * min(tWear, .5) * smoothstep(.35, .6, patchy + .08), smoothstep(.5, .95, up) * old * smoothstep(.35, .8, mk.b) * .28);
        diffuseColor.rgb *= 1. - ring * old * .35;
        diffuseColor.rgb = mix(diffuseColor.rgb, tUnder, tUsed.x * .85);
        diffuseColor.rgb = mix(diffuseColor.rgb, tUnder, tUsed.y * old * .1);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.42, .38, .32), tUsed.w);
      }`)
      // The gloss map is centred on 0.5, so the roughness you ask for stays the average.
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = clamp(roughnessFactor * (1. + (tri(tRgh).g - .5) * .9 * tVary) + tUsed.y * .22 + tUsed.z * .22 + tUsed.w * .5 + tUsed.x * .1, .03, 1.);')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor = mix(metalnessFactor, tBare, tUsed.x * step(0., tBare)) * (1. - tUsed.w);')
      .replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>
      #ifdef USE_CLEARCOAT
        material.clearcoat *= 1. - max(tUsed.x, tUsed.w); material.clearcoatRoughness = min(material.clearcoatRoughness + tUsed.y * .2 + tUsed.z * .16, 1.);
      #endif`)
      // Light that enters the far side and comes out here, plus a softer edge between light and shade.
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
      ${through ? `{ vec3 inside = vec3(0.);
        #ifdef USE_ENVMAP
          inside += getIBLIrradiance(-geometryNormal) * .35;
        #endif
        #ifdef STUDIO_LIGHTS
          for (int i = 0; i < 2; i++) { float c = dot(geometryNormal, (viewMatrix * vec4(i == 0 ? studioSun : vec3(0., 1., 0.), 0.)).xyz); inside += (i == 0 ? studioKey : studioDome) * (saturate(-c) * .8 + max(saturate((c + .45) / 1.45) - saturate(c), 0.)); }
        #endif
        #if NUM_DIR_LIGHTS > 0
          for (int i = 0; i < NUM_DIR_LIGHTS; i++) { float c = dot(geometryNormal, directionalLights[i].direction); inside += directionalLights[i].color * (saturate(-c) * .8 + max(saturate((c + .45) / 1.45) - saturate(c), 0.)); }
        #endif
        reflectedLight.indirectDiffuse += inside * tThrough * tThin * RECIPROCAL_PI * (1. - tVein * .45); }` : ''}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      ${veins ? `if (vLeaf.x < 5.) { vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition), r1 = cross(sy, normal), r2 = cross(normal, sx); float det = dot(sx, r1); vec2 aa = fwidth(vLeaf); float h0 = tLeaf(vLeaf, aa).y; vec2 dh = vec2(tLeaf(vLeaf + dFdx(vLeaf), aa).y - h0, tLeaf(vLeaf + dFdy(vLeaf), aa).y - h0) * length(vTn) * tSize * .008; vec3 gr = sign(det) * (dh.x * r1 + dh.y * r2); normal = normalize(abs(det) * normal - gr); }` : ''}
      if (tBump > 0.) {
        ${spin ? 'float s1 = texture2D(tNor, tY).y * 2. - 1., s2 = texture2D(tNor, tZ).y * 2. - 1.; vec3 d = vec3(normalize(vTp.xz + 1e-5), 0.).xzy * s1 * tW.y + vec3(0., s2, 0.) * tW.z;' : `vec3 a = tOne(tNor, tX, gX, tW.x).xyz * 2. - 1., b = tOne(tNor, tY, gY, tW.y).xyz * 2. - 1., c = tOne(tNor, tZ, gZ, tW.z).xyz * 2. - 1.;
        vec3 d = vec3(0., a.y, a.x) * tW.x + vec3(b.x, 0., b.y) * tW.y + vec3(c.x, c.y, 0.) * tW.z;
        d = tSwap(d);`} vec3 n = normalize(vTn); d -= n * dot(d, n);
        #ifdef BAKED
          vec3 q = (viewMatrix * vec4(d, 0.)).xyz; normal = normalize(normal + (q - normal * dot(q, normal)) * tBump);
        #else
          normal = normalize(normal + normalMatrix * d * tBump * faceDirection);
        #endif
      }`);
  };
  m.customProgramCacheKey = () => 'surface4' + spin + !!through + veins;
  return m;
}

// A repeating picture of your own, tex/NAME_c.jpg: planks, tiles, terrazzo. relief: NAME_n.jpg, gloss: NAME_r.jpg.
// This one does need UVs; make them in your unit divided by the size of one repeat.
export const pictured = (name, { relief = false, gloss = false, bump = 1, rough = 1, ...o } = {}) => new THREE.MeshStandardMaterial({ map: map(name + '_c', true), ...(relief && { normalMap: map(name + '_n'), normalScale: new THREE.Vector2(bump, bump) }), ...(gloss && { roughnessMap: map(name + '_r') }), roughness: rough, ...o });

// Ready-made starting points. All take overrides: metal('#c8ccd0', { rough: .15 }).
export const metal = (color = '#cfd3d6', o = {}) => surface('smudge', color, { rough: .22, metal: 1, bump: 0, tile: 1.5, ...o });
export const brushed = (color = '#c9cdd0', o = {}) => surface('brushed', color, { rough: .38, metal: 1, bump: .4, ...o });   // on tubes and cylinders add anisotropy: .6; on flat plates it only dulls them
// Turned or spun metal: knobs, hubs, pans, watch backs. Rings run around y, so model the part upright and rotate its group.
export const spun = (color = '#c9cdd0', o = {}) => brushed(color, { grain: 'spin', rough: .3, anisotropy: .75, ...o });
export const plastic = (color, o = {}) => surface('cast', color, { rough: .42, tile: .5, bump: .25, ...o });
export const rubber = (color = '#1b1c1e', o = {}) => surface('cast', color, { rough: .85, tile: .4, bump: .6, ...o });
export const carPaint = (color, o = {}) => surface('smudge', color, { rough: .42, metal: .3, bump: 0, vary: .3, specularIntensity: .3, clearcoat: 1, clearcoatRoughness: .04, under: '#b4b7ba', bare: 1, ...o });
export const glazed = (color, o = {}) => surface('smudge', color, { rough: .45, bump: 0, vary: .4, specularIntensity: .4, clearcoat: 1, clearcoatRoughness: .06, ...o });
export const leather = (color, o = {}) => surface('leather', color, { rough: .58, ...o });
export const velvet = (color, o = {}) => surface('cloth', color, { rough: 1, bump: .4, sheen: .7, sheenRoughness: .35, sheenColor: new THREE.Color(color).lerp(new THREE.Color('#ffffff'), .2), ...o });
export const fabric = (color, o = {}) => surface('cloth', color, { sheen: .35, sheenRoughness: .8, sheenColor: new THREE.Color(color).lerp(new THREE.Color('#ffffff'), .5), ...o });
export const wood = (color = '#c08b57', o = {}) => surface('wood', color, { ...o });
export const lacquered = (color = '#8a5533', o = {}) => surface('wood', color, { rough: .6, vary: .3, bump: .15, specularIntensity: .35, clearcoat: .85, clearcoatRoughness: .09, ...o });
// Thin glass: cheap and safe over any background. For a solid lens or a filled bottle use clearGlass().
export const glass = (color = '#dfeeee', o = {}) => { const m = new THREE.MeshPhysicalMaterial({ color, roughness: .03, transparent: true, opacity: .16, depthWrite: false, envMapIntensity: 1.6, side: THREE.DoubleSide, ...o }); return m; };
export const clearGlass = (color = '#ffffff', o = {}) => new THREE.MeshPhysicalMaterial({ color, roughness: .02, transmission: 1, thickness: .3, ior: 1.5, attenuationDistance: 2, ...o });
export const skinLike = (color = '#c68f6a', o = {}) => surface('leather', color, { rough: .55, bump: .12, tile: .4, sheen: .5, sheenRoughness: .5, sheenColor: new THREE.Color('#ff9a7a'), through: '#c8452c', thin: .35, ...o });
// Leaves and petals glow when lit from behind. Wax, soap, candle, jade and milky plastic soften inside.
export const leaf = (color = '#3f7238', o = {}) => surface('paper', color, { rough: .36, tile: .5, bump: .2, veins: true, side: THREE.DoubleSide, through: new THREE.Color(color).lerp(new THREE.Color('#c8e04a'), .35), thin: .3, ...o });
export const wax = (color = '#efe2c6', o = {}) => surface('smudge', color, { rough: .42, bump: 0, vary: .4, ior: 1.45, through: new THREE.Color(color).lerp(new THREE.Color('#e08a3c'), .4), thin: .7, ...o });
export const lit = (color, power = 2) => new THREE.MeshStandardMaterial({ color: '#111111', emissive: color, emissiveIntensity: power });
