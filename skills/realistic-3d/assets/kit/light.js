// Soft light, worked out once and baked onto the model, the way studios do it. The big softbox and the sky are split into
// many small lights, each with its own little shadow map. Every corner point of the model looks at all of them once and
// keeps the answer. Four things keep deep shade free of dots: large faces first get extra points where a shadow crosses
// them, a point speaks for a small area and not one spot, points buried in another part are left out, and neighbours are
// averaged. After that a picture costs almost nothing, and a turning picture has exactly the light of a still one.
// While a part moves or the light swings, the same bake runs every frame with fewer lights, and only its changes are added to
// the full light. So shade follows the moving part, and everything else keeps exactly the light it had. studio.js drives this file.
import * as THREE from 'three';

const coarse = matchMedia('(pointer: coarse)').matches, EDGE = 1.03, WIDE = 2048;    // a tile covers slightly more than the model
export const RAYS = coarse ? 32 : 64, GRID = coarse ? 6 : 8;
const own = t => { t.clone = () => t; t.isRenderTargetTexture = false; return t; };  // one texture for all materials
const shadowMap = () => { const t = new THREE.DepthTexture(1, 1, THREE.UnsignedShortType); t.compareFunction = THREE.LessEqualCompare; t.minFilter = t.magFilter = THREE.LinearFilter; return own(t); };
const sheet = (type = THREE.UnsignedByteType) => { const rt = new THREE.WebGLRenderTarget(WIDE, 1, { type, depthBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, generateMipmaps: false }); own(rt.texture); return rt; }, baked = sheet();
// One shared set of numbers. three.js copies plain values per material but passes typed arrays on, so all materials see the same.
export const U = {
  studioNear: { value: new Float32Array([0, 0, 0, 1e6]) },               // the subject's centre and radius
  studioRay: { value: new Float32Array(RAYS * 8) },                      // directions: the softbox first, then the sky
  studioRun: { value: new Float32Array([0, RAYS, GRID, 0]) },            // first ray, how many, tiles per row, extra blur
  studioFit: { value: new Float32Array([.003, .004, .5]) },              // size of a shadow texel (softbox, sky), width of the softbox
  studioKey: { value: new Float32Array(3) }, studioDome: { value: new Float32Array(3) }, studioSun: { value: new Float32Array([0, 1, 0]) },
  studioHard: { value: new Float32Array(2) }, studioSharpMap: { value: shadowMap() },   // a small hard light: on or off, texel; its one large map
  studioKeyMap: { value: shadowMap() }, studioDomeMap: { value: shadowMap() }, studioE: { value: baked.texture },
};
for (const k of ['physical', 'toon', 'lambert', 'phong']) Object.assign(THREE.ShaderLib[k].uniforms, U);

const LOOK = `
#define RAYS ${RAYS}
#ifndef STUDIO_NEAR
  uniform vec4 studioNear;
#endif
uniform vec4 studioRun, studioRay[ ${RAYS * 2} ]; uniform vec3 studioFit;
uniform highp sampler2DShadow studioKeyMap, studioDomeMap;
// Can this point see small light i? p is measured from the subject's centre, in radii.
float studioSee( highp sampler2DShadow m, const in vec3 p, const in vec3 l, const in int i ) {
  vec3 x = normalize( vec3( - l.y, l.x, 0. ) ); vec2 q = vec2( dot( p, x ), dot( p, cross( l, x ) ) );
  if ( max( abs( q.x ), abs( q.y ) ) > 1. ) return 1.;
  int g = int( studioRun.z ); vec3 c = vec3( ( vec2( float( i % g ), float( i / g ) ) + q * ${(.5 / EDGE).toFixed(6)} + .5 ) / studioRun.z, ( ${EDGE} - dot( p, l ) ) / ${(EDGE * 2).toFixed(4)} );
  if ( studioRun.w == 0. ) return textureLod( m, c, 0. );
  vec2 r = vec2( studioRun.w, - studioRun.w ); return ( textureLod( m, c + vec3( r.x * .38, r.x * .92, 0. ), 0. ) + textureLod( m, c + vec3( r.x * .92, r.y * .38, 0. ), 0. ) + textureLod( m, c + vec3( r.y * .38, r.y * .92, 0. ), 0. ) + textureLod( m, c + vec3( r.y * .92, r.x * .38, 0. ), 0. ) ) * .25;
}
// How much of the softbox (x) and the sky (y) reaches a point with this normal. 1 means nothing is in the way.
// spread: size of the patch around the point that it speaks for. Every small light looks from another spot of it, so a shadow
// edge that passes between two points comes out as a soft step and not as a row of dots.
vec2 studioOpen( const in vec3 p, const in vec3 n, const in float spread ) {
  vec2 got = vec2( 0. ), all = vec2( 1e-5 ); int k = int( studioRun.y ); vec3 u = normalize( abs( n.y ) < .9 ? vec3( - n.z, 0., n.x ) : vec3( 0., n.z, - n.y ) ), w = cross( n, u );
  for ( int j = 0; j < k; j ++ ) {
    int i = int( studioRun.x ) + j; float far = sqrt( ( float( j ) + .5 ) / float( k ) ) * spread, turn = float( i ) * 2.39996; vec3 at = p + ( u * cos( turn ) + w * sin( turn ) ) * far + n * far * .2, l = studioRay[ i ].xyz; float t = dot( n, l ), c = max( t, 0. ) + .01; all.x += c;
    if ( t > - .1 ) got.x += c * studioSee( studioKeyMap, at + n * studioFit.x * ( .3 + 1.3 * sqrt( max( 0., 1. - t * t ) ) ), l, i );
    l = studioRay[ i + RAYS ].xyz; t = dot( n, l ); c = max( t, 0. ) + .01; all.y += c;
    if ( t > - .1 ) got.y += c * studioSee( studioDomeMap, at + n * studioFit.y * ( .3 + 1.3 * sqrt( max( 0., 1. - t * t ) ) ), l, i );
  }
  return got / all;
}
`;
const C = THREE.ShaderChunk, HERE = '#if ( NUM_DIR_LIGHTS > 0 ) && defined( RE_Direct )';
if (!C.lights_fragment_begin.includes(HERE)) console.error('light.js was written for three.js 0.180; this version lights surfaces differently.');
// centroid: at the rim of a face, read the light inside the face. Without it the rims of dark places get bright dots.
// studioId: where this point's answer is written, and for repeated parts how far to step per copy. 0: not baked, so look now.
C.shadowmap_pars_vertex += '\nattribute vec2 studioId; centroid varying vec2 vStudio; uniform highp sampler2D studioE; uniform bool receiveShadow;' + LOOK;
C.shadowmap_vertex += `\n{ int id = int( studioId.x + .5 ) + gl_InstanceID * int( studioId.y + .5 ); vStudio = vec2( 1. ); if ( studioId.x > .5 ) vStudio = texelFetch( studioE, ivec2( id % ${WIDE}, id / ${WIDE} ), 0 ).rg;
  else if ( receiveShadow ) vStudio = studioOpen( ( cameraPosition + ( vec4( mvPosition.xyz, 0. ) * viewMatrix ).xyz - studioNear.xyz ) / studioNear.w, normalize( ( vec4( transformedNormal, 0. ) * viewMatrix ).xyz ), 0. ); }\n`;
C.lights_pars_begin += `\n#define STUDIO_LIGHTS\ncentroid varying vec2 vStudio; uniform vec3 studioKey, studioDome, studioSun, studioFit; uniform vec2 studioHard; uniform highp sampler2DShadow studioSharpMap;
#ifndef STUDIO_NEAR
  uniform vec4 studioNear;
#endif
// A small hard light (cartoons) has a crisp shadow edge that points can't hold, so it gets one large shadow map, read per pixel.
float studioSharp( in vec3 p, const in vec3 n ) {
  vec3 l = studioSun, x = normalize( vec3( - l.y, l.x, 0. ) ); float t = dot( n, l ); p += n * ( studioHard.y * ( 1. + 2.5 * sqrt( max( 0., 1. - t * t ) ) ) + .014 * smoothstep( .55, .05, t ) );   // the more it turns away, the further out: no torn edges on rough shapes
  vec2 q = vec2( dot( p, x ), dot( p, cross( l, x ) ) ); if ( max( abs( q.x ), abs( q.y ) ) > 1. ) return 1.;
  vec3 c = vec3( q * ${(.5 / EDGE).toFixed(6)} + .5, ( ${EDGE} - dot( p, l ) ) / ${(EDGE * 2).toFixed(4)} ); float s = 0.; for ( int i = 0; i < 9; i ++ ) s += textureLod( studioSharpMap, c + vec3( float( i % 3 - 1 ), float( i / 3 - 1 ), 0. ) * vec3( vec2( studioHard.y * .7 * ${(.5 / EDGE).toFixed(6)} ), 0. ), 0. );
  return smoothstep( .15, .85, s / 9. );
}
// The light of a wide source on a surface with nothing in the way: a cosine with its corner rounded off. x: softbox, y: sky.
float studioBend( const in float x, const in float w ) { return abs( x ) < w ? ( x + w ) * ( x + w ) / ( 4. * w ) : max( x, 0. ); }
vec2 studioFull( const in vec3 n ) {
  float d = dot( n, studioSun ), w = studioFit.z; vec2 e = vec2( studioBend( d / sqrt( 1. + .47 * w * w ), w * .84 * sqrt( max( 0., 1. - d * d ) ) + .001 ), studioBend( n.y * .789, .72 * sqrt( max( 0., 1. - n.y * n.y ) ) + .001 ) );
  #ifdef TOON
    e.y = smoothstep( - 1.05, 1.05, n.y );
  #endif
  return e;
}
`;
C.lights_fragment_begin = C.lights_fragment_begin.replace(HERE, `#ifdef RE_Direct
{
  vec3 wn = inverseTransformDirection( geometryNormal, viewMatrix ); vec2 full = studioFull( wn ), open = receiveShadow ? vStudio : vec2( 1. );
  if ( receiveShadow && studioHard.x > 0. ) open.x = studioSharp( ( cameraPosition + ( vec4( - vViewPosition, 0. ) * viewMatrix ).xyz - studioNear.xyz ) / studioNear.w, inverseTransformDirection( nonPerturbedNormal, viewMatrix ) );
  directLight.direction = normalize( ( viewMatrix * vec4( studioSun, 0. ) ).xyz ); directLight.visible = true;
  #ifdef TOON
    reflectedLight.directDiffuse += ( getGradientIrradiance( geometryNormal, directLight.direction ) * studioKey * open.x + studioDome * full.y * open.y ) * BRDF_Lambert( material.diffuseColor );
  #else
    reflectedLight.directDiffuse += ( studioKey * full.x * open.x + studioDome * full.y * open.y ) * BRDF_Lambert( material.diffuseColor );
  #endif
  #ifdef STANDARD
    // Highlights: the softbox has a width, which spreads its highlight. The sky is one wide soft glow from above.
    float w2 = pow2( studioFit.z * .35 ); PhysicalMaterial wide = material; wide.roughness = sqrt( sqrt( pow4( material.roughness ) + w2 ) );
    #ifdef USE_CLEARCOAT
      wide.clearcoatRoughness = sqrt( sqrt( pow4( material.clearcoatRoughness ) + w2 ) );
    #endif
    ReflectedLight lost = ReflectedLight( vec3( 0. ), vec3( 0. ), vec3( 0. ), vec3( 0. ) ); directLight.color = studioKey * open.x;
    RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, wide, lost ); reflectedLight.directSpecular += lost.directSpecular;
    vec3 glow = studioDome * .442 * open.y; float up = inverseTransformDirection( reflect( - geometryViewDir, geometryNormal ), viewMatrix ).y;
    reflectedLight.directSpecular += glow * max( up, 0. ) * smoothstep( .48 - .5 * material.roughness, .58 + .5 * material.roughness, up ) * EnvironmentBRDF( geometryNormal, geometryViewDir, material.specularColor, material.specularF90, material.roughness );
    #ifdef USE_CLEARCOAT
      up = inverseTransformDirection( reflect( - geometryViewDir, geometryClearcoatNormal ), viewMatrix ).y;
      clearcoatSpecularDirect += glow * max( up, 0. ) * smoothstep( .48 - .5 * material.clearcoatRoughness, .58 + .5 * material.clearcoatRoughness, up ) * EnvironmentBRDF( geometryClearcoatNormal, geometryViewDir, material.clearcoatF0, material.clearcoatF90, material.clearcoatRoughness );
    #endif
  #endif
}
#endif

` + HERE);

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), halton = (i, b) => { let f = 1, v = 0; for (; i; i = Math.floor(i / b)) { f /= b; v += f * (i % b); } return v; };
const lit = o => o.isMesh && !o.isSkinnedMesh && [o.material].flat().some(m => m.visible), casts = o => lit(o) && o.castShadow;
const takes = o => lit(o) && o.receiveShadow && [o.material].flat().some(m => m.isMeshStandardMaterial || m.isMeshToonMaterial || m.isMeshLambertMaterial || m.isMeshPhongMaterial);
const freeze = m => { m.matrixAutoUpdate = m.matrixWorldAutoUpdate = m.frustumCulled = false; return m; };

export class SoftLight {
  // tile: pixels per small shadow map for the softbox; the sky's are smaller because it is softer.
  constructor(renderer, { tile = coarse ? 512 : 768 } = {}) {
    this.r = renderer; this.free = new Set(); this.known = []; this.ids = 1; this.seen = new WeakMap(); this.asks = new WeakMap();
    const most = renderer.capabilities.maxTextureSize, make = (t, map) => { const px = Math.min(t, Math.floor(most / GRID)), rt = new THREE.WebGLRenderTarget(px * GRID, px * GRID, { format: THREE.RedFormat, depthTexture: map }); rt.scissorTest = true; rt.px = px; return rt; };
    this.key = make(tile, U.studioKeyMap.value); this.dome = make(coarse ? 384 : 512, U.studioDomeMap.value); U.studioFit.value.set([2 * EDGE / this.key.px, 2 * EDGE / this.dome.px, .5]);
    this.plain = new THREE.MeshBasicMaterial({ colorWrite: false, side: THREE.DoubleSide }); this.scene = freeze(new THREE.Scene()); this.dots = freeze(new THREE.Scene()); this.probes = freeze(new THREE.Scene()); this.page = { value: new THREE.Vector2(WIDE, 1) };
    this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, .1, 1); this.cam.matrixAutoUpdate = this.cam.matrixWorldAutoUpdate = false; this.test = sheet();
    // Every point of the model draws one dot into its own place on the sheet.
    this.ask = new THREE.ShaderMaterial({ uniforms: { ...U, page: this.page }, depthTest: false, depthWrite: false, vertexShader: `attribute vec2 studioId, spread; uniform vec2 page; uniform vec4 studioNear; varying vec3 p, n; varying float size;
      #define STUDIO_NEAR
      #ifdef MANY
        attribute mat4 copy;
      #else
        const mat4 copy = mat4(1.);
      #endif
      void main(){ size = spread.x; mat4 M = modelMatrix * copy; p = ((M * vec4(position, 1.)).xyz - studioNear.xyz) / studioNear.w; n = transpose(inverse(mat3(M))) * normal; float id = floor(studioId.x + .5) + float(gl_InstanceID) * floor(studioId.y + .5); gl_Position = vec4((vec2(mod(id, page.x), floor(id / page.x)) + .5) / page * 2. - 1., 0., 1.); gl_PointSize = 1.; }`,
      fragmentShader: 'varying vec3 p, n; varying float size;' + LOOK + 'void main(){ gl_FragColor = vec4(studioOpen(p, normalize(n), size), 0., 1.); }' }); this.askMany = this.ask.clone(); this.askMany.uniforms = this.ask.uniforms; this.askMany.defines = { MANY: 1 };
    // Then every point is averaged with its neighbours. Points buried in another part (spread.y is 0) only listen.
    this.blend = new THREE.ShaderMaterial({ uniforms: { from: { value: null }, page: this.page }, depthTest: false, depthWrite: false, vertexShader: `attribute vec2 studioId, spread; attribute vec4 nearA, nearB; uniform highp sampler2D from; uniform vec2 page; varying vec4 mean;
      vec4 at(float id){ int i = int(id + .5) + gl_InstanceID * int(studioId.y + .5); return texelFetch(from, ivec2(i % ${WIDE}, i / ${WIDE}), 0); }
      void main(){ vec4 s = at(studioId.x) * spread.y, lo = vec4(1.), hi = vec4(0.), v; float w = spread.y; for (int i = 0; i < 4; i++) { if (nearA[i] > .5) { v = at(nearA[i]); s += v; lo = min(lo, v); hi = max(hi, v); w++; } if (nearB[i] > .5) { v = at(nearB[i]); s += v; lo = min(lo, v); hi = max(hi, v); w++; } } mean = w > 0. ? s / w : at(studioId.x); if (w > 2.9) mean = clamp(mean, lo, hi);
        float id = floor(studioId.x + .5) + float(gl_InstanceID) * floor(studioId.y + .5); gl_Position = vec4((vec2(mod(id, page.x), floor(id / page.x)) + .5) / page * 2. - 1., 0., 1.); gl_PointSize = 1.; }`, fragmentShader: 'varying vec4 mean; void main(){ gl_FragColor = mean; }' });
    this.raw = sheet(); this.mid = sheet(); this.fast = sheet(); this.shift = sheet(THREE.HalfFloatType); this.sum = flat(SUM, { a: { value: null }, b: { value: null }, s: { value: 1 } }); const big = coarse ? 2048 : 4096; this.sharp = new THREE.WebGLRenderTarget(1, 1, { format: THREE.RedFormat, depthTexture: U.studioSharpMap.value }); this.sharp.px = Math.min(big, most);
  }
  // Where the light comes from. key: direction to the softbox. size: how big it is, 1 (hard) to 6 (very soft).
  aim(key, size) {
    const kx = V(0, 1, 0).cross(key).normalize(), ky = key.clone().cross(kx); this.dirs = []; this.low = key.y;
    for (let n = 0; n < RAYS; n++) { const a = halton(n + 1, 2) * 6.283, s = Math.sqrt(halton(n + 1, 3)) * size * .11; this.dirs.push(key.clone().addScaledVector(kx, Math.cos(a) * s).addScaledVector(ky, Math.sin(a) * s).normalize()); }
    for (let n = 0; n < RAYS; n++) { const phi = n * 4.4429 + n * n * .017, up = Math.sqrt(1 - ((n * .61803 + .5) % 1) * .72), out = Math.sqrt(1 - up * up); this.dirs.push(V(Math.cos(phi) * out, up, Math.sin(phi) * out)); }
    this.ready = false; U.studioSun.value.set(key.toArray()); U.studioFit.value[2] = size * .11; U.studioHard.value.set([+(size <= .8), 2 * EDGE / this.sharp.px]);
  }
  colour(key, dome) { U.studioKey.value.set(key); U.studioDome.value.set(dome); }
  around(center, reach) { this.center = center; this.reach = reach; U.studioNear.value.set([...center.toArray(), reach]); }

  // Gathers what casts shadows. Everything that keeps still becomes one single mesh, so a shadow map costs one draw call.
  // Parts that turn out to move are kept apart from then on. Returns true when anything changed.
  gather(root) {
    root.updateMatrixWorld(); const now = []; root.traverseVisible(o => { if (casts(o) || takes(o)) now.push(o); });
    let changed = now.length !== this.known.length, moved = false; const steady = o => { for (; o; o = o.parent) if (o.userData.steady) return true; return false; };
    now.forEach((o, i) => { const k = this.known[i], e = o.matrixWorld.elements; if (!k || k.o !== o || k.g !== o.geometry) { changed = true; return; } if (k.v !== o.instanceMatrix?.version || k.m.some((x, j) => Math.abs(x - e[j]) > 1e-7)) { if (steady(o)) return; moved = true; if (!this.free.has(o)) { this.free.add(o); changed = true; } } });
    const keep = () => { this.known = now.map(o => ({ o, g: o.geometry, m: Float64Array.from(o.matrixWorld.elements), v: o.instanceMatrix?.version })); }; keep(); if (!changed) return moved;
    this.merge(now.filter(casts)); const fresh = now.filter(o => takes(o) && this.seen.get(o) !== o.geometry); if (fresh.length) { this.cast(RAYS); this.ready = true; this.refine(fresh); keep(); } else this.ready = false;
    this.points(now.filter(takes)); return true;
  }
  merge(list) {
    this.scene.children.forEach(m => { if (m.userData.merged) m.geometry.dispose(); }); this.scene.clear(); const still = []; let verts = 0, count = 0;
    for (const o of list) { const copies = o.isInstancedMesh ? o.count : 1, p = o.geometry.attributes.position; if (this.free.has(o) || p.count * copies > 1.5e6) { const m = o.isInstancedMesh ? Object.assign(new THREE.InstancedMesh(o.geometry, this.plain, 0), { count: o.count, instanceMatrix: o.instanceMatrix }) : new THREE.Mesh(o.geometry, this.plain); m.matrixWorld = o.matrixWorld; this.scene.add(freeze(m)); } else { still.push([o, copies]); verts += p.count * copies; count += (o.geometry.index?.count ?? p.count) * copies; } }
    if (!still.length) return; const pos = new Float32Array(verts * 3), idx = new Uint32Array(count), M = new THREE.Matrix4(), I = new THREE.Matrix4(); let v = 0, t = 0;
    for (const [o, copies] of still) { const p = o.geometry.attributes.position, ix = o.geometry.index; for (let c = 0; c < copies; c++) { M.copy(o.matrixWorld); if (o.isInstancedMesh) { o.getMatrixAt(c, I); M.multiply(I); } const e = M.elements, v0 = v;
      for (let i = 0; i < p.count; i++, v++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i); pos[v * 3] = e[0] * x + e[4] * y + e[8] * z + e[12]; pos[v * 3 + 1] = e[1] * x + e[5] * y + e[9] * z + e[13]; pos[v * 3 + 2] = e[2] * x + e[6] * y + e[10] * z + e[14]; }
      if (ix) for (let i = 0; i < ix.count; i++) idx[t++] = v0 + ix.getX(i); else for (let i = 0; i < p.count; i++) idx[t++] = v0 + i; } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setIndex(new THREE.BufferAttribute(idx, 1)); const m = new THREE.Mesh(g, this.plain); m.userData.merged = true; this.scene.add(freeze(m));
  }
  points(list) { this.live = list.some(o => !this.asks.has(o.geometry)); this.dots.clear(); for (const o of list) { const g = this.asks.get(o.geometry); if (!g) continue; const m = new THREE.Points(g, g.isInstancedBufferGeometry ? this.askMany : this.ask); if (o.isInstancedMesh) g.instanceCount = o.count; m.matrixWorld = o.matrixWorld; this.dots.add(freeze(m)); } }

  // Draws k small shadow maps of each kind, starting with number `first`.
  cast(k, first = 0) {
    const r = this.r, q = this.reach, was = r.getRenderTarget(), auto = r.autoClear, info = this.cam; r.autoClear = true; for (const rt of [this.key, this.dome]) rt.setSize(rt.px * GRID, rt.px * GRID);
    Object.assign(info, { left: -q * EDGE, right: q * EDGE, top: q * EDGE, bottom: -q * EDGE, near: q * (2 - EDGE), far: q * (2 + EDGE) }); info.updateProjectionMatrix();
    for (const [rt, off] of [[this.key, 0], [this.dome, RAYS]]) for (let i = first; i < first + k; i++) {
      const l = this.dirs[i + off], x = V(-l.y, l.x, 0).normalize(), y = l.clone().cross(x); info.matrixWorld.makeBasis(x, y, l).setPosition(this.center.clone().addScaledVector(l, q * 2)); info.matrixWorldInverse.copy(info.matrixWorld).invert();
      U.studioRay.value.set(l.toArray(), (i + off) * 4); rt.viewport.set((i % GRID) * rt.px, Math.floor(i / GRID) * rt.px, rt.px, rt.px); rt.scissor.copy(rt.viewport); r.setRenderTarget(rt); r.render(this.scene, info);
    }
    if (U.studioHard.value[0]) { const rt = this.sharp, l = V(...U.studioSun.value), x = V(-l.y, l.x, 0).normalize(), y = l.clone().cross(x); rt.setSize(rt.px, rt.px); info.matrixWorld.makeBasis(x, y, l).setPosition(this.center.clone().addScaledVector(l, q * 2)); info.matrixWorldInverse.copy(info.matrixWorld).invert(); r.setRenderTarget(rt); r.render(this.scene, info); } else if (!this.sharp.made) { r.setRenderTarget(this.sharp); r.clear(); } this.sharp.made = true;
    U.studioRun.value.set([first, k, GRID, k < RAYS ? .012 / GRID : 0]); r.setRenderTarget(was); r.autoClear = auto;
  }
  // Draws a list of points onto a sheet, each into its own place.
  print(scene, rt, count) {
    const r = this.r, was = r.getRenderTarget(), auto = r.autoClear, rows = Math.ceil(count / WIDE) || 1; if (rt.height < rows) rt.setSize(WIDE, Math.min(rows + 16, r.capabilities.maxTextureSize)); this.page.value.set(WIDE, rt.height);
    r.autoClear = false; r.setRenderTarget(rt); r.render(scene, this.cam); r.setRenderTarget(was); r.autoClear = auto; return rows;
  }
  // What each point sees, then twice averaged with its neighbours.
  bake(to = baked) { this.print(this.dots, this.raw, this.ids); this.dots.overrideMaterial = this.blend; for (const [a, b] of [[this.raw, this.mid], [this.mid, to]]) { this.blend.uniforms.from.value = a.texture; this.print(this.dots, b, this.ids); } this.dots.overrideMaterial = null; }
  // Everything at once, with k small lights of each kind. All of them for a picture that stays.
  follow() { for (const d of this.dots.children) { const c = d.geometry.attributes.copy; if (c && c.was !== c.follow.version) { c.was = c.follow.version; c.needsUpdate = true; } } }
  update(k = RAYS, first = 0) { this.follow(); if (!this.ready || k < RAYS) this.cast(k, first); this.ready = false; this.bake(); this.few = 0; }
  // For movement: a few lights say what changed since the movement began, the full light says the rest. `swing`: the light itself
  // moves, so the old light is let go little by little.
  quick(k, swing = false) {
    this.follow(); this.cast(k); this.ready = false; this.bake(this.fast); this.fresh = this.few !== k; this.few = k; const h = this.fast.height;
    if (baked.height !== h) { this.bake(); this.few = 0; return; }   // new points: nothing to compare with yet
    if (this.shift.height !== h) this.shift.setSize(WIDE, h);
    this.hold = this.fresh ? 1 : this.hold * (swing ? .9 : 1); const run = (a, b, s, to) => { const r = this.r, was = r.getRenderTarget(), auto = r.autoClear, u = this.sum.u; u.a.value = a.texture; u.b.value = b.texture; u.s.value = s; r.autoClear = false; r.setRenderTarget(to); r.render(this.sum.s, this.cam); r.setRenderTarget(was); r.autoClear = auto; };
    if (this.fresh) run(baked, this.fast, -1, this.shift); run(this.fast, this.shift, this.hold, baked);
  }

  // The answers are on the sheet, so the shadow maps (over 100 MB) can go until something moves. Parts without a place on the
  // sheet still look at them in every picture.
  release() { if (this.live) return; const r = this.r, was = r.getRenderTarget(); for (const rt of [this.key, this.dome]) if (rt.width > GRID) { rt.setSize(GRID, GRID); rt.viewport.set(0, 0, GRID, GRID); rt.scissor.copy(rt.viewport); r.setRenderTarget(rt); r.clear(); } r.setRenderTarget(was); }

  // Which of these points are buried in another part? They see nothing in any direction, not even sideways or from below.
  buried(pos, nor) {
    const real = this.dirs; this.dirs = Array.from({ length: RAYS * 2 }, (_, i) => { const y = 1 - (i + .5) / RAYS, a = i * 2.39996, s = Math.sqrt(1 - y * y); return V(Math.cos(a) * s, y, Math.sin(a) * s); }); this.dirs = this.dirs.filter((_, i) => i % 2).concat(this.dirs.filter((_, i) => !(i % 2)));
    this.cast(RAYS); const out = this.probe(pos, nor); this.dirs = real; this.cast(RAYS); return i => out[i * 4] + out[i * 4 + 1] < 10;
  }

  // For checking: places where one point is much lighter or darker than all its neighbours. Each would show as a dot.
  odd(limit = 30) {
    const rows = Math.ceil(this.ids / WIDE), out = new Uint8Array(WIDE * rows * 4), found = [], at = V(); this.r.readRenderTargetPixels(baked, 0, 0, WIDE, rows, out);
    for (const d of this.dots.children) { const { position: P, normal: N, studioId, nearA, nearB, spread } = d.geometry.attributes; if (!nearA) continue; const turn = new THREE.Matrix3().getNormalMatrix(d.matrixWorld);
      for (let i = 0; i < P.count; i++) { if (!spread.getY(i)) continue; const near = [...nearA.array.subarray(i * 4, i * 4 + 4), ...nearB.array.subarray(i * 4, i * 4 + 4)].filter(x => x); if (near.length < 3) continue; at.fromBufferAttribute(N, i).applyMatrix3(turn); const [fk, fd] = this.full(at.x, at.y, at.z), see = id => fk * out[id * 4] + fd * out[id * 4 + 1], me = see(studioId.getX(i)), all = near.map(see), off = Math.max(me - Math.max(...all), Math.min(...all) - me); if (off > limit) found.push({ off: Math.round(off), at: at.fromBufferAttribute(P, i).applyMatrix4(d.matrixWorld).toArray().map(x => +x.toFixed(3)) }); } }
    return found.sort((a, b) => b.off - a.off);
  }

  // What would these places see? Used to decide where a large face needs more points.
  probe(pos, nor) {
    const n = pos.length / 3, g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(Float32Array.from(pos), 3)); g.setAttribute('normal', new THREE.BufferAttribute(Float32Array.from(nor), 3)); g.setAttribute('studioId', new THREE.BufferAttribute(Float32Array.from({ length: n }, (_, i) => i), 1));
    this.probes.clear(); this.probes.add(freeze(new THREE.Points(g, this.ask))); const rows = this.print(this.probes, this.test, n), out = new Uint8Array(WIDE * rows * 4); this.r.readRenderTargetPixels(this.test, 0, 0, WIDE, rows, out); g.dispose(); return out;
  }
  // The most light a surface facing this way could get from the softbox and the sky, as in the shader.
  full(x, y, z) { const l = Math.hypot(x, y, z) || 1, S = U.studioSun.value, w = U.studioFit.value[2], bend = (d, w) => Math.abs(d) < w ? (d + w) ** 2 / (4 * w) : Math.max(d, 0), d = (x * S[0] + y * S[1] + z * S[2]) / l; y /= l; return [bend(d / Math.sqrt(1 + .47 * w * w), w * .84 * Math.sqrt(Math.max(0, 1 - d * d)) + .001), bend(y * .789, .72 * Math.sqrt(Math.max(0, 1 - y * y)) + .001)]; }
  // Repeated parts keep their shape; every copy gets its own places on the sheet.
  number(o) {
    const old = o.geometry, n = old.attributes.position.count, copies = o.instanceMatrix.count; if (!old.attributes.normal || n * copies > 1e6) return;
    const g = new THREE.BufferGeometry(), id = new THREE.BufferAttribute(Float32Array.from({ length: n * 2 }, (_, i) => i % 2 ? n : this.ids + i / 2), 2); this.ids += n * copies; for (const k in old.attributes) if (k !== 'studioId') g.setAttribute(k, old.attributes[k]); g.setIndex(old.index); old.groups.forEach(r => g.addGroup(r.start, r.count, r.materialIndex)); g.setAttribute('studioId', id); g.userData = { ...old.userData }; o.geometry = g; this.seen.set(o, g);
    const dots = new THREE.InstancedBufferGeometry(); dots.setAttribute('position', g.attributes.position); dots.setAttribute('normal', g.attributes.normal); dots.setAttribute('studioId', id); dots.setAttribute('copy', new THREE.InstancedBufferAttribute(o.instanceMatrix.array, 16)); dots.attributes.copy.follow = o.instanceMatrix; this.asks.set(g, dots);
  }
  // Gives large faces more points: splits long edges, and every edge along which the light doesn't change evenly, until
  // shadows sit where they belong. Faces that meet at an edge are always split at the same places, so no gaps open up.
  refine(list) {
    const q = this.reach, long = q * (coarse ? .06 : .036), short = q * (coarse ? .009 : .0045), limit = coarse ? 10 : 7;
    list.filter(o => o.isInstancedMesh).forEach(o => this.number(o)); const jobs = list.filter(o => !o.isInstancedMesh && o.geometry.attributes.normal && !o.isSkinnedMesh && !o.geometry.morphAttributes.position).map(o => weld(o, q * 2e-5)); let room = coarse ? 6e4 : 1.4e5;
    const size = (j, a, b) => { const w = j.w; a *= 3; b *= 3; return Math.hypot(w[a] - w[b], w[a + 1] - w[b + 1], w[a + 2] - w[b + 2]); }, pair = (a, b) => a < b ? a * 67108864 + b : b * 67108864 + a, edge = (j, a, b) => pair(j.place[a], j.place[b]);
    const between = (j, a, b, t, place) => {
      const { w, m, at } = j, id = w.length / 3, u = 1 - t; room--; j.place.push(place); for (let x = 0; x < 3; x++) w.push(w[a * 3 + x] * u + w[b * 3 + x] * t);
      const l = [0, 1, 2].map(x => m[a * 3 + x] * u + m[b * 3 + x] * t), s = Math.hypot(...l) || 1; m.push(l[0] / s, l[1] / s, l[2] / s); for (const { d, s: z } of at) for (let x = 0; x < z; x++) d.push(d[a * z + x] * u + d[b * z + x] * t); return id;
    };

    // First every edge that is too long is cut into equal pieces, by its length alone, so neighbours always agree. A narrow face
    // (the side of a cup, a rounded edge) is then filled like a ladder. A wide one becomes narrow ones first: hence two rounds.
    for (const j of jobs) {
      const places = new Map(), rows = new Map();
      const row = (from, to) => {
        const key = pair(from, to), flip = j.place[from] > j.place[to], [a, b] = flip ? [to, from] : [from, to]; let ids = rows.get(key);
        if (!ids) { const e = edge(j, a, b); let p = places.get(e); if (!p) { const d = size(j, a, b), n = d <= long ? 1 : 2 ** Math.ceil(Math.log2(d / long)); places.set(e, p = Array.from({ length: n - 1 }, () => j.spots++)); } ids = [a, ...p.map((s, i) => between(j, a, b, (i + 1) / (p.length + 1), s)), b]; rows.set(key, ids); }
        return flip ? ids.slice().reverse() : ids;
      };
      for (const wide of [true, false]) {
        const { ix } = j, next = [], groups = j.group && [];
        for (let t = 0; t < ix.length; t += 3) {
          const had = next.length; let [a, b, c] = [ix[t], ix[t + 1], ix[t + 2]], x = size(j, a, b), y = size(j, b, c), z = size(j, c, a); const many = (x > long) + (y > long) + (z > long);
          if (wide ? many < 3 : !many) next.push(a, b, c); else {
            while (many === 1 ? x <= long : x > Math.min(y, z)) { [a, b, c] = [b, c, a]; [x, y, z] = [y, z, x]; }
            if (many === 1) { const e = row(a, b); for (let i = 1; i < e.length; i++) next.push(e[i - 1], e[i], c); } else {
              const A = row(a, c), B = row(b, c), n = A.length - 1, m = B.length - 1; let i = 0, k = 0;
              while (i < n || k < m) if (i < n && (k === m || (i + 1) * m <= (k + 1) * n)) { if (A[i + 1] !== B[k]) next.push(A[i], B[k], A[i + 1]); i++; } else { if (B[k + 1] !== A[i]) next.push(A[i], B[k], B[k + 1]); k++; }
            }
          }
          if (groups) for (let k = (next.length - had) / 3; k--;) groups.push(j.group[t / 3]);
        }
        j.ix = next; if (groups) j.group = groups;
      }
    }

    // Then always the longest edge of a face, so faces stay well shaped. Short edges need a strong change of light to be split
    // again: a contact shadow has it, the faint steps between the small lights don't.
    const see = js => { const p = [], n = []; for (const j of js) { j.from = p.length / 3; for (let i = j.e.length / 2 * 3; i < j.w.length; i++) { p.push(j.w[i]); n.push(j.m[i]); } } if (!p.length) return; const out = this.probe(p, n); for (const j of js) for (let i = j.from, k = j.w.length / 3 - j.e.length / 2; k--; i++) j.e.push(out[i * 4], out[i * 4 + 1]); };
    see(jobs);
    for (let round = 0, active = jobs; round < 16 && room > 0 && active.length; round++) {
      const tests = [], p = [], n = [];
      for (const j of active) {
        const { ix } = j, L = j.longest = new Float64Array(ix.length / 3); j.cut = new Map();
        for (let t = 0; t < ix.length; t += 3) { const [a, b, c] = [ix[t], ix[t + 1], ix[t + 2]], x = size(j, a, b), y = size(j, b, c), z = size(j, c, a), d = Math.max(x, y, z); if (d <= short) continue; const key = L[t / 3] = d === x ? edge(j, a, b) : d === y ? edge(j, b, c) : edge(j, c, a); if (d > long) j.cut.set(key, -1); }
        if (j.cut.size) continue;
        const test = (a, b) => { const key = pair(a, b); if (j.tried.has(key) || size(j, a, b) <= short) return; j.tried.add(key); tests.push(j, 0, a, b); for (let x = 0; x < 3; x++) { p.push((j.w[a * 3 + x] + j.w[b * 3 + x]) / 2); n.push(j.m[a * 3 + x] + j.m[b * 3 + x]); } };
        for (let t = 0; t < ix.length; t += 3) if (L[t / 3]) { test(ix[t], ix[t + 1]); test(ix[t + 1], ix[t + 2]); test(ix[t + 2], ix[t]); }
      }
      if (p.length) { const out = this.probe(p, n); for (let i = 0; i < tests.length / 4; i++) { const j = tests[i * 4], a = tests[i * 4 + 2], b = tests[i * 4 + 3], [fk, fd] = this.full(n[i * 3], n[i * 3 + 1], n[i * 3 + 2]); if (Math.max((U.studioHard.value[0] ? 0 : fk) * Math.abs(out[i * 4] - (j.e[a * 2] + j.e[b * 2]) / 2), fd * Math.abs(out[i * 4 + 1] - (j.e[a * 2 + 1] + j.e[b * 2 + 1]) / 2)) > limit * (long / size(j, a, b)) ** .75) j.bad.add(edge(j, a, b)); } }
      for (const j of active) if (!j.cut.size && j.bad.size) { const { ix, longest: L } = j; for (let t = 0; t < ix.length; t += 3) if (L[t / 3] && (j.bad.has(edge(j, ix[t], ix[t + 1])) || j.bad.has(edge(j, ix[t + 1], ix[t + 2])) || j.bad.has(edge(j, ix[t + 2], ix[t])))) j.cut.set(L[t / 3], -1); }
      active = active.filter(j => j.cut.size);
      for (const j of active) {
        const { ix } = j, next = [], groups = j.group && [], made = new Map(), mid = (a, b) => { const e = edge(j, a, b); let spot = j.cut.get(e); if (spot === undefined) return -1; const key = pair(a, b); let id = made.get(key); if (id === undefined) { if (spot < 0) j.cut.set(e, spot = j.spots++); made.set(key, id = between(j, a, b, .5, spot)); } return id; };
        for (let t = 0; t < ix.length; t += 3) {
          let T = [ix[t], ix[t + 1], ix[t + 2]], H = [mid(T[0], T[1]), mid(T[1], T[2]), mid(T[2], T[0])]; const had = next.length, many = H.filter(x => x >= 0).length, turn = () => { T = [T[1], T[2], T[0]]; H = [H[1], H[2], H[0]]; };
          if (many === 1) while (H[0] < 0) turn(); if (many === 2) while (H[2] >= 0) turn(); const [a, b, c] = T, [x, y, z] = H;
          if (!many) next.push(a, b, c); else if (many === 1) next.push(a, x, c, x, b, c); else if (many === 2) next.push(x, b, y, a, x, y, a, y, c); else next.push(a, x, z, x, b, y, z, y, c, x, y, z);
          if (groups) for (let k = (next.length - had) / 3; k--;) groups.push(j.group[t / 3]);
        }
        j.ix = next; if (groups) j.group = groups;
      }
      see(active);
    }

    // Every point gets up to eight neighbours to be averaged with, never one that is buried in another part: those see nothing,
    // and would smear black over the edge. It also gets the size of the patch it speaks for.
    const all = [], nor = []; for (const j of jobs) { j.from = all.length / 3; for (let i = 0; i < j.w.length; i++) { all.push(j.w[i]); nor.push(j.m[i]); } } const under = this.buried(all, nor);
    for (const j of jobs) {
      const { ix } = j, count = j.w.length / 3, first = this.ids, id = Float32Array.from({ length: count }, (_, i) => first + i), near = [new Float32Array(count * 4), new Float32Array(count * 4)], spread = new Float32Array(count * 2), who = new Int32Array(count * 8).fill(-1), far = new Float32Array(count * 8).fill(1e9); this.ids += count;
      const meet = (a, b) => { const d = size(j, a, b); let worst = a * 8; for (let k = a * 8; k < a * 8 + 8; k++) { if (who[k] === b) return; if (far[k] > far[worst]) worst = k; } if (d < far[worst]) { who[worst] = b; far[worst] = d; } };
      for (let t = 0; t < ix.length; t += 3) for (let c = 0; c < 3; c++) { const a = ix[t + c], b = ix[t + (c + 1) % 3]; meet(a, b); meet(b, a); }
      for (let i = 0; i < count; i++) {
        let least = 1e9, sum = 0, n = 0; for (let k = i * 8; k < i * 8 + 8; k++) if (who[k] >= 0 && far[k] > 0) least = Math.min(least, far[k]); let slot = 0;
        for (let k = i * 8; k < i * 8 + 8; k++) if (who[k] >= 0 && far[k] < Math.max(least * 3, short * 1.6)) { sum += far[k]; n++; if (!under(j.from + who[k])) { near[slot >> 2][i * 4 + (slot & 3)] = first + who[k]; slot++; } }
        spread[i * 2] = Math.min(Math.max(n ? sum / n * .7 : 0, short * .8), q * .02) / q; spread[i * 2 + 1] = under(j.from + i) ? 0 : 1.5;
      }
      const g = new THREE.BufferGeometry(), old = j.o.geometry; for (const { k, d, s } of j.at) g.setAttribute(k, new THREE.BufferAttribute(Float32Array.from(d), s)); g.setIndex(count > 65535 ? new THREE.BufferAttribute(Uint32Array.from(ix), 1) : new THREE.BufferAttribute(Uint16Array.from(ix), 1));
      if (j.group) for (let t = 1, from = 0; t <= j.group.length; t++) if (t === j.group.length || j.group[t] !== j.group[from]) { g.addGroup(from * 3, (t - from) * 3, j.group[from]); from = t; }
      g.setAttribute('studioId', new THREE.BufferAttribute(id, 1)); g.userData = { ...old.userData }; g.boundingBox = old.boundingBox; g.boundingSphere = old.boundingSphere; j.o.geometry = g; this.seen.set(j.o, g);
      const dots = new THREE.BufferGeometry(); dots.setAttribute('position', g.attributes.position); dots.setAttribute('normal', g.attributes.normal); dots.setAttribute('studioId', new THREE.BufferAttribute(id, 1)); dots.setAttribute('spread', new THREE.BufferAttribute(spread, 2)); dots.setAttribute('nearA', new THREE.BufferAttribute(near[0], 4)); dots.setAttribute('nearB', new THREE.BufferAttribute(near[1], 4)); this.asks.set(g, dots);
    }
  }
}

// Reads a mesh into plain lists, and joins points that are the same: models cut and merged from other shapes carry every
// corner several times. `place` numbers the positions, so both sides of a sharp edge know they share it.
function weld(o, near) {
  const g = o.geometry, P = g.attributes.position, names = Object.keys(g.attributes).filter(k => k !== 'studioId'), src = names.map(k => { const a = g.attributes[k], s = a.itemSize; if (a.isBufferAttribute && !a.normalized) return { k, s, v: a.array }; const v = new Float32Array(a.count * s); for (let i = 0; i < a.count; i++) for (let x = 0; x < s; x++) v[i * s + x] = a.getComponent(i, x); return { k, s, v }; });
  const M = o.matrixWorld, R = new THREE.Matrix3().getNormalMatrix(M), scale = M.getMaxScaleOnAxis(), all = g.index ? g.index.array : null, count = all ? all.length : P.count, n = count - count % 3, stride = src.reduce((t, a) => t + a.s, 0), step = src.map(a => a.k === 'position' ? scale / near : a.k === 'normal' ? 500 : 5000);
  const finder = (width, cap) => { let bits = 10; while (1 << bits < cap * 2) bits++; const slots = new Int32Array(1 << bits).fill(-1), keys = new Int32Array(cap * width), mask = (1 << bits) - 1; let used = 0; return (row, off) => { let h = 17; for (let i = 0; i < width; i++) h = Math.imul(h ^ row[off + i], 16777619) ^ h >>> 15; for (h &= mask; ; h = h + 1 & mask) { const s = slots[h]; if (s < 0) { for (let i = 0; i < width; i++) keys[used * width + i] = row[off + i]; return slots[h] = used++; } let i = 0; while (i < width && keys[s * width + i] === row[off + i]) i++; if (i === width) return s; } }; };
  const cap = Math.min(n, P.count), same = finder(stride, cap), spot = finder(3, cap), row = new Int32Array(stride), known = new Int32Array(P.count).fill(-1), at = src.map(a => ({ k: a.k, s: a.s, d: [] })), w = [], m = [], place = [], ix = new Array(n), p = src.findIndex(a => a.k === 'position'), from = src.slice(0, p).reduce((t, a) => t + a.s, 0), v = new THREE.Vector3(); let next = 0, spots = 0;
  for (let t = 0; t < n; t++) {
    const i = all ? all[t] : t; if (known[i] >= 0) { ix[t] = known[i]; continue; } let c = 0; src.forEach((a, x) => { for (let y = 0; y < a.s; y++) row[c++] = Math.round(a.v[i * a.s + y] * step[x]); });
    const id = same(row, 0); known[i] = ix[t] = id; if (id < next) continue; next++; src.forEach((a, x) => { for (let y = 0; y < a.s; y++) at[x].d.push(a.v[i * a.s + y]); });
    v.fromBufferAttribute(P, i).applyMatrix4(M); w.push(v.x, v.y, v.z); v.fromBufferAttribute(g.attributes.normal, i).applyMatrix3(R).normalize(); m.push(v.x, v.y, v.z); const s = spot(row, from); place.push(s); spots = Math.max(spots, s + 1);
  }
  const group = g.groups.length ? new Array(n / 3).fill(0) : null; if (group) for (const r of g.groups) for (let t = r.start / 3 | 0; t < Math.min((r.start + r.count) / 3, n / 3); t++) group[t] = r.materialIndex;
  return { o, at, w, m, ix, place, spots, group, e: [], tried: new Set(), bad: new Set() };
}

// One full-page pass. SUM adds two pictures of the same size, or a small one stretched over a large one.
const flat = (fs, u) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ uniforms: u, depthTest: false, depthWrite: false, blending: THREE.NoBlending, vertexShader: 'varying vec2 u; void main(){ u = uv; gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: fs })), s = new THREE.Scene(); m.frustumCulled = false; s.add(m); return { s, u: m.material.uniforms }; };
const SUM = 'uniform highp sampler2D a, b; uniform float s; varying vec2 u; void main(){ gl_FragColor = textureLod(a, u, 0.) + textureLod(b, u, 0.) * s; }';

// The soft shadow on the ground, painted into a picture from the same small lights and smoothed a little.
export class GroundShadow {
  constructor(renderer, { size = 1024 } = {}) {
    this.r = renderer; const rt = (size, o) => new THREE.WebGLRenderTarget(size, size, { type: THREE.HalfFloatType, depthBuffer: false, ...o });
    this.sets = [size, size * .375].map(z => ({ a: rt(z), b: rt(z), c: rt(z), d: rt(z), out: rt(z, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, anisotropy: 8 }) })); this.cam = new THREE.Camera(); this.shift = rt(size); this.shown = rt(size, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, anisotropy: 8 }); this.sum = flat(SUM, { a: { value: null }, b: { value: null }, s: { value: 1 } }); this.at = { value: new THREE.Vector4() }; this.wide = [{ value: new THREE.Vector2() }, { value: new THREE.Vector2() }];
    const blur = 'uniform sampler2D t; uniform vec2 d; varying vec2 u; void main(){ float s = 0., w = 0.; for (int i = -16; i <= 16; i++) { float x = float(i) / 16., k = exp(-x * x * 4.); s += texture2D(t, u + d * x).r * k; w += k; } gl_FragColor = vec4(vec3(s / w), 1.); }';
    this.paintIt = flat('varying vec2 u; uniform vec4 at;' + LOOK + `void main(){ vec3 p = vec3((u.x * 2. - 1.) * at.x, at.y, (u.y * 2. - 1.) * at.x); float s = 0.; int k = int(studioRun.y);
        for (int j = 0; j < k; j++) { int i = int(studioRun.x) + j; s += studioSee(studioKeyMap, p, studioRay[i].xyz, i) * studioSee(studioDomeMap, p, studioRay[i + RAYS].xyz, i); }
        gl_FragColor = vec4(vec3(1. - s / float(k)), 1.); }`, { ...U, at: this.at });
    this.across = flat(blur, { t: { value: null }, d: this.wide[0] }); this.down = flat(blur, { t: { value: null }, d: this.wide[1] });
    // Very smooth where the shadow is faint and far, a little smooth closer in, untouched only right where things stand.
    this.join = flat('uniform sampler2D t, b, c; varying vec2 u; void main(){ float far = texture2D(b, u).r, close = texture2D(c, u).r, raw = texture2D(t, u).r, s = mix(far, max(close, far), smoothstep(.4, .85, close)); gl_FragColor = vec4(vec3(mix(s, max(raw, s), smoothstep(.86, .98, close))), 1.); }', { t: { value: null }, b: { value: null }, c: { value: null } });
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({ uniforms: { t: { value: null }, opacity: { value: .45 }, color: { value: new THREE.Color('#000') } }, transparent: true, depthWrite: false, side: THREE.DoubleSide, vertexShader: 'varying vec2 u; void main(){ u = vec2(uv.x, 1. - uv.y) * 2. - 1.; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: 'uniform sampler2D t; uniform float opacity; uniform vec3 color; varying vec2 u; void main(){ float e = smoothstep(1., .85, max(abs(u.x), abs(u.y))); float n = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - .5; gl_FragColor = vec4(color, max(0., texture2D(t, u * .5 + .5).r * e * opacity + n / 200.)); }' }));
    this.mesh.rotation.x = -Math.PI / 2; const m = this.mesh.material; Object.defineProperty(m, 'opacity', { get: () => m.uniforms.opacity.value, set: x => { m.uniforms.opacity.value = x; } });
  }
  // low: height of the main light, 0 to 1. A low light throws a long shadow, so the picture covers more ground.
  // quick: { fresh, hold } while things move: a smaller picture, of which only the changes are added, as in SoftLight.quick.
  paint(center, reach, y, low = .7, quick = false) {
    const { a, b, c, d, out } = this.sets[quick ? 1 : 0], old = this.mesh.material.uniforms.t.value; this.join.u.t.value = a.texture; this.join.u.b.value = c.texture; this.join.u.c.value = d.texture; this.mesh.material.uniforms.t.value = out.texture; const r = this.r, was = r.getRenderTarget(), auto = r.autoClear, el = Math.max(.12, Math.min(low - U.studioFit.value[2] * .6, .55)), R = Math.min(9, 1.5 + 1.4 * Math.sqrt(1 - el * el) / el); this.at.value.set(R, (y - center.y) / reach, 0, 0); const soft = Math.min(1, .3 + U.studioFit.value[2] * 1.6), far = .1 * (quick ? 2.4 : soft), close = .03 * soft * (quick ? 1.8 : 1); this.mesh.position.set(center.x, y, center.z); this.mesh.scale.setScalar(R * 2 * reach); r.autoClear = false;
    const run = (p, from, to, w) => { if (from) p.u.t.value = from.texture; if (w) this.wide.forEach((v, i) => v.value.set(i ? 0 : w / R, i ? w / R : 0)); r.setRenderTarget(to); r.render(p.s, this.cam); };
    run(this.paintIt, null, a); run(this.across, a, b, far); run(this.down, b, c, far); run(this.across, a, b, close); run(this.down, b, d, close); run(this.join, null, out);
    if (quick && old) { const add = (x, y, s, to) => { const u = this.sum.u; u.a.value = x; u.b.value = y; u.s.value = s; r.setRenderTarget(to); r.render(this.sum.s, this.cam); }; if (quick.fresh) add(old, out.texture, -1, this.shift); add(out.texture, this.shift.texture, quick.hold, this.shown); this.mesh.material.uniforms.t.value = this.shown.texture; }
    r.setRenderTarget(was); r.autoClear = auto;
  }
}
