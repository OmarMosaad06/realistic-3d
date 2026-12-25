# Light and camera

## Pick the rig by material, not by mood
| Mostly | Rig | Background |
|---|---|---|
| Mixed product, plastic, painted; also when you can't decide | `studio` | Mid tone, a step darker than the subject's light side |
| Metal, glass, gloss paint | `glossy` | Dark, so bright strips draw the outline |
| Cloth, wood, ceramic, food, plants | `window` | Warm or muted, from the subject's own palette |
| Outdoor things, vehicles, buildings | `sun` | Sky or ground tone |
| Lamps, screens, drama | `night` | Deep colour, never pure black |

Tune by copying a rig object and passing it to `setRig`. In order of effect:
0. **Turn the rig with the camera.** `studio.light(18)` swings every light and reflection; `studio.light(18, -15)` also lowers the main light by 15°. If people should play with the light, give them two sliders that call this. Set it once for the hero angle, about half of the camera's `az`; otherwise the visible side sits in shade.
1. **Key angle** (`key.az`). 40 to 65° to one side shows form. Near 0 is a passport photo; past 90 is a silhouette.
2. **Key to dome ratio.** 2:1 friendly, 4:1 serious, 8:1 dramatic. If it looks flat, lower the dome before raising the key.
3. **Softbox size** (`key.size`, 1 to 6). Large and close is soft. Small is hard and shows texture. At .8 or less the light counts as a small hard sun with crisp shadow edges, as cartoons need.
4. **Cards.** Each one is a visible reflection. The studio places them a few steps from the subject, so a band of light sweeps over a flat panel as it turns. If a whole flat side still goes pale and its lettering fades, lower that paint's `clearcoat` to about .6 before you touch the light. Long vertical cards draw clean lines down bottles and car sides. A camera above the subject makes upright walls mirror things *below* the horizon, so keep side cards tall and low. Move a card until its reflection follows the form; a reflection that cuts across the shape looks like a stripe.
5. **Rim.** A cool card behind and to one side lifts dark subjects off dark grounds.

Light the material that is hardest first, usually the metal or the glass, then check the rest still work. Use the fewest lights that do the job.

## How the shadows are made
The softbox and the sky each become 64 small lights with a small shadow map. Every point of the model looks at all of them once and keeps the answer; `light.js` first adds points where a shadow crosses a large face. Four habits keep deep shade clean, and they hold for any light you bake yourself: a point speaks for a **small area**, not one spot; points **buried** in another part are left out; neighbours are **averaged**; and shadows on the ground are blurred more the further they fall. Dots mean one of these is missing. `mesh.castShadow` and `mesh.receiveShadow` work as usual.

## Backdrop
The backdrop's colour also lights the subject from below and shows in every reflection, so choose it early. Start light and clean (`#efece6` to `#c9c3b9`) and go dark only for glass, chrome or drama. A soft gradient (`setBackground(inner, outer)`) with the subject's shadow on it is enough for most products. Take the colour from the subject or its opposite. Subject and ground should differ clearly in the greyscale check. Real floors (wood, stone, cloth) help food, furniture and craft: add a large `box` with a `surface`.

## Camera
- **Lens** (`lens` in mm): 85 to 135 for products and portraits, 50 for vehicles and furniture, 24 to 35 inside rooms. Wide lenses make objects look like toys.
- **Isometric** (`iso: true`): diagrams, game-style rooms, icons. No perspective, so nothing looks heroic.
- **Height**: small things from 15 to 35° above; people, cars and buildings from their own eye level, 3 to 10°.
- **Three-quarter** (`az` 25 to 40) shows the most form; dead front suits symmetry and posters.
- **Fill** .78 to .86 for a hero: the subject should own the frame. `view()` centres it as seen. For close-ups give a `target` and `fill` 2 to 4. Nothing important should be cut by the edge of a hero shot.
- **Composition**: judge it with `look.py --guides`. Centred is right for symmetry and catalogues. Otherwise put the subject on a third with `at: [.36, .5]` and leave the empty side where it faces, or where words will go. One focal point: the sharpest, brightest, most contrasting spot. For scenes, something near, the subject, something far.
- **f-stop**: set `unit` (metres per unit) in `new Studio`, then `studio.fstop(8, [x, y, z])`. f/8 to f/16 keeps a product sharp, f/2.8 isolates a detail. Blur needs many pictures, so it only appears at rest: use it for stills and films, and leave it off on pages people turn.
- **Depth of field by hand**: `studio.aperture = .02` to `.06`, `studio.focus = new Vector3(...)` on the nearest interesting detail. Small objects have shallow focus; large ones don't, and blur makes them look like models.
- Check verticals: if walls or bottles lean, raise the target or use a longer lens.

## Finish
`studio.finish('product')`. Leave it at `none` for catalogue and interface pictures, `product` for hero shots, `room` for interiors, `film` or `moody` for ads. They grade contrast and colour and add a little bloom, vignette and grain. If someone can name the effect, halve it. Nothing here rescues bad light: fix that first. Lens fringing is left out on purpose, since it reads as a cheap lens.

## Exposure
Aim for highlights just under white and a few true darks. `look.py` reports clipped white (keep under 1%) and tonal range (150 or more for a hero shot). Change `exposure` last.
