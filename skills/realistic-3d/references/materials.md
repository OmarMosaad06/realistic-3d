# Materials

A material is recognised by its highlight more than its colour: how wide it is, how sharp, and how it breaks up. Set gloss first, colour second.

| Real material | Call | Rough | Notes |
|---|---|---|---|
| Polished steel, chrome | `metal('#cfd3d6', {rough:.08})` | .05-.15 | Needs dark and bright things to reflect: `glossy` rig |
| Anodised or satin aluminium | `metal('#b9bdc1', {rough:.34})` | .3-.42 | Tint for coloured finishes |
| Brushed steel | `brushed(colour, {grain:'x'})` | .25-.4 | Set `grain` along the brushing. Add `anisotropy: .6` on tubes and cylinders, not on flat plates, which go dull |
| Turned or spun metal | `spun(colour)` | .25-.35 | Knobs, hubs, pans, speaker cones. Rings run around the part's own y axis, so build it upright and turn its group |
| Brass, copper, gold | `metal('#c79a4b')`, `'#c77b52'`, `'#d9a441'` | .18-.35 | Metals carry their colour in the reflection |
| Cast iron | `surface('cast','#24282b',{tile:.3})` | .5-.65 | |
| Moulded plastic, matte | `plastic(colour)` | .4-.55 | |
| Gloss plastic | `glazed(colour)` | .25-.4 + coat | |
| Rubber, silicone | `rubber()` | .75-.9 | Never pure black: `#1b1c1e` |
| Car paint | `carPaint(colour)` | .4 + coat | Metallic: raise `metal` to .6 |
| Glazed ceramic | `glazed(colour)` | .3 + coat | Leave the foot ring unglazed (`surface('cast')`) |
| Leather | `leather(colour,{tile:.2})` | .5-.7 | Add `stitches` |
| Cotton, linen, wool | `fabric(colour,{tile:.5})` | 1 | |
| Velvet, suede | `velvet(colour)` | 1 | Bright at glancing edges |
| Knitwear | `surface('knit',colour,{tile:.4})` | 1 | |
| Oiled wood | `wood(colour,{tile:1.2,grain:'x'})` | .65-.85 | Grain runs along the long side of each piece |
| Varnished wood | `lacquered(colour)` | .5 + coat | |
| Marble, quartz | `surface('stone','#fff',{rough:.2,tile:2})` | .12-.35 | |
| Concrete, plaster | `surface('concrete')`, `surface('plaster')` | .9-1 | |
| Paper, card | `surface('paper',colour)` | .9-1 | |
| Leaves, petals | `leaf(colour)` on `leafGeometry` or `plant` | .3-.45 | Veins and glow from behind are built in. Real leaves are darker than you expect: `#2f5a2c` to `#4f8040` |
| Wax, soap, candle, jade | `wax(colour, {thin:.7})` | .35-.5 | `through` is the colour inside |
| Lampshade, thin cloth or paper with light behind | any `surface` with `through`, `thin` | | |
| Window, thin glass | `glass()` | .03 | Model the thickness of the rim |
| Bottle, lens, liquid | `clearGlass(tint,{thickness})` | .02 | Slower; keep to a few objects, and put something behind it |
| Screen, off | `plain('#07090b', .08)` | .05-.12 | |
| Glowing part | `lit(colour, power)` | | Light its surroundings too |

## Rules of thumb
- `envMapIntensity` on a material does nothing with the studio's shared environment. For stronger reflections raise a card's power, or `ior` up to 2.
- `tile` is the size of one texture repeat in your units. A repeat you can count on a lid or a seat looks cheap: make it larger, or lower `bump`. On a 1:20 model, divide by 20 and then double it, so the pattern still shows.
- Neighbouring parts should differ in roughness by at least .15 or they merge.
- Relief (`bump`) should show only in the highlight's edge. If you notice it in the flat areas, halve it.
- `vary` (0 to 1) is how uneven the gloss is: about .3 for paint and varnish, 1 for cast metal, stone and cloth. Streaky shine on polished wood means it's too high.
- Saturation above about 70% reads as plastic, except on real plastic, paint and flowers.
- Wear is off unless there's a reason; SKILL.md has the rules. When it's on, `under` is what shows through (metal under paint, rust under black enamel, pale wood under stain) and `bare: 1` makes it metallic.
- `smudge` textures give uneven gloss with no visible pattern. That is why even `plain` parts look handled, not printed.

## Making another texture
Add its name to `KINDS` in `scripts/textures.py` and make it there with `save(name, colour, height, relief, gloss)`: colour near white so tints work, gloss centred on 0.5, everything wrapping at the edges (use its `noise`, `blur`, `warp` and `cells`, which already do). If you use photo textures from others, check the licence; CC0 sets are the safe choice.
