// Studio: light, backdrop, camera, and one way of drawing for everything. The soft light is worked out once (light.js) and
// belongs to the model, and the picture that rests is simply the last picture that moved: nothing to fade, nothing to jump.
// Before it shows anything it times itself and picks a quality this device can keep up.
import * as THREE from 'three';
import { setWearSize } from './materials.js';
import { SoftLight, GroundShadow, RAYS } from './light.js';

// AgX protects highlights but looks pale on its own; this puts contrast and colour back.
THREE.ShaderChunk.tonemapping_pars_fragment = THREE.ShaderChunk.tonemapping_pars_fragment.replace('color = agxDefaultContrastApprox( color );', 'color = agxDefaultContrastApprox( color );\n\tcolor = pow( max( color, 0. ), vec3( 1.2 ) ); { float g = dot( color, vec3( .2126, .7152, .0722 ) ); color = g + ( color - g ) * 1.28; }');
// Environment light ignores what blocks it. Keep only a little of it for flat fill; the dome light below,
// which does cast shadows, supplies the rest. Reflections stay at full strength.
THREE.ShaderChunk.lights_fragment_maps = THREE.ShaderChunk.lights_fragment_maps.replace('iblIrradiance += getIBLIrradiance( geometryNormal );', 'iblIrradiance += getIBLIrradiance( geometryNormal ) * .35;');

// Softboxes stand a few steps away, not at the horizon: where a surface is changes what it mirrors. Without this a flat
// panel mirrors one spot of the room, and turns to a pale veil when that spot is a light. `studioNear` holds the
// subject's centre and radius.
const BOX = 'reflectVec = inverseTransformDirection( reflectVec, viewMatrix );';
{ const c = THREE.ShaderChunk.envmap_physical_pars_fragment, i = c.indexOf(BOX);
  if (i < 0) console.warn('studio: this three.js version changed its reflections; flat gloss may look veiled');
  else THREE.ShaderChunk.envmap_physical_pars_fragment = '#define STUDIO_NEAR\nuniform vec4 studioNear;\n' + c.slice(0, i + BOX.length) + ' { vec3 q = ( cameraPosition + ( vec4( - vViewPosition, 0. ) * viewMatrix ).xyz - studioNear.xyz ) / studioNear.w; reflectVec = normalize( reflectVec * 2.4 + q / max( 1., length( q ) ) ); }' + c.slice(i + BOX.length); }

const { degToRad: rad, lerp } = THREE.MathUtils;
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const from = (az, el, d) => V(Math.sin(rad(az)) * Math.cos(rad(el)), Math.sin(rad(el)), Math.cos(rad(az)) * Math.cos(rad(el))).multiplyScalar(d);

// Rigs. az: degrees around the subject from the front, + is right. el: degrees up.
// cards are the softboxes you see reflected: [az, el, width, height, power, colour]. Side cards reach below the horizon:
// seen from above, upright walls mirror what is lower than the camera, so high cards would leave them dead.
export const RIGS = {
  // All-rounder: large overhead box, tall key on the left, thin rim strips behind.
  studio: { room: '#2b2d30', key: { az: -42, el: 48, size: 5, power: 2.6, color: '#fff3e6' }, dome: { power: 1.15, color: '#eef3fb' },
    cards: [[0, 88, 9, 7, 5, '#ffffff'], [-62, 6, 5, 17, 8, '#fff1e2'], [74, 6, 2, 17, 7, '#dfeaff'], [160, 14, 3, 14, 7, '#ffffff'], [-150, 14, 1.6, 14, 6, '#ffffff']] },
  // Chrome, glass, car paint: dark room, few long gradients that trace the form.
  glossy: { room: '#08090a', floor: .5, key: { az: -50, el: 52, size: 6, power: 1.7, color: '#ffffff' }, dome: { power: .55, color: '#e6eefc' },
    cards: [[0, 80, 12, 5, 7, '#ffffff'], [-80, 5, 3, 17, 10, '#ffffff'], [84, 5, 2, 17, 8, '#ffffff'], [180, 14, 9, 2, 5, '#cfdcff']] },
  // Cloth, wood, food, ceramics: big warm window on one side, soft and directional.
  window: { room: '#6d655c', key: { az: -66, el: 34, size: 6, power: 3.2, color: '#ffe9cf' }, dome: { power: .95, color: '#dfe8f6' },
    cards: [[-68, 14, 9, 14, 8, '#fff2df'], [60, 40, 6, 6, 1.4, '#e9eef8'], [0, 88, 8, 8, 1.6, '#ffffff']] },
  // Outdoors, midday to afternoon.
  sun: { room: '#9fc3e8', key: { az: -38, el: 46, size: 1.1, power: 4.2, color: '#fff0d6' }, dome: { power: 1.5, color: '#cfe3ff' },
    cards: [[-38, 46, 1.6, 1.6, 40, '#fff0d6'], [0, 88, 16, 16, 1.8, '#dcebff'], [180, -30, 20, 10, .6, '#c9b79a']] },
  // Cartoons (toon.js): one clear sun so the steps of light read, and just enough sky for soft corners.
  toon: { room: '#8fa6c8', key: { az: -40, el: 44, size: .5, power: 3.3, color: '#fff6e0' }, dome: { power: .5, color: '#cfe0ff' }, cards: [[0, 88, 12, 12, 1.5, '#ffffff']] },
  // Moody: one hard-ish key, strong cool rim, deep shade.
  night: { room: '#05070c', floor: .4, key: { az: -35, el: 40, size: 3, power: 1.5, color: '#ffd9ac' }, dome: { power: .42, color: '#a4b8dc' },
    cards: [[-46, 12, 2.4, 14, 5, '#ffd9ac'], [150, 14, 2.5, 13, 9, '#8fb8ff'], [-150, 14, 1.4, 13, 6, '#8fb8ff'], [0, 88, 8, 5, .7, '#ffffff']] },
};

// Finishes for settled pictures, stills and films. Each is small on purpose: if you can name the effect, it's too strong.
// contrast and colour around 1; warm: light tones warmer and shade cooler; bloom, vignette and grain 0 to about .3.
export const FINISH = {
  none: {}, product: { contrast: 1.04, bloom: .05 }, film: { contrast: 1.06, colour: .96, warm: .35, bloom: .12, vignette: .16, grain: .22 },
  room: { contrast: 1.03, warm: .15, bloom: .1, vignette: .08 }, moody: { contrast: 1.05, colour: .94, warm: .3, bloom: .18, vignette: .2, grain: .22 },
};

const coarse = matchMedia('(pointer: coarse)').matches, halton = (i, b) => { let f = 1, v = 0; for (; i; i = Math.floor(i / b)) { f /= b; v += f * (i % b); } return v; };
// From best to cheapest. shots: shifted pictures per frame. pixels: at most this many per CSS pixel. ms: good enough if a
// picture takes no longer than this. 16 is 60 pictures a second; only the last steps may go down to 40.
const PLANS = [{ shots: 4, pixels: 9, ms: 13 }, { shots: 2, pixels: 9, ms: 13 }, { shots: 1, pixels: 9, ms: 15 }, { shots: 1, pixels: 1.5, ms: 17 }, { shots: 1, pixels: 1.25, ms: 24 }, { shots: 1, pixels: 1, ms: 99 }];
const SHIFTS = { 4: [[-.125, -.375], [.375, -.125], [.125, .375], [-.375, .125]], 2: [[-.25, -.25], [.25, .25]], 1: [[0, 0]] };

export class Studio {
  constructor(canvas, { rig = 'studio', background = ['#efece6', '#c9c3b9'], fov = 24, exposure = 1.25, shadow, samples = 64, ground = true, unit = 1, finish = 'none' } = {}) {
    const r = this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
    r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap; r.toneMapping = THREE.AgXToneMapping; r.toneMappingExposure = exposure;
    this.unit = unit; this.look = FINISH[finish] || finish;   // unit: how many metres one of your units is (.01 for centimetres)
    this.fov = fov; this.canvas = canvas; this.scene = new THREE.Scene(); this.camera = new THREE.PerspectiveCamera(fov, 1, .1, 500);
    this.target = V(0, 0, 0); this.max = samples; this.n = 0; this.turn = 0; this.aperture = 0; this.reach = 5; this.hooks = []; this.stage = 'first'; this.plan = coarse ? 1 : 0; this.few = RAYS / 4;
    // The two lights only hold colour and power; light.js does the lighting, so three.js never sees them.
    this.key = new THREE.DirectionalLight('#fff', 1); this.dome = new THREE.DirectionalLight('#fff', 1); this.key.visible = this.dome.visible = false; this.scene.add(this.key, this.dome); this.soft = new SoftLight(r, shadow ? { tile: Math.round(shadow / 5.33) } : {});
    const u = { a: { value: new THREE.Color() }, b: { value: new THREE.Color() }, aspect: { value: 1 } };
    this.back = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ uniforms: u, depthTest: false, depthWrite: false,
      vertexShader: 'varying vec2 p; void main(){ p = position.xy; gl_Position = vec4(position.xy, 1., 1.); }',
      fragmentShader: `uniform vec3 a, b; uniform float aspect; varying vec2 p; float n(vec2 s){ return fract(sin(dot(s, vec2(12.9898, 78.233))) * 43758.5453); }
        void main(){ float d = smoothstep(0., 1.5, length((p - vec2(0., .1)) * vec2(max(aspect, .8), 1.))); gl_FragColor = vec4(mix(a, b, d) * (1. + (n(gl_FragCoord.xy) - .5) * .03), 1.);
        #include <colorspace_fragment>
      }` }));
    this.back.frustumCulled = false; this.back.renderOrder = -10; this.scene.add(this.back); this.setBackground(...background);
    if (ground) { this.paper = new GroundShadow(r); this.ground = this.paper.mesh; this.scene.add(this.ground); }
    this.setRig(rig); this.resize(canvas.clientWidth || 900, canvas.clientHeight || 600, Math.min(Math.max(devicePixelRatio || 1, 1.5), 2.5));
  }
  setBackground(inner, outer) { const u = this.back.material.uniforms; u.a.value.set(inner); u.b.value.set(outer); if (this.rig) this.setRig(this.rig); this.wake(false); }

  // Builds the reflection environment: floor and horizon take the backdrop's colour (`floor` sets how much), then
  //  glowing cards with a hot centre and a soft falloff.
  setRig(rig) {
    const R = this.rig = typeof rig === 'string' ? RIGS[rig] : rig, s = new THREE.Scene();
    const card = new THREE.ShaderMaterial({ uniforms: {}, side: THREE.DoubleSide, transparent: true, vertexShader: 'varying vec2 p; void main(){ p = uv * 2. - 1.; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: 'uniform vec3 c; varying vec2 p; void main(){ float e = smoothstep(1., .82, abs(p.x)) * smoothstep(1., .82, abs(p.y)); float hot = .48 + .82 * exp(-dot(p, p) * 1.6); gl_FragColor = vec4(c * hot, e); }' });
    s.add(new THREE.Mesh(new THREE.SphereGeometry(40, 24, 16), new THREE.ShaderMaterial({ side: THREE.BackSide, uniforms: { c: { value: new THREE.Color(R.room) }, g: { value: this.back.material.uniforms.a.value.clone().lerp(this.back.material.uniforms.b.value, .5).multiplyScalar(R.floor ?? .55) } }, vertexShader: 'varying float h; void main(){ h = normalize(position).y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: 'uniform vec3 c, g; varying float h; void main(){ vec3 up = mix(g * .75, c * (.8 + .5 * h), smoothstep(-.02, .5, h)); vec3 down = mix(g * .75, g, smoothstep(0., -.35, h)) * mix(1., .35, smoothstep(-.55, -1., h)); gl_FragColor = vec4(h > 0. ? up : down, 1.); }' })));
    for (const [az, el, w, h, p, col] of R.cards) { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), card.clone()); m.material.uniforms = { c: { value: new THREE.Color(col).multiplyScalar(p) } }; m.position.copy(from(az, el, 10)); m.lookAt(0, 0, 0); s.add(m); }
    this.env?.dispose(); const pm = new THREE.PMREMGenerator(this.renderer); this.env = pm.fromScene(s, 0, .1, 100, { size: 512 }); pm.dispose(); this.scene.environment = this.env.texture;
    this.key.color.set(R.key.color); this.key.intensity = R.key.power; this.dome.color.set(R.dome.color); this.dome.intensity = R.dome.power * 1.6; this.aim();
  }
  // Swing the whole rig around the subject, degrees; lift raises (+) or lowers (-) the main light. Light follows the hero angle: about half of the camera's az.
  light(turn, lift = this.lift || 0) { this.turn = turn; this.lift = lift; this.scene.environmentRotation.y = rad(turn); this.aim(); return this; }
  high() { return Math.min(86, Math.max(6, this.rig.key.el + (this.lift || 0))); }
  // Fit lights to the subject. Call after building or moving it. The ground goes under the lowest point; give floor: 0 when
  // roots, rocks or posts go into the ground.
  fit(object, { floor } = {}) {
    const b = new THREE.Box3().setFromObject(object); this.box = b; this.center = b.getCenter(V()); this.reach = b.getSize(V()).length() / 2; setWearSize(this.reach);
    // Real surface points, so view() can frame the subject itself and not the empty corners of its box.
    this.points = []; const v = V(), im = new THREE.Matrix4(); object.updateWorldMatrix(true, true);
    object.traverse(o => { if (!o.isMesh || !o.visible) return; const p = o.geometry.attributes.position, k = Math.max(1, Math.ceil(p.count / 160)), copies = o.isInstancedMesh ? o.count : 1, skip = Math.max(1, Math.ceil(copies / 40)); for (let c = 0; c < copies; c += skip) { if (o.isInstancedMesh) o.getMatrixAt(c, im); for (let i = 0; i < p.count; i += k) { v.fromBufferAttribute(p, i); if (o.isInstancedMesh) v.applyMatrix4(im); this.points.push(v.clone().applyMatrix4(o.matrixWorld)); } } });
    if (this.ground) this.ground.position.y = (floor ?? b.min.y) - .001 * this.reach; this.camera.near = this.reach * .05; this.camera.far = this.reach * 200;
    this.soft.around(this.center, this.reach); this.aim(); this.wake(); return this;
  }
  colours() { this.soft.colour(this.key.color.clone().multiplyScalar(this.key.intensity).toArray(), this.dome.color.clone().multiplyScalar(this.dome.intensity).toArray()); }
  aim() { const K = this.rig.key; this.soft.aim(from(K.az + this.turn, this.high(), 1), K.size); this.colours(); this.relight = true; this.wake(false); }
  finish(look) { this.look = FINISH[look] || look; this.wake(false); return this; }
  // Real aperture for the current lens and `unit`: 1.8 melts the background, 8 keeps a product sharp. 0 turns blur off.
  // `on` is the point in focus. Small things have shallow focus in real life too, so use f/8 to f/16 on them.
  fstop(f = 0, on) { this.aperture = f ? 12 / Math.tan(rad(this.camera.fov / 2)) / 1000 / this.unit / (2 * f) / this.reach : 0; if (on) this.focus = V(...on); this.wake(false); return this; }
  // Camera by angle instead of coordinates. fill: how much of the frame the subject takes, 0..1. With no target the
  // subject is centred as seen, whatever its shape; with one, that point is centred and nearby parts may be cropped.
  // lens: millimetres on a full-frame camera (24 room, 50 natural, 85 product or portrait, 135 flat and formal).
  // iso: true for an isometric look. at: where in the frame the subject sits, [.5, .5] is the middle, [.36, .5] leaves
  // room for words on the right.
  view({ az = 30, el = 18, fill = .8, target, roll = 0, lens, iso = false, at = [.5, .5] } = {}) {
    if (iso) { az = az % 90 === 45 ? az : 45; el = 35.264; this.camera.fov = 1.4; } else if (lens) this.camera.fov = 2 * Math.atan(12 / lens) * 180 / Math.PI; else if (this.camera.fov < 2) this.camera.fov = this.fov;
    this.camera.updateProjectionMatrix();
    const t = this.target.copy(target ? V(...target) : this.center), dir = from(az, el, 1), x = V(0, 1, 0).cross(dir).normalize(), y = dir.clone().cross(x), tan = Math.tan(rad(this.camera.fov / 2)), A = this.w / this.h, p = V(); let d = this.reach * 4;
    for (let k = 0; k < 6; k++) {
      let l = 9, r = -9, b = 9, u = -9; for (const q of this.points) { p.copy(q).sub(t); const z = Math.max(d - p.dot(dir), this.reach * .1), sx = p.dot(x) / z / (tan * A), sy = p.dot(y) / z / tan; l = Math.min(l, sx); r = Math.max(r, sx); b = Math.min(b, sy); u = Math.max(u, sy); }
      if (!target) t.addScaledVector(x, (l + r) / 2 * d * tan * A).addScaledVector(y, (b + u) / 2 * d * tan);
      d *= Math.max(target ? Math.max(-l, r) : (r - l) / 2, target ? Math.max(-b, u) : (u - b) / 2) / fill;
    }
    t.addScaledVector(x, (.5 - at[0]) * 2 * d * tan * A).addScaledVector(y, (at[1] - .5) * 2 * d * tan); if (this.controls) this.controls.maxDistance = Math.max(this.controls.maxDistance, d * 1.5);
    this.camera.position.copy(dir).multiplyScalar(d).add(t); this.camera.up.set(Math.sin(rad(roll)), Math.cos(rad(roll)), 0); this.camera.lookAt(t); this.camera.updateMatrixWorld(); this.controls?.target.copy(t); this.wake(false); return this;
  }
  resize(w, h, ratio = this.ratio) { this.w = w; this.h = h; this.ratio = ratio; this.renderer.setPixelRatio(ratio); this.renderer.setSize(w, h, false); this.camera.aspect = w / h; this.camera.updateProjectionMatrix(); this.back.material.uniforms.aspect.value = w / h; this.acc?.dispose(); this.shot?.dispose(); this.hold?.dispose(); this.acc = null; this.wake(false); if (this.stage !== 'first') this.live(); }

  // Something changed. true: a part of the model moved, so its shadows move too. false: only the view or the look.
  wake(moved = true) { this.n = 0; if (moved) this.recast = true; if (this.stage !== 'first') this.stage = 'live'; }
  paint() { if (this.ground?.visible) this.paper.paint(this.center, this.reach, this.ground.position.y, this.soft.low, this.lively && this.soft.few ? this.soft : false); }
  // Bakes the light again if the light or the model changed.
  shadows() { if (!this.center) return; let go = this.relight; if (this.recast) { this.recast = false; go = this.soft.gather(this.scene) || go; } if (!go) return; this.relight = false; this.soft.update(); this.paint(); this.soft.release(); }
  // One plain picture straight to the page, with everything as it is.
  draw() { this.shadows(); this.colours(); this.renderer.setRenderTarget(null); this.renderer.render(this.scene, this.camera); }

  // Adds one picture to `into`. Shifting the view by less than a pixel each time smooths the edges.
  shoot(into, n, dx, dy, lens) {
    const r = this.renderer, cam = this.camera, home = cam.position.clone(), q0 = cam.quaternion.clone();
    if (lens && this.aperture) { const la = halton(n + 1, 11) * 6.283, lr = Math.sqrt(halton(n + 1, 13)) * this.aperture * this.reach; cam.position.addScaledVector(V(1, 0, 0).applyQuaternion(q0), Math.cos(la) * lr).addScaledVector(V(0, 1, 0).applyQuaternion(q0), Math.sin(la) * lr); cam.lookAt(this.focus || this.target); }
    cam.setViewOffset(this.w, this.h, dx / this.ratio, dy / this.ratio, this.w, this.h); cam.updateMatrixWorld();
    r.setRenderTarget(null); r.render(this.scene, cam); r.copyFramebufferToTexture(this.shot); cam.clearViewOffset(); cam.position.copy(home); cam.quaternion.copy(q0); cam.updateMatrixWorld();
    const auto = r.autoClear; r.autoClear = false; this.quad.mix.u.t.value = this.shot; this.quad.mix.u.a.value = 1 / (n + 1); r.setRenderTarget(into); r.render(this.quad.mix.s, this.quad.cam); r.setRenderTarget(null); r.autoClear = auto;
  }
  buffers() {
    const bloom = !!this.look?.bloom; if (this.acc && this.acc.texture.generateMipmaps === bloom) return; this.acc?.dispose(); this.hold?.dispose(); this.shot?.dispose(); const size = this.renderer.getDrawingBufferSize(new THREE.Vector2()), rt = () => new THREE.WebGLRenderTarget(size.x, size.y, { type: THREE.HalfFloatType, depthBuffer: false, generateMipmaps: bloom, minFilter: bloom ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter });
    this.acc = rt(); this.hold = rt(); this.shot = new THREE.FramebufferTexture(size.x, size.y); if (this.quad) return;
    const q = (fs, transparent) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ uniforms: { t: { value: null }, o: { value: null }, w: { value: 1 }, a: { value: 1 }, g: { value: new THREE.Vector4(1, 1, 0, 0) }, e: { value: new THREE.Vector3() } }, transparent: !!transparent, depthTest: false, depthWrite: false, vertexShader: 'varying vec2 u; void main(){ u = uv; gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: fs })); m.frustumCulled = false; const s = new THREE.Scene(); s.add(m); return { s, u: m.material.uniforms }; };
    this.quad = { cam: new THREE.Camera(), mix: q('uniform sampler2D t; uniform float a; varying vec2 u; void main(){ gl_FragColor = vec4(texture2D(t, u).rgb, a); }', true), show: q(`uniform sampler2D t; varying vec2 u; float n(vec2 s){ return fract(sin(dot(s, vec2(12.9898, 78.233))) * 43758.5453); } uniform vec4 g; uniform vec3 e;
        uniform sampler2D o; uniform float w; vec3 both(vec2 p, float l){ return mix(textureLod(o, p, l).rgb, textureLod(t, p, l).rgb, w); }
        vec3 wide(float l){ vec2 s = exp2(l) / vec2(textureSize(t, 0)); vec3 c = both(u, l) * 2.; for (int i = 0; i < 6; i++) { float a = float(i) * 1.0472; c += both(u + vec2(cos(a), sin(a)) * s, l); } return c / 8.; }
        void main(){ vec3 c = mix(texture2D(o, u).rgb, texture2D(t, u).rgb, w); ivec2 z = textureSize(t, 0); float big = log2(float(max(z.x, z.y)));
          if (g.w > 0.) { vec3 b = max(wide(big - 7.5) * .5 + wide(big - 6.2) * .3 + wide(big - 5.) * .2 - .62, 0.); c = 1. - (1. - c) * (1. - b * g.w * 1.6); }
          float y = dot(c, vec3(.2126, .7152, .0722)); c = mix(vec3(y), c, g.y); c = (c - .45) * g.x + .45;
          c *= mix(vec3(1.), mix(vec3(.955, .99, 1.05), vec3(1.035, 1., .95), smoothstep(.1, .8, y)), g.z);
          vec2 p = (u - .5) * vec2(1., .85); c *= 1. - e.x * smoothstep(.25, .85, length(p) * 1.25);
          float r = n(gl_FragCoord.xy + e.z) + n(gl_FragCoord.yx * 1.31 + e.z) - 1.; c += r * e.y * .075 * (1. - abs(y - .4));
          gl_FragColor = vec4(c + (n(gl_FragCoord.xy) - .5) / 255., 1.); }`) };
  }
  // One more picture for the final average. Returns false when finished. show: false keeps it off the page.
  refine(max = this.max, show = true) {
    if (this.n >= max) return false; this.shadows(); this.colours(); this.buffers(); const n = this.n++; for (const f of this.hooks) f(n, max);
    this.shoot(this.acc, n, halton(n + 1, 2) - .5, halton(n + 1, 3) - .5, true); if (show) this.present(); return true;
  }
  // Puts an averaged picture on screen, with its finish. With `from`, w fades over from one picture to the other.
  present(to = this.acc, from = to, w = 1) { const r = this.renderer, S = this.quad.show.u, auto = r.autoClear; const L = this.look || {}; S.g.value.set(L.contrast ?? 1, L.colour ?? 1, L.warm || 0, L.bloom || 0); S.e.value.set(L.vignette || 0, L.grain || 0, this.grainSeed || 0); S.t.value = to.texture; S.o.value = from.texture; S.w.value = w; r.autoClear = false; r.setRenderTarget(null); r.render(this.quad.show.s, this.quad.cam); r.autoClear = auto; }
  // A finished still, or one frame of a film.
  still(n = this.max) { this.n = 0; while (this.refine(n)); this.n = 0; }
  // One film frame with real motion blur: step(dt) moves everything, called many times while the shutter is open.
  // shutter .5 is the normal film look (180 degrees), 0 freezes. Grain changes every frame, as on film.
  frame(step, { fps = 30, samples = 16, shutter = .5 } = {}) {
    this.grainSeed = ((this.grainSeed || 0) + 17.3) % 997; this.buffers(); this.colours(); this.shadows(); const L = this.soft, k = RAYS / 4; let moved = false; this.lively = false;
    for (let i = 0; i < samples; i++) { if (shutter) step(shutter / fps / samples); if (L.gather(this.scene)) { L.update(k, i * k % RAYS); this.paint(); moved = true; } this.shoot(this.acc, i, halton(i + 1, 2) - .5, halton(i + 1, 3) - .5, true); }
    this.present(); step((1 - shutter) / fps); this.recast = true; this.relight = moved; this.n = 0;
  }

  // The picture while the view moves, and the one that stays when it stops. PLANS says how many shifted pictures it is made of.
  live(show = true) {
    const P = SHIFTS[this.lively ? 1 : PLANS[this.plan].shots], L = this.look || {}; this.direct = P.length === 1 && show && !Object.keys(L).length;
    if (this.direct) this.draw(); else { this.buffers(); this.colours(); P.forEach(([x, y], i) => this.shoot(this.hold, i, x, y)); if (show) this.present(this.hold); }
    this.n = 0; this.stage = 'quiet'; this.calm = 0; this.mark();
  }
  // A picture drawn straight to the page is copied only when something has to fade over from it.
  keep() { if (!this.direct) return; const r = this.renderer, auto = r.autoClear; this.buffers(); r.setRenderTarget(null); r.copyFramebufferToTexture(this.shot); r.autoClear = false; this.quad.mix.u.t.value = this.shot; this.quad.mix.u.a.value = 1; r.setRenderTarget(this.hold); r.render(this.quad.mix.s, this.quad.cam); r.setRenderTarget(null); r.autoClear = auto; this.direct = false; }
  mark() { this.seen = [this.camera.position.clone(), this.camera.quaternion.clone()]; }
  // How far the view has drifted from the picture on screen, in pixels.
  drift() { if (!this.seen) return 1e9; const c = this.camera, px = this.h / (2 * Math.tan(rad(c.fov / 2))); return (c.position.distanceTo(this.seen[0]) / Math.max(c.position.distanceTo(this.target), 1e-6) + c.quaternion.angleTo(this.seen[1])) * px; }

  // Before anyone sees anything: work out the light, then time a few pictures and choose the best plan that keeps this device
  // well above 30 pictures a second. `share`: how many viewers run on the same page at once.
  opening() {
    if (this.relight || this.recast) { this.shadows(); return false; }
    const r = this.renderer, gl = r.getContext(), dot = new Uint8Array(4), time = () => { const t = performance.now(); this.live(); r.setRenderTarget(null); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, dot); return performance.now() - t; };
    if (!this.warm) { time(); this.warm = true; this.stage = 'first'; r.clear(); return false; }          // the first one also builds the shaders
    const ms = Math.min(time(), time(), time()) * (this.share || 1); this.cost = ms;
    if (ms > PLANS[this.plan].ms && this.plan < PLANS.length - 1) { this.lower(); this.stage = 'first'; r.clear(); return false; } return true;
  }
  // The next cheaper plan. Only ever while the view moves: there nobody sees it, at rest it would be a flicker.
  lower() { const now = PLANS[this.plan = Math.min(this.plan + 1, PLANS.length - 1)]; if (this.ratio > now.pixels) this.resize(this.w, this.h, now.pixels); }
  // At rest the last picture simply stays. Two cases need one soft change: the full bake after a part or the light has moved,
  // and lens blur (fstop), which only builds up from many pictures.
  rest(dt) {
    if (this.stage === 'live') { this.redo(); return; } if (this.stage === 'done' || this.calm++ < 4) return;
    if (this.lively) { this.keep(); this.settle(); [this.acc, this.hold] = [this.hold, this.acc]; this.live(false); this.fade = [this.hold, this.acc, 'quiet']; this.stage = 'fade'; this.mix = 0; this.present(this.acc); return; }
    if (this.stage === 'quiet') { if (!this.aperture) { this.stage = 'done'; return; } this.keep(); if (!this.refine(this.max, false)) { this.fade = [this.acc, this.hold, 'done']; this.stage = 'fade'; this.mix = 0; } else this.present(this.hold); return; }
    this.mix = Math.min(1, this.mix + dt / .3); this.present(this.fade[0], this.fade[1], this.mix); if (this.mix === 1) this.stage = this.fade[2];
  }
  // While a part moves or the light swings: a quick bake with a quarter of the small lights (`few`), every frame, of which only
  // the changes are used. Then a full one.
  redo(part) { if (this.relight || part) { this.lively = true; this.since = 0; this.soft.quick(this.few, this.relight); this.relight = false; this.paint(); } else if (!this.lively) this.shadows(); else if (this.since++ > 40) this.settle(); this.live(); }
  settle() { this.lively = false; this.soft.update(); this.paint(); this.soft.release(); this.n = 0; }
  // Page loop. onFrame(dt) returns 'camera' while only the view moves, true while a part of the model does, false at rest.
  // Returns a promise that is kept when the first picture is on the page.
  run(onFrame) {
    let last = 0, pace = 16, turned = 0; this.stage = 'first'; let shown; const first = new Promise(ok => { shown = ok; });
    const tick = t => { requestAnimationFrame(tick); if (document.hidden || this.paused) { last = t; return; } const raw = t - last, dt = Math.min(raw / 1000, .05); last = t; let state = onFrame?.(dt);
      if (this.stage === 'first') { if (this.center && this.opening()) shown(); return; }
      if (state !== true && this.stage !== 'live' && this.drift() < .3) { state = false; this.camera.position.copy(this.seen[0]); this.camera.quaternion.copy(this.seen[1]); this.camera.updateMatrixWorld(); }   // too small to see: end the glide here
      if (!state) { if (this.calm > 3) { turned = 0; pace = 16; } this.rest(dt); return; }
      this.wake(state === true);
      let part = false; if (state === true) { this.recast = false; part = this.soft.gather(this.scene); } this.redo(part);
      if (++turned > 8 && raw < 400) { pace = pace * .88 + raw * .12; if (pace > 28) { if (this.lively && this.few > 8) this.few /= 2; else if (this.plan < PLANS.length - 1) this.lower(); pace = 16; } }   // never below 30 a second for long
    }; requestAnimationFrame(tick); return first;
  }
}
