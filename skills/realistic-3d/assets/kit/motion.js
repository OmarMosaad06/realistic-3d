// Ready-made motion. Everything takes time or progress as a number and never reads the clock, so films repeat exactly.
import * as THREE from 'three';
const { clamp, lerp } = THREE.MathUtils;
export const ease = { inOut: t => t < .5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2, out: t => 1 - (1 - t) ** 3, in: t => t ** 3, gentle: t => t * t * (3 - 2 * t), settle: t => 1 + 2.1 * (t - 1) ** 3 + 1.1 * (t - 1) ** 2 };
// A value that follows its target with weight. stiff 60 snappy, 12 heavy. s.to = 1; s.step(dt) returns true while moving.
export const spring = (value = 0, stiff = 40, damping = 1) => ({ value, to: value, speed: 0, step(dt) { for (let k = Math.ceil(dt / .008), h = dt / k; k--;) { this.speed += ((this.to - this.value) * stiff - this.speed * 2 * damping * Math.sqrt(stiff)) * h; this.value += this.speed * h; } if (Math.abs(this.to - this.value) + Math.abs(this.speed) > 1e-4) return true; const moved = this.value !== this.to; this.value = this.to; this.speed = 0; return moved; } });
// 0 to 1 between two times: at(t, 1.2, 2) is the progress of a move from 1.2 s to 2 s.
export const at = (t, from, to, e = ease.inOut) => e(clamp((t - from) / (to - from), 0, 1));

// The object turns once and ends exactly where it began, so the loop has no jump. t in seconds.
export const turntable = (object, { seconds = 12 } = {}) => t => { object.rotation.y = (t / seconds % 1) * Math.PI * 2; };

// Exploded view. parts: [{ object, move: [x, y, z], order: 0 }], move being where it ends relative to home, along the way it
// assembles. Lower orders leave first and return last. set(0) assembled, set(1) apart.
export function explode(parts, { overlap = .6 } = {}) {
  const n = Math.max(...parts.map(p => p.order || 0)) + 1, span = 1 / (1 + (n - 1) * (1 - overlap)), home = parts.map(p => p.object.position.clone());
  return k => parts.forEach((p, i) => { const s = (p.order || 0) * span * (1 - overlap), e = ease.inOut(clamp((k - s) / span, 0, 1)); p.object.position.copy(home[i]).addScaledVector(new THREE.Vector3(...p.move), e); });
}

// Cutaway. Slices the model with a plane and paints the cut faces `color`, so walls look solid. Only works on closed
// parts. axis: everything further than d along this direction is removed; set(d) moves the plane. Returns { set, off }.
export function cutaway(studio, model, { axis = [1, 0, 0], color = '#d8573c', except = [] } = {}) {
  const plane = new THREE.Plane(new THREE.Vector3(...axis).normalize().negate(), 0), done = new Map(), cap = new THREE.Color(color).convertLinearToSRGB(); studio.renderer.localClippingEnabled = true;
  model.traverse(o => { if (!o.isMesh || except.includes(o)) return; const list = [o.material].flat(); if (list.every(m => m.transparent)) return; for (const m of list) if (!done.has(m) && !m.transparent) { const c = m.clone(), first = m.onBeforeCompile, key = m.customProgramCacheKey; c.userData = m.userData; c.side = THREE.DoubleSide; c.clippingPlanes = [plane]; c.clipShadows = true; c.onBeforeCompile = (s, r) => { first?.call(m, s, r); s.fragmentShader = s.fragmentShader.replace('#include <dithering_fragment>', `#include <dithering_fragment>\nif (!gl_FrontFacing) gl_FragColor = vec4(${cap.r.toFixed(4)}, ${cap.g.toFixed(4)}, ${cap.b.toFixed(4)}, 1.);`); }; c.customProgramCacheKey = () => 'cut' + color + key.call(m); done.set(m, c); } o.userData.whole = o.material; o.material = Array.isArray(o.material) ? o.material.map(m => done.get(m) || m) : done.get(o.material); });
  studio.wake(); return { set(d) { plane.constant = d; studio.wake(); }, off() { model.traverse(o => { if (o.userData.whole) { o.material = o.userData.whole; delete o.userData.whole; } }); studio.wake(); } };
}

// Knobs, dials, switches, clock hands: small parts whose turning doesn't change the light. The light then stays as it is, so
// nothing else in the picture changes. Not for lids, doors and arms: those move shade.
export const steady = part => { part.userData.steady = true; return part; };

// A copy of a material that keeps its texture code, for parts that need their own opacity or colour for a while.
const twin = m => { const c = m.clone(); c.onBeforeCompile = m.onBeforeCompile; c.customProgramCacheKey = m.customProgramCacheKey; c.userData = m.userData; return c; };

// A fan, wheel, propeller or record that is switched on and off. part: the group that turns, with its origin on the axle.
// count: how many equal blades or spokes it has. speed: turns per second. up, down: seconds to start and to coast.
// The blades stay solid and get a soft smear on both sides, as a camera sees them. They are never hidden and never replaced
// by a disc: that looks like fog and hides that anything turns. The light stays as it is, and the part always stops where it
// started, so nothing jumps. count: 1 is for round things (a record, a wheel without spokes): no smear, you see the print turn.
// smears: copies on each side, chosen by itself. toggle() or on(true); call step(dt) in every frame, true while it turns. set(turnsPerSecond, angle) for stills.
export function spin(part, { axis = 'z', count = 4, speed = 2.6, up = 1, down = 2.4, smears } = {}) {
  steady(part); part.updateWorldMatrix(true, true); const TAU = Math.PI * 2, top = Math.abs(speed) * TAU, way = Math.sign(speed) || 1, home = part.rotation[axis], ghosts = [], own = new Map(), back = part.matrixWorld.clone().invert(), list = [];
  part.traverse(o => { if (o.isMesh && o.visible) list.push(o); });
  const tris = list.reduce((n, { geometry: g }) => n + (g.index?.count ?? g.attributes.position.count) / 3, 0); smears ??= count === 1 ? 0 : Math.min(5, Math.floor(1e5 / (tris * 2)));   // at most 100,000 extra triangles
  // Each copy covers a bit less than the one before it; 1 / (n + 1) makes the smear fade out evenly.
  for (let n = 1; n <= smears; n++) for (const side of [-1, 1]) { const g = new THREE.Group(); g.visible = false; g.userData.floats = true; for (const o of list) { const mats = [o.material].flat().map(m => { const key = m.uuid + n; if (!own.has(key)) own.set(key, Object.assign(twin(m), { transparent: true, depthWrite: false, opacity: m.opacity / (n + 1) })); return own.get(key); }); const c = new THREE.Mesh(o.geometry, Array.isArray(o.material) ? mats : mats[0]); c.matrixAutoUpdate = false; c.matrix.multiplyMatrices(back, o.matrixWorld); c.raycast = () => {}; g.add(c); } ghosts.push({ g, at: side * n / smears }); }
  for (const { g } of ghosts) part.add(g);
  let on = false, w = 0, a = 0, stop = null, pace = 1 / 60;
  const pose = () => { part.rotation[axis] = home + way * a; const smear = Math.min(w * Math.min(Math.max(pace, 1 / 75), 1 / 30) * .5, TAU / count * .24); for (const { g, at } of ghosts) { g.visible = smear > .012; g.rotation[axis] = at * smear; } };
  return { get spinning() { return on || w > 0; }, get turning() { return on; }, on(x = true) { on = x; if (x) stop = null; }, toggle() { this.on(!on); return on; }, set(turns, angle = 0) { w = Math.abs(turns) * TAU; a = angle; pose(); },
    step(dt) {
      if (!on && !w) return false; pace += (dt - pace) * .1;
      if (on || w < top * .3 && !stop) { w += (top - w) * Math.min(1, dt * 3 / up); if (top - w < top * .004) w = top; a += Math.min(w * dt, TAU / count * .42); }   // never so far in one picture that it seems to turn backwards
      else { if (!stop) { const p = 2.5, natural = w * down / p, end = Math.ceil((a + natural) / TAU) * TAU; stop = { from: a, far: end - a, time: (end - a) * p / w, t: 0, p, w }; }
        const s = stop; s.t = Math.min(s.t + dt, s.time); const left = 1 - s.t / s.time; a = s.from + s.far * (1 - left ** s.p); w = s.w * left ** (s.p - 1); if (left <= 0) { a = 0; w = 0; stop = null; } }
      pose(); return true;
    } };
}

// Hover and tap. parts: { name: object }. click(name) fires on tap, not on drag. The pointer becomes a hand, and a small part
// (a knob, a lid) brightens a little in its own colour until it is clicked; a part that is most of the model never does, because
// then the whole picture would change. Call step(dt) in every frame of the page loop; it returns true while a highlight is
// fading. Your own materials stay in place: a part borrows a brighter copy only while it glows.
const FOLLOW = ['opacity', 'transparent', 'depthWrite', 'visible', 'roughness', 'metalness', 'emissiveIntensity'];
export function hover(studio, parts, { strength = .14, enter, click } = {}) {
  const ray = new THREE.Raycaster(), p = new THREE.Vector2(), el = studio.canvas, names = Object.keys(parts), glow = {}, lent = {}, copies = new Map(); let now = null, down = null;
  const size = o => new THREE.Box3().setFromObject(o).getSize(new THREE.Vector3()).length() / 2; for (const n of names) glow[n] = spring(0, 120);
  const small = n => glow[n].small ??= size(parts[n]) < .45 * (studio.reach || Infinity);
  const copy = m => { if (!m.color) return m; let c = copies.get(m); if (!c) copies.set(m, c = twin(m)); return c; };
  const lend = n => { lent[n] = []; parts[n].traverse(o => { if (!o.isMesh) return; const own = o.material, bright = Array.isArray(own) ? own.map(copy) : copy(own); lent[n].push({ o, own, bright }); o.material = bright; }); };
  const giveBack = n => { for (const { o, own, bright } of lent[n]) if (o.material === bright) o.material = own; lent[n] = null; };
  const shine = n => { for (const { own } of lent[n]) for (const m of [own].flat()) { const c = copies.get(m); if (!c) continue; if (c.transparent !== m.transparent) c.needsUpdate = true; for (const k of FOLLOW) if (k in m) c[k] = m[k]; if (m.emissive) c.emissive.copy(m.emissive); c.color.copy(m.color).multiplyScalar(1 + strength * glow[n].value); } };
  const find = e => { const r = el.getBoundingClientRect(); p.set((e.clientX - r.left) / r.width * 2 - 1, 1 - (e.clientY - r.top) / r.height * 2); ray.setFromCamera(p, studio.camera); const hit = ray.intersectObjects(Object.values(parts), true)[0]; if (!hit) return null; return names.find(n => { let o = hit.object; while (o) { if (o === parts[n]) return true; o = o.parent; } }); };
  const over = n => { if (n === now) return; now = n; for (const k of names) glow[k].to = k === n && small(k) ? 1 : 0; el.style.cursor = n ? 'pointer' : ''; enter?.(n); };
  el.addEventListener('pointermove', e => { if (e.pointerType === 'mouse' && !e.buttons) over(find(e)); }); el.addEventListener('pointerleave', () => over(null)); el.addEventListener('pointerdown', e => { down = [e.clientX, e.clientY]; });
  el.addEventListener('pointerup', e => { if (down && Math.hypot(e.clientX - down[0], e.clientY - down[1]) < 6) { const n = find(e); if (n) { click?.(n); glow[n].to = 0; } } down = null; });
  return { over, step(dt) { let moving = false; for (const n of names) { if (glow[n].step(dt)) moving = true; const on = glow[n].value > 0 || glow[n].to > 0; if (on && !lent[n]) lend(n); if (lent[n]) { if (on) shine(n); else giveBack(n); } } return moving; } };
}
