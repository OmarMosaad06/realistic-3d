# Modelling

## Choosing a tool by how the real thing is made
| Made by | Examples | Use |
|---|---|---|
| Turning, casting round | Cups, wheels, knobs, bottles, lamps | `turned` with a profile; give corners their own radius as a third number |
| Moulding a box | Electronics, appliances, furniture | `box`, or `plate` for a rounded outline |
| Cutting sheet | Brackets, panels, signs, gears | `plate` with `holes` |
| Bending tube or wire | Frames, handles, cables, stems | `sweep` |
| Bending a strap | Headbands, belts, watch straps, bag handles | `sweep` with `flat`, `up` and `square` |
| Padding a ring | Ear pads, steering wheels, tyres | closed `sweep` with `square` 2.5; put `stitches` on the crown, just proud of the surface |
| Shaped shell with openings | Vans, cars, helmets, casings, kettles | `skin`: windows, two-tone paint, seals and lettering all follow one surface |
| Changing section | Shoes, tool grips, hulls, bottles that aren't round | `loft` with 8 to 20 `ringOf` sections |
| Stuffing, baking, eroding | Ear pads, bread, rocks, toys | `soft` |
| Sewing | Seats, mattresses, pillows, car seats, bags, straps with padding | `cushion` with `cord`, `piping` round covered frames |
| Draping | Throws, duvets, towels, tablecloths, covers | `drape`: one piece of cloth that follows what it lies on |
| Drilling, milling, moulding gaps | Speaker holes, ports, recessed displays, panel lines | `cut(body, [cutter(...)])` from `detail.js`, before adding parts. Give `inside` a darker material |
| Fracturing, eroding, growing | Rock, bark, bread, ground | `displace(soft(...), (p) => fbm(...), {detail})` moves the real surface, so the outline changes too |
| Repeating | Keys, bolts, tiles, leaves, grille holes | `many`, `along` |

## How parts hold together
Write the assembly list first, then choose the join. Every join is something you can see:

| Join | Build it as |
|---|---|
| Glued, moulded, welded | Sink one part 1 to 2 mm into the other; add a small fillet or bead where a weld would be |
| Screwed or riveted | Overlap the parts, `screw` heads or pins on top |
| Hinged (door, lid, laptop) | A barrel or knuckles on one edge that touch both halves; a gap on the other three edges |
| Sliding (drawer, window) | A rail or channel, with the moving part inside it |
| Clamped or strapped | The strap wraps past the edge of what it holds and ends inside or behind it |
| Standing on something | Feet or a base that touch the floor, with the contact shadow |
| Set in (lamp, screen, glass, badge) | A rim or seal that covers the cut edge; the part sits behind or inside that rim |

- **A curved surface isn't an ellipse or a flat plane.** Place parts with the same formula that made the surface, or they hang in the air at one end. `check.py` gives the distance.
- **Doors and lids**: outline as a closed `seam`, hinge on one edge, handle near the opposite edge, trim and mouldings broken at the gap, and the corner cut round anything in the way, such as a wheel arch.
- **Offsets**: when two faces must lie close, keep them apart by at least 0.1% of the model's size. Only thin printed layers use `polygonOffset`, which `decal` sets for you.
- **Clearance**: plan each side as a map of zones before adding details. Fixed things first (gaps, hinges, handles, windows, vents, lamps), then lettering in what is left, then small extras. Leave at least a stroke's width around letters and a handle's width around handles. Your own lettering needs `mesh.userData.ink2d = inkOf(canvas)` so that `check.py` can protect it; `decal` and `nameplate` do it themselves.
- **Inside counts** when there's glass or an open lid: floor, seat bases, panel ends, the back of the front.

## Turning a block-out into an object
- **Thickness.** Cups have walls, shades have rims, panels have an edge you can see. Draw profiles down the outside, over a rounded lip, and back down the inside.
- **Seams.** Two mouldings meet in a groove 0.3 to 1 mm wide. Fake it with a thin dark inset ring or a gap between two parts. A shut line does more for realism than another thousand triangles.
- **Joints.** Show the hinge, screw, bracket or weld. Things that just intersect look wrong even to people who can't say why.
- **Edges.** Radius of about 2 to 5% of a part's smallest side; machined metal less, moulded plastic more, wood in between. Where two radii meet, keep them related.
- **Flat isn't flat.** Give large panels a slight crown (a millimetre or two in the middle) so reflections curve.
- **Weight.** Feet, rubber pads, a slight sink into cloth or sand.
- **Plates and engraving.** Match the label to how it is made:

  | Real thing | Use |
  |---|---|
  | Brass maker's plate, engraved and filled | `nameplate(g, 5, .86, draw, { bend: 7.9 })` |
  | Enamel badge, raised metal letters | `nameplate(..., { raised: true, letters: 'metal', field: '#17585c', round: h / 2, pins: false })` |
  | Pressed number plate | `nameplate(..., { raised: true, metal: 0, color: '#17191b', pins: false })` |
  | Logo cut or moulded into the body | `decal(..., { relief: -depth })`, or `+` to stand out |
  | Paper label | `decal` on a thin `box` or `plate`, so it has an edge |
  | Painted or printed straight on | plain `decal` |

  In `nameplate`, `draw` paints only the letters, never a background. Thick strokes survive relief; thin ones break up, so use a semi-bold or bold font, and keep `relief` under a fifth of the stroke width. Give the plate a flat or evenly curved spot to sit on, clear of rounded edges. Then photograph it close up: you should see its edge, a bright line on the rim, and shade inside the letters.
- **Print.** Labels, icons, ticks and numbers with `decal` (`bend: radius` wraps it around bottles and mugs). Use invented names, never real brands.

## Soft things
Upholstery looks fake when it is a pile of rounded lumps. Build it the way it is made: a **covered frame** (`box` with a radius, `piping` round the faces you see), then **loose cushions** (`cushion`) that touch each other and rest on it, then **cloth laid over** (`drape`).
- Cushions that sit side by side nearly touch: a gap of 1 to 2% of their width. A wide gap shows the frame behind and looks unfinished.
- What leans has something to lean on. Pillows and back cushions tilt 10 to 25 degrees against the part behind them.
- A throw, duvet or towel is one piece, never a slab on top and another in front. Layers on top of each other need room: put each one higher than the thickness and waves of the one below.
- Keep leaves, arms and corners out of the upholstery; `check.py` doesn't measure that.

## By subject
- **Products**: body, then parting line, ports, buttons with a gap around each, feet, label. Repeat one radius across the design.
- **Vehicles**: get the wheels right first (diameter about 0.45 to 0.5 of body height, set slightly in from the arch). Draw dark shut lines, build the body with `skin` and cover every cut edge with a `line` seal, put real `glass()` a few millimetres inside its frame with seats, wheel and dashboard behind it, and give lamps depth: housing, reflector, lens.
- **Furniture**: true joinery sizes (table top 25 to 40 mm, seat height 450 mm). Legs taper and splay 3 to 7°.
- **Rooms**: skirting, window reveals, curtain folds, switch plates. Leave the camera side open, or let walls slide away (`baking.md`, **Pieces that move away**). Bake the light.
- **Food**: uneven shapes, moist highlights (`clearcoat` .3 to .6), crumbs, a plate edge cropped by the frame. Use the `window` rig.
- **Plants**: `plant()` gives young upright leaves inside and older arching ones outside, each on a stem, no two alike. `shape` is `lance`, `oval`, `heart` or `blade`. Visible crumbly soil just below a pot with a lip.
- **Machines**: `greeble` for busy panels, but keep it away from the focal point and leave calm areas. Work out what drives what, then animate it correctly. Mix cast, machined and rubber surfaces.
- **Characters**: stylise. Clear silhouette, big simple shapes, cloth thickness, eyes with a separate glossy surface. Real faces need a sculpted or scanned model.
- **Landscape**: large forms, then noise at three scales, then scattered rocks and plants that follow slope and water. Haze with distance.
- **Buildings**: floor-to-floor 3 m, doors 2.1 m, windows set back 100 to 200 mm so they cast shade.

## Things that go wrong
- `turned` profiles need not be in any special order; it fixes inside-out surfaces. Raw `LatheGeometry` doesn't, and renders black.
- Coplanar faces flicker. Offset by at least 0.5 mm, or overlap parts properly.
- Cloth laid over cloth pokes through where both bulge: give the top layer the same bulge and lift it.
- Bends need rings: 24 or more sides on small tubes, 64 on anything that fills the frame.
- After custom geometry, call `crease(geometry, degrees)`: smooth curves, crisp corners.
