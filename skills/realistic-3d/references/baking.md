# Baking light

Use it for rooms, dioramas and any scene with lamps that switch, where the scene mostly stands still. It gives bounced light, soft shadows and colour bleeding in real time, on phones too. A single product on a backdrop doesn't need it: the studio bakes that light by itself.

1. In `model.js`, export the lamps next to `build()`:
   ```js
   export const lamps = [{ name: 'desk', at: [x, y, z], bulb: .03, shade: .13 }];   // up to 4; shade 0 = bare bulb
   ```
2. Put everything that moves, glows, is see-through or changes in a group with `userData.live = true`: doors, fans, people, screens, bulbs, shades, glass.
   A still piece that can move away as a whole, such as a lid, bonnet, cover, roof or wall, gets a name instead: `userData.part = 'lid'`. See **Pieces that move away**.
3. `python3 scripts/bake.py SITE --quick` (under a minute for a small scene, a few minutes for a big one), look, then the full bake: `--size 2048 --rays 100` (several times longer; run it in the background). Every finished step is kept, so after an interruption run the same command again and it carries on.
4. In the page:
   ```js
   const baked = await loadBaked(model);                 // from kit/baked.js
   baked.lamp('desk', 2).sky('#8fa8d6', .16);            // evening
   baked.lamp('desk', 0).sky('#eef2ff', 1);              // day
   studio.wake();                                        // after every change
   ```
Bake again after any change to still parts; the loader refuses an old bake if the materials changed.

## Pieces that move away

A lid that lifts, a bonnet, a machine cover, a roof, a wall that opens the view. Viewers look exactly there, at what used to be hidden, so three faults show at once: things behind it with a side missing, black patches where it stood, and the piece itself crushed to a flat, see-through strip.

- **Name each piece** with `userData.part`. The baker then finishes and lights everything that the piece hides, as if it were gone. Give its rail or cap a part of its own when that stays in view.
- **Model what it hides**: every side of whatever stands inside, behind or under the piece, and the piece's own inner side and cut ends.
- **Move it whole, never squash it.** Scaling a piece flat crushes everything on it. Lift it, swing it on its hinge or slide it away. If it has nowhere to go, slide it into the ground or the body and cut it off at that surface:
  ```js
  renderer.localClippingEnabled = true;
  const floor = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);   // the surface it disappears into
  baked.cut('cover', floor);                     // glass and other live parts: material.clippingPlanes = [floor]
  baked.parts.cover.position.y = -height * down; // down: 0 to 1
  ```
  Let it pass through a rim that stays (a frame, a sill, a skirting), so no hole or raw edge is left.
- **Settle before the first picture**: put moving pieces and lamps in their starting state first, or the page opens with a jump.
- **Look at it moved.** Among the test views, take one from behind with the pieces away and one with a piece halfway.

## Good to know

- **Sky** is light from the open side or missing ceiling. At night keep it blue and at .1 to .25, or the lamps lose their effect.
- **Live objects** are lit only by the studio lights. Give a moving figure a soft dark disc under its feet.
- **Holes** where something opens: that piece has no `userData.part`. Holes in small parts elsewhere mean the hidden-triangle test was too eager: raise the 200 rays in `seen()` in `bake.py`.
- **Black rings under lamp feet, pots and chair legs** come from light measured inside another part. The baker leaves such points out; do the same in your own.
- **Cloth and other thin sheets** are lit from both sides, so a curtain, sail or flag needs only one layer.
- **White dots along edges**: usually lamp shine on faces seen edge-on. `baked.js` limits it; do the same in your own shaders, and see **Loose dots** in `troubleshooting.md`.
- **Every baked part has its own light**, so parts of one colour that share a face flicker as well. `check.py` looks for those as soon as `model.js` exports `lamps`.
- **Grain and grey patches** in shade are smoothed away by the baker, as strongly as the number of rays calls for: 64 rays are enough for close-ups, `--quick` for a first look. If patches stay, use more rays. **Blurred shade under small things** means too few texels: raise `--size`, or leave huge plain surfaces out as live.
- Files are 4 to 8 MB at 2048, up to 15 MB for a scene with hundreds of parts. Show loading progress with `loadBaked(model, {progress})`.
- **Smooth turning depends on the number of parts**, hardly on the number of pixels. Join the small parts of live objects with `joinStill(object)`, and hide what can't be seen from this view (`visible = false`). `await renderer.compileAsync(scene, camera)` before the first picture shortens the start.
- **No browser, or a faster computer at hand**: `--export scene.npz` writes the scene, and `--load scene.npz` does the slow part anywhere with Python and gcc.
- If Blender is available, baking with Cycles works as well; keep one map per lamp so they can still switch.
