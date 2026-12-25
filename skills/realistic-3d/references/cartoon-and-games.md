# Cartoon look and game props

## Cartoon
```js
import { toon, outline } from './kit/toon.js';
const wood = toon('#c07a3e'), gold = toon('#ffc23a', { shine: .9 }), slime = toon('#6fdc5a', { rim: .6 });
outline(model, { width: .028 });          // last line of build(); about 1 to 1.5% of the model's height
new Studio(canvas, { rig: 'toon', background: ['#cfe9f2', '#8fc6d9'] });   // the template's texturesReady line can stay
```
- **Shape first.** Fewer, bigger, rounder parts. Exaggerate what makes it recognisable: a fat lock, a swollen potion, a bent trunk. Taper and lean things; straight and even looks stiff.
- **Proportion.** Thicken anything thin by a third to a half. Handles, straps and legs should read at thumbnail size.
- **Flicker.** Ink lines and hard steps of light make z-fighting twice as visible. Run `check.py` before `outline()` is judged. Dark metal in shade can turn strong blue; give it a greyer `shade` of its own.
- **Colour.** Four to six clear, saturated colours and one dark ink colour that isn't black. Let the default `shade` tint the dark side. One accent.
- **Still three layers per thing.** Simple doesn't mean one shape. Give each object its big form, one or two secondary forms and one small touch: a tent has sagging cloth, poles that cross at the top, a flap rolled aside, ropes and pegs; a tree has a leaning, flared trunk and a clumpy crown (`soft` with `wrinkle`, or `displace`), not plain balls.
- **Fire** is three to five separate tongues of different height, the bright ones in *front* of or beside the orange ones, never inside them, on charred logs, with a warm patch on the ground (a flat disc in a lighter colour).
- **A scene needs a stage that fits.** The ground ends just past the last object, with an uneven edge. Put things close enough to overlap in the hero view, tallest behind, smallest in front, with one clear star. Vary heights by at least two to one. Fill gaps with two or three small extras: tufts, stones, a mug.
- **Detail.** Leave out screws, grain, stitches and small print. A few carved lines or spots are enough.
- **Shine** only on wet, glassy or metal things, or everything looks like candy.
- `steps: 2` is comic-book hard, `3` is friendly. Skip lines on tiny parts with `mesh.userData.noOutline = true`.
- Copying a known character or a studio's exact look isn't on offer. Design your own.

## Game props
1. `setDetail('game')` first in `build()`, so clean light shapes are built from the start. `'mobile'` for phones or crowds, `'chunky'` for a deliberate low-poly look. Never simplify a heavy model instead: it tears around holes and thin parts.
2. Units in metres, standing on y = 0, front towards +z. One prop per file, unless it's a set piece. Name the parts that must move (`lid.name = 'lid'`) and put their group's origin on the hinge.
3. Budget for one prop: phones 500 to 5,000 triangles, PC 2,000 to 15,000, hero items more. One to four materials: reuse the same material object, because each one costs a draw call.
4. Spend triangles on the outline of the shape. Flat faces, backs and undersides need almost none. Leave out what can't be seen.
5. `python3 scripts/export_glb.py SITE prop.glb --unit 1 --game`, then use `prop-game.glb`. It joins parts by material, so **for props with moving parts use `prop.glb`**, which keeps every part and name.
6. Load the GLB back and look at it beside the original.

**What the engine adds.** Cartoon colours export as plain flat colours: steps of light and ink lines are shader effects, so switch on the engine's own toon shader and outline. Wear, glow through leaves and baked light don't travel either.

**Tell the user what isn't included**: skeletons, skin weights and character animation; collision shapes (a box or capsule in the engine is usually right); separate detail levels, unless you export the same model again with `setDetail('mobile')`. Good for props, scenery, vehicles, pick-ups and room pieces. For animated characters suggest a rigged model from an artist or a character tool.

**Inside a three.js game** no export is needed: import `build()` directly, or load the GLB, and light it with one shadow-casting sun plus a hemisphere light instead of the studio.
