# More trouble and its causes

The ten commonest faults are in SKILL.md. Look here when you see something else.

| You see | Usual cause | Fix |
|---|---|---|
| Shadow jumps or changes when the view turns | `run` told that the model moved | Return `'camera'` for view-only movement |
| Whole model gets paler, darker or duller when clicked or hovered | A glow on all of it, or a see-through layer in front | `hover` from the kit, only small parts glow; no discs or veils over the model |
| A spinning part turns to fog, or doesn't seem to turn | Blades hidden behind a blurred disc, or too fast | `spin()`: solid blades with a soft smear, 2 to 3 turns a second |
| Everything shimmers or stutters while a small part turns | The light is worked out again in every frame | `spin()` or `steady()` for parts that don't change the light |
| Flat glossy side goes pale | Broad light mirrored head-on | `clearcoat: .6`; slight crown in the panel |
| Dots, saw teeth or stains where shadows are deep | Light measured at single points, or a tiny part poking through | `look.py` names places with dots in the shade, `check.py` names specks. If you bake light yourself: average over an area, leave out buried points, smooth between neighbours |
| Turning is not smooth | Too many parts or triangles, or too many pixels | Merge still parts, use `many`; `studio.run` lowers the rest by itself. Under 30 a second is a fault |
| Colours flicker or fight while turning | Two faces on one plane (z-fighting) | Wrap one part over the other or end it inside; `check.py` names the pair |
| Loose dots: single white or dark pixels along edges, seams or thin parts | 1. Two faces on one plane. 2. In your own light code, shine without a limit on faces seen edge-on. 3. Shadows on parts thinner than a shadow pixel (wires, grilles). 4. A gap or crack that lets light through | See **Loose dots** below |
| Black spots or rings under feet, lamps, pots | Light measured inside the part that stands there | Bake with `bake.py`, which leaves buried points out; for your own light, skip points inside other parts |
| A side is missing on things that something else used to hide | It was never built, or removed as hidden while the cover was on | Build every side that can ever show; `userData.part` on the piece that moves, then bake again |
| A piece turns into a flat, see-through strip when it goes away | It is scaled to nothing | Move it whole: lift, swing or slide it, and cut it off where it disappears; see **Pieces that move away** in `baking.md` |
| Wood shouts on large panels | Full-strength grain on a big flat side | `tint: .5` and a larger `tile` |
| Texture swims, stretches, looks huge | Wrong `tile` | `tile` is the size of one repeat in your units: cloth 0.2 to 0.8 m, wood 0.8 to 2 m |
| Jagged, dotted edges | Screen-space shading, or brightness averaged before tone mapping | Don't add SSAO, GTAO or an effect composer; the kit already smooths edges and shades corners |
| Blobs of glow | Bloom covering for weak light | Drop the bloom; brighten the bulb and light what's around it |
| Metal shows black blobs | It reflects an empty dark room | Lighter backdrop (it reflects in the subject), or `glossy` with a card moved into the gap |
| Dead black windows | Opaque dark panel instead of glass | `glass()` a little inside the frame, with a dark interior behind it: seats, wheel, dashboard |
| Faceted reflections | Too few sections on a curved body | `loft(..., {smooth: 6})` |
| Grubby, or stickers on paint | Wear where nothing would cause it | Go back to Clean; wear single parts, not the scene |
| Leaves look like paper cut-outs | One flat shape and colour, all the same size | `plant()` with `M.leaf()`: veins, fold, curl, age |
| Shapes sink into or hover over the floor | Geometry changed after `fit()` | Call `studio.fit(model)` last; with roots or posts below ground, `fit(model, { floor: 0 })` |
| Looks empty | Nothing at small scale | Add seams, screws, labels, stitching, wear, one or two props |

## Loose dots

Dots are one pixel wide, so a picture that was made smaller hides them. Never say they're gone after looking at a screenshot. `look.py --dots` compares each view with a smoothed one, counts them and draws the worst places enlarged; under a hundred on grooves, grilles or lettering is normal, rows or hundreds are a fault. Use it when the user sees dots or when you wrote light code of your own. Rooms with baked lamps are counted without asking. For a page without the kit's studio, do the same: average about 20 pictures shifted by less than a pixel, then count the pixels of one plain picture that are far outside the range of their neighbours.

Find the cause before you change anything. **Switch one suspect off at a time and count again**: sun, reflections, lamp shine, shadows, light maps. The one that makes the number fall is the cause. Keep a change only if the number falls, and count the old version too, so you know what you improved.

- **A row of dots on an edge or curtain, only near lamps**: shine in home-made light code. The shine formula grows without limit where a face is seen edge-on, so multiply it by `smoothstep(0., .3, dot(normal, lightDirection))`. `baked.js` does this already.
- **Patches that crawl as the view turns**: two faces on one plane. Parts of the same colour fight too once each has its own light map or pattern: a kerb and its wall, two wall caps that cross in a corner, a wire that continues inside another wire of the same thickness. Give the corner to one part and end the other against it; let one wire start inside the other, a little thinner.
- **Specks all along a thin wire or grille**: its shadow is finer than the shadow map. Set `receiveShadow = false` on it.
- **A dotted line of light on a floor or wall**: light comes through a crack. Let the parts overlap.
- Reading the surface direction with `centroid` is often advised. Here it removed a few dots on walls and made thin round metal grainy, so leave it out.
