# Kit calls

How to call every tool, so there's no need to open the kit files. What is in `{ }` is optional; the value shown is the default. A size shown as `auto` follows the part's own size. Don't guess a name or option that isn't here.

Contents: Conventions · Shapes · Bodies with openings · Labels · Cuts and detail · Materials · Studio · Motion · Cartoon and game · Pictures and checks

## Conventions
- `import * as THREE from 'three'; import { turned, box } from './kit/shapes.js'; import * as M from './kit/materials.js';`
- `parent` first, then `material`, then sizes, then options. Every maker returns the mesh or group and adds it to `parent`.
- y is up, the front faces +z. `box`, `cyl` and `turned` stand on their `y` and turn around that foot. `soft` stands on `y` too. `plate` is centred on `z`, `sweep` lies where its points are. For a log or pole at an angle use `sweep` between its two ends. To lay a `turned` part along z: `mesh.rotation.x = Math.PI / 2`.
- Points are `[x, y, z]` or `V(x, y, z)`. A `turned` profile that should be closed starts and ends at radius 0.
- Materials need no UVs, also on your own geometry.
- Colours are `'#rrggbb'`. Sizes are in your one unit. Name what moves: `group.name = 'lid'`, and put its pivot at the group's origin. Give every other group a label: `group.userData.label = 'left headlight'`. Names and labels show up in `check.py` and in exported files; a label doesn't stop `joinStill` from joining the part.

## Shapes (`shapes.js`)
```js
box(parent, mat, w, h, d, x = 0, y = 0, z = 0, r = auto)                      // r: edge radius
cyl(parent, mat, radius, h, x = 0, y = 0, z = 0, { r, top: radius, seg: 48 })
turned(parent, mat, [[radius, height], [radius, height, cornerRadius], ...], { r: .02, seg: 64, x: 0, y: 0, z: 0 })
plate(parent, mat, [[x, y], ...], depth, { round: .05, bevel: .02, holes: [], x: 0, y: 0, z: 0 })   // lies in XY, thick along z
sweep(parent, mat, [[x, y, z], ...], radius, { seg: 64, sides: 20, flat: 1, closed: false, tension: .5, up: null, square: 2 })
   // radius: a number or t => number. flat < 1 is a strap, up is the way its thin side faces, square 3 to 5 is less oval
loft(parent, mat, rings, { capped: true, closed: false, smooth: 0, angle: 50 })   // rings: lists of the same number of points
ringOf(w, h, { square: 2, n: 48, x: 0, y: 0, z: 0, axis: 'z' })                   // one ring; square 2 oval, 4 to 6 soft box
soft(parent, mat, w, h, d, x = 0, y = 0, z = 0, { square: 4, puff: 0, wrinkle: 0, seed: 1, seg: 20 })     // one stuffed or organic lump
cushion(parent, mat, w, h, d, x = 0, y = 0, z = 0, { cord: cordMat, cordR, band: .55, r, bow: .012, wrinkle: .004, seed: 1 })   // sewn: two panels and a band, cord in the seams; band 0 is a pillow with one seam and pointed corners. A group: stand it up with rotation
piping(parent, mat, w, h, d, x = 0, y = 0, z = 0, r, { face: 'z', side: 1, size })        // cord round one face of a box() made with the same numbers
drape(parent, mat, [[x, y, z], ...], width, { across: [0, 0, 1], thick: .012, wave: .014, round: .04, seed: 1 })   // one cloth over things: the path runs along the surface below, up one side, over, down the other
many(parent, geometry, mat, count, (i, o) => { o.position.set(...); return 1; })  // copies in one draw call; return brightness
along(parent, geometry, mat, points, spacing, { closed: false })                  // copies spaced along a path
stitches(parent, mat, points, { size: .012, spacing: size * 6, closed: false })
leafGeometry(length, width, { shape: 'lance', bend: .6, fold: .3, wave: .12, twist: .25, curl: .35, seed: 1 })   // lance oval heart blade
plant(parent, leafMat, stemMat, { leaves: 16, height: 1, leaf: .5, width: .22, shape: 'lance', spread: .8, seed: 3, x: 0, y: 0, z: 0 })
joinStill(model)   // in the page, after build(): joins parts that share a material, for fewer draw calls. Named parts stay separate
add(parent, geometry, mat, x, y, z)   V(x, y, z)   rng(seed)   crease(geometry, 32)   fillet(points, r)   mergeGeometries(list)
```

## Bodies with openings
```js
const body = skin(parent, (u, v) => V(x, y, z), { nu: 240, nv: 100, closed: false, paint: (u, v, p) => mat, lining: null, thickness: .01 });
   // paint returns a material, null for a hole, or { material, inset } for glass set back
body.at(u, v, off)   body.line(mat, [[u, v], ...], r, { closed, off, flat })   body.print(u0, u1, v0, v1, (g, w, h) => {})
const win = roundRect(u0, u1, v0, v1, ru, rv);   win.has(u, v)                    // outline for line() and paint()
```

## Labels
```js
nameplate(parent, w, h, (g, w, h) => { /* paint letters only */ }, { color: '#c9a562', metal: 1, rough: .3, depth, round, rim, relief,
   /* z is the back of the plate: put it just inside the surface; it stands out by depth */
   raised: false, letters: 'paint' /* or 'metal' */, field /* enamel colour */, pins: true, bend: 0, face: 'z', x: 0, y: 0, z: 0 })
decal(parent, w, h, (g, w, h) => {}, { x: 0, y: 0, z: 0, rough: .5, metal: 0, emissive: 0, bend: 0, face: 'z', relief: 0 })
```
- `g` is a 2D canvas context. Give `fillText` a width limit: with pins, letters must stay inside the middle 80%.
- `face`: `z` front, `-z` back, `x` `-x` sides, `y` top. `bend`: radius of the round surface it wraps; `z` is then that surface's axis.
- Lettering beside a knob or handle goes where the viewer sees it, in front of it or to the side, never behind it.

## Cuts and detail (`detail.js`)
```js
cut(body, [cutter(w, h, depth, { square: 8, bevel, x: 0, y: 0, z: 0, face: 'z' })], { inside: mat })   // body must be closed; cut it first
join(mesh, others)   keep(mesh, others)                                           // add shapes together, keep the shared part
seam(parent, mat, points, width, { closed: false })                               // shut line on a surface
grille(cols, rows, pitch, () => cutter(...), { x: 0, y: 0, stagger: false, inside: (x, y) => true })   // a list for cut()
screw(parent, mat, r, { x: 0, y: 0, z: 0, turn: .4 })
greeble(parent, [plateMat, darkMat, metalMat], w, h, { depth, cell, seed: 1, x: 0, y: 0, z: 0 })
displace(mesh, (p, n) => distance, { detail: 0, angle: 0 })   fbm(x, y, z, octaves = 5)
```
Slots and vents are holes: use `cut`. A dark bar laid on top reads as a stripe.

## Materials (`materials.js`)
`metal` `brushed` `spun` `plastic` `rubber` `carPaint` `glazed` `leather` `fabric` `velvet` `wood` `lacquered` `skinLike` `leaf` `wax`, all `(colour, options)`; `plain(colour, rough = .5, options)`; `glass(colour)` thin, `clearGlass(colour, { thickness: .3 })` solid; `lit(colour, power = 2)`; `surface(kind, colour, options)` with kinds `wood cloth knit leather plaster concrete stone brushed cast paper smudge`.
`pictured(name, { relief: false, gloss: false, bump: 1, rough: 1 })` uses a picture of your own, laid by the shape's uv: `tex/NAME_c.jpg` for colour, `NAME_n` with `relief`, `NAME_r` with `gloss`. For a rug, a tiled floor, a painting.
Options: `rough` `metal` `tile` (size of one repeat) `bump` `grain` (`'x'` `'y'` `'z'` `'spin'`) `vary` `tint` `wear` `under` `bare` `through` `thin`, and any MeshPhysicalMaterial property. `setWear('clean' | 'lived' | 'worn')` at the start of `build()`.

## Studio (`studio.js`)
```js
const studio = new Studio(canvas, { rig: 'studio', background: ['#efece6', '#c9c3b9'], exposure: 1.25, ground: true, unit: 1, finish: 'none' });
studio.fit(model, { floor });   studio.light(turn, lift);   studio.setRig(name);   studio.setBackground(inner, outer)
studio.view({ az: 30, el: 18, fill: .8, target: [x, y, z], lens, iso: false, at: [.5, .5], roll: 0 })   // a close-up needs target and fill 2 to 4
   // lens in mm: about 56 until you set one, and then the last one stays. If one view names a lens, name it in all of them
   // fill counts from what fit() saw. When a lid opens: fit with it open, then give each pose its own view(), fill above 1 for the closed one
studio.finish('product');   studio.fstop(8, [x, y, z]);   studio.still(64);   studio.resize(w, h, ratio);   studio.wake()
await studio.run(dt => 'camera' | true | false)     // only the view moves | a part moves | at rest
```
A rig of your own: copy one and pass it, `studio.setRig({ ...RIGS.studio, key: { az: -42, el: 48, size: 5, power: 2.6, color: '#fff3e6' } })`, with `RIGS` from `studio.js`. Its other fields: `room` (colour of the surroundings), `floor` (how much backdrop colour they take, .55), `dome: { power, color }`, `cards: [[az, el, width, height, power, colour], ...]`.
`studio.center`, `studio.reach` (radius of the subject), `studio.camera`, `studio.scene`, `studio.share` (viewers on the page). Lights and shadows are baked from `castShadow` and `receiveShadow`; both are on by default.

## Motion (`motion.js`)
```js
const s = spring(value = 0, stiff = 40);   s.to = 1;   s.step(dt)                  // true while it moves; read s.value
at(t, from, to, ease.inOut)   ease.in .out .inOut .gentle .settle                  // 0 to 1 between two times
const h = hover(studio, { lid }, { click: name => {}, enter: name => {}, strength: .14 });   h.step(dt)   // small parts brighten, the whole model never does
   // call h.step every frame and return true from run() while it does. A tap is a press that moves less than 6 pixels, so drags never click
const f = spin(group, { axis: 'z', count: 4, speed: 2.6, up: 1, down: 2.4 });   f.toggle()   f.on(true)   f.set(2.6, .4)   f.step(dt)
   // fans, wheels, propellers. Origin on the axle; count: equal blades or spokes, 1 for a record or a plain wheel; speed: turns per second (minus: the other way); real blur, light untouched
steady(knob)   // a small part whose turning doesn't change the light: knobs, switches, clock hands. Returns the part
turntable(object, { seconds: 12 })(t)   explode([{ object, move: [x, y, z], order: 0 }])(k)   cutaway(studio, model, { axis: [1, 0, 0] })
```

## Cartoon and game
`toon(colour, { steps: 3, shade: '#5a4b8c', shine: 0, rim: .25, glow: 0 })` (`shade` is multiplied with the colour: leave it out, or pick a greyish blue or violet, never a darker version of the same colour, which turns harsh), `outline(model, { width: .02, color: '#2a1f33' })` last; `setDetail('full' | 'game' | 'mobile' | 'chunky')` first (from `shapes.js`); `download(model, 'name.glb', { unit: .01 })` from `export.js`.

## Pictures and checks
`look.py --views views.json`: `[{ "name": "open", "js": "setOpen(1)", "az": 30, "el": 18, "fill": 0.8, "target": [0, 1, 0], "lens": 85, "light": 18, "size": "1000x750", "samples": 8 }]`. Everything but `name` is optional. `js` runs first, so put a function on `window` that sets each pose.
`look.py` makes missing textures by itself. `check.py SITE --pose "code"` checks the model in another pose; only `model` exists there, not the page's functions: `--pose "model.getObjectByName('lid').rotation.x = -1.8"`. `click.py SITE --on NAME` needs a named part.

What `check.py` reads: `mesh.userData.floats = true` hangs in the air on purpose · `.open = true` an open shell on purpose · `.cover = true` glass over lettering · `.ink2d = inkOf(canvas)` your own lettering · `model.userData.floor = 0` roots or posts go below ground.
