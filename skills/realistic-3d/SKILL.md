---
name: "realistic-3d"
description: Build 3D models and scenes in code (three.js) that look professionally made, not computer-made. Realistic by default for products, vehicles, furniture, rooms, food, plants, machines and dioramas, with a cartoon style (flat light, ink outlines) and light, game-ready props exported as GLB for Unity, Unreal, Godot or web games. Use it whenever the user asks for a 3D model, 3D scene, product render, interactive 3D page, 3D animation, 3D mock-up, game asset, game prop, low-poly or cartoon 3D, or says a 3D result looks flat, fake, plasticky, cheap, pixelated or badly lit, even if they don't say "realistic". Includes tested modelling, material, light, light-baking, export and picture-checking tools. Not for parts to print or machine (CAD, STL, STEP), rigged characters, floor plans, or 2D graphics.
---

# Realistic 3D

Code-made 3D usually fails the same way: primitives with razor edges, one flat colour per part, even light from everywhere, no contact with the ground, and an author who never looked at the picture. Realism comes from fixing those five things, more than from polygon count. The kit here fixes most of them by default, so spend your effort on **form** and on **looking**.

**Needs**: Python 3 with `playwright` (and its Chromium), `numpy` and `opencv-python-headless`; Node with npm. Baking rooms also needs `gcc` with OpenMP and the Python package `xatlas` (on Windows: inside WSL). On Windows, type `python` where it says `python3`. Install what's missing (`pip install ...`, `playwright install chromium`). If scripts can't run at all, say so and don't claim that anything was checked. The finished page loads three.js from a CDN, so it needs internet, and a web server or host: it doesn't open by double-clicking. Leave the import map at three.js 0.180: the kit rewrites parts of three's shaders by text, and a newer release (tried: 0.188, December 2026) skips some of those changes with at most a warning.

## Workflow

1. **Know the subject.** Write down its real dimensions, its 5 to 12 main parts, what each is made of, and the one or two features that make it recognisable. If the user gave a photo, study it; otherwise search for how it's built when you aren't sure. Wrong proportions are the only flaw no light or texture can hide.
2. **Plan the assembly.** Before any code, write one line per part: *what holds it, where they touch, how it opens or moves, where its edges and lines end.* "Front door: hinged on the front pillar, two hinges, handle at the back edge, shut line runs all the way round." If you can't say what holds a part, you don't know the object yet; find out. See **Everything is connected** below.
3. **Set up.** Copy `assets/kit/` and `assets/template.html` (as `index.html`) into the site folder. Read what you need in one go: `references/kit-calls.md` always, `references/motion-and-film.md` when anything moves, is clicked or is filmed, `references/baking.md` for a room seen from inside or a scene with several switchable lamps. Then write the model in `SITE/model.js`, exporting `build()`. Name every part that moves and label the other groups (`userData.label`). The scripts make the textures your materials need.
4. **Block out** big shapes at true proportions first. For an unfamiliar or complicated shape, look at them in one grey material and fix the silhouette before adding anything; a simple object doesn't need that extra picture.
5. **Refine form**: rounded edges, seams, thickness, small parts, how things join. See `references/modelling.md`.
6. **Check the build**: `python3 scripts/check.py SITE`. It finds floating parts, flickering faces, unfinished lines, open shells, lettering that is cut or hidden, and specks (nearly buried parts that poke through) in seconds, without drawing. Fix everything it lists, and run it again after every later change to the shapes. It measures contact, not sense, and checks clashes for lettering only: a knob that pokes into a housing, a door without a handle or a strip that hangs below its panel still needs your eye.
7. **Materials**: name the real material of every part and pick it from `references/materials.md`. Then settle the wear level (below).
8. **Light and camera**: choose a rig by what the subject is made of, then an angle. See `references/light-and-camera.md`.
9. **Look, name the flaws, fix them, look again.** This step is where the quality comes from. See **The user is waiting** for how many rounds.
10. **Deliver** what was asked: page, stills, film. See the end of this file.

## How much to build

Build a finished object, not a sketch, unless the user wants something simple or a quick draft. Give it three sizes of detail, all in the first version: big form, medium parts, small details. Most weak models have only the first. The measure is a close-up: at the closest zoom every main part shows how it was made and joined (seam, edge, fastener, stitching, print), and the small parts of the real thing are there (feet, ports, hinges, cables, maker's plate). A room or scene also gets a few things people would have in it, finished as well as the main object. Rich means more true parts, never dirt, glow or ornament; leave some areas calm. Cartoon and game models are simpler; their reference says how far.

## Decide alone, ask rarely

Choose sizes, colours, materials, invented brand, backdrop, light, camera and amount of detail yourself, and name the main choices in a line or two at the end. With no format named, make the interactive page. Ask one question, before you start, only when a wrong guess means building it all again and nothing the user gave settles it: which of several real versions they mean, or the measurements of their own room or product.

## The user is waiting

Test pictures take most of the time, far more than thinking or writing. For one object, plan for this and no more:

1. Write the whole model and the page in one go, then `check.py` (seconds).
2. **One `look.py` with about four views that together show everything**: the hero view, the back, a close-up of the finest details, and the moved or opened pose. List every flaw you see, and fix them all at once.
3. One more `look.py` with only the one or two views that show what you changed. If they're right, stop.
4. `click.py` once, at the end, when something can be clicked.

- If you can hand over the page while you work, do it after the first look, say that you're still checking details, then update the same page. A good first version now beats a perfect one ten minutes later.
- More rounds are for scenes, films and stills for print, or when a fault is still there. Never repeat a picture to feel sure.

## Everything is connected

Think like the person who builds the real thing, not like someone drawing it. A real object has no part that hangs in the air, no line that stops halfway and no side that was left out. People may not find the fault, but they feel that the model is fake. Five rules, with the words modellers use:

1. **No floating geometry.** Every part touches what holds it: sink it in 1 to 2 mm, or build the bracket, stalk, pin or hinge that would carry it. A seat stands on a base, a lamp sits in the body, a dashboard reaches both walls.
2. **Shut lines close.** The gap round a door, hatch, lid or drawer (shut line, panel gap) is a full loop, or ends on another line, an edge or a trim. Draw it with `seam`. The same goes for trim, piping, stitching and painted stripes: they run round the corner or end on something. Anything that opens also gets its hinge side, its handle, and trim that breaks at the gap.
3. **No z-fighting.** Two faces on the same plane flicker as the view turns. Let one part wrap over the other or end inside it; never let both stop at the same place. Lids, straps, frames, stickers, corners where two walls or caps meet, and a wire that carries on inside another wire are the usual culprits. Join the pieces of one cable, pipe or rail in one line: the same place, the same gap between them, on both sides of a floor or wall.
4. **Closed shapes, finished on every side that can ever show.** Lids have ends, shells have thickness, the back and the underside belong to the same object as the front. Hidden now isn't hidden for good: a side counts as seen if any view, or anything that turns, opens, lifts, slides or comes off, can uncover it. The engine under a bonnet, the inside of a case, the bottom of a bottle that tips, the back of a cupboard when the wall goes. Leave a side out only if nothing can ever show it. Look at each moving part open and halfway, and at what it uncovers. Parts move away whole; never squash one flat to hide it.
5. **No clashes.** Two things may not claim the same place (hard clash), and important things keep free space around them (clearance). Before placing details, divide each surface into its panels and mark what is already there: gaps, hinges, handles, vents, windows, lamps, curved edges. Then give every detail a zone of its own. **Lettering and logos sit inside one panel**, a stroke's width clear of everything; when a word doesn't fit, make it smaller, move it, or split the message one line per panel, as sign painters do. **Two sides of an object are two layouts**: a door on one side means a different design there, never a copy of the other side. A part that repeats (marks, rivets, slats) stops where another part covers it: a tip that pokes through the cover looks like a speck of dirt.

Then **be consistent**: what one door has, every door has; what one strap does at its end, every strap does. When you find a fault, or the user points one out, treat it as an example of a kind. Search the whole model, and the other models in the project, for the same kind before you answer.

## Realistic, cartoon or game

Decide this before modelling, because it changes the shapes and not only the colours. **Realistic is the default.** Go cartoon or game only when the user says cartoon, stylised, low-poly, cute, comic, game, Unity, Unreal, Godot, Roblox-like or similar.

- **Cartoon**: `toon.js` in place of `materials.js`, the `toon` rig, bigger and simpler shapes, `outline()` at the end.
- **Game**: either look, built light from the start with `setDetail('game')` as the first line of `build()`, then `export_glb.py --game`.

Read `references/cartoon-and-games.md` for both. Never mix toon and realistic surfaces in one scene.

## Clean, lived-in or worn

**Clean is the default, always.** Realism comes from form, light and gloss, not from dirt. Marks nobody asked for make a new product look cheap, and people notice them before they notice the object.

| Level | Call | Use for |
|---|---|---|
| Clean | nothing, or `setWear('clean')` | Products, ads, shop pages, devices, food, medical, anything new, and whenever nothing is said |
| Lived-in | `setWear('lived')` | Rooms, furniture and tools in everyday use. Barely visible, and only close up |
| Worn | `setWear('worn')` | Vintage, industrial, abandoned or outdoor subjects with a reason to be old, or when the user asks |

- "New", "premium", "product", "ad", "clean" mean Clean. "Old", "vintage", "rusty", "used", "battered" mean Worn. When it could be either, stay Clean.
- Wear needs a cause: edges that rub, handles that are held, dust on top faces. Prefer wearing two or three parts (`{ wear: 1 }` on a handle or rim) to wearing everything.
- If the marks are seen before the object, there are too many. Compare with the clean version and keep the better one.
- Say in one line which level you used, so the user can change it.

## Looking

```bash
python3 scripts/look.py SITE --views views.json --qa --out look.png    # the first look: your views, then form, values, mirrored, thumbnail
python3 scripts/look.py SITE --views changed.json --out again.png      # the second: only what you changed
python3 scripts/look.py SITE --views final.json --stills OUT --size 1600x1000 --samples 64    # clean PNGs to deliver
```

Without `--views` it takes four standard angles, with no close-up and nothing opened. Without a GPU, four pictures at 900x600 take about a minute at the normal 6 samples; 48 samples take many times longer, so keep those for stills you deliver. The light is baked before the first picture, so shadows are the same at every sample count; more samples only clean the edges.

Fix every problem that `check.py` and `look.py` print, or say which one you left and why. Then open the picture; numbers passing doesn't mean it looks right. If the user reports dots, run `look.py --dots`: a picture you see is often made smaller, which hides them. Otherwise don't look for dots; the kit prevents them. Include close-ups: flaws hide at full view. When the viewer can zoom, take one of every main object at the closest zoom, by day and by night if both exist; users go straight for the biggest or softest thing. Ask in this order, because each one hides the next:

1. **Silhouette**: is it unmistakable in the thumbnail and the clay view? If not, go back to form.
2. **Proportion**: would someone who owns one notice something off?
3. **Values**: in greyscale, are there clear lights, mids and darks, and does the subject separate from the backdrop?
4. **Assembly**: point at each part and say what holds it. Follow each line to its end. Look at the back, underneath and inside.
5. **Edges**: does a thin highlight run along them? Do parts meet with a seam, gap or overlap, as real ones do?
6. **Materials**: can you name each material without being told? Do two neighbours differ in gloss as well as colour?
7. **Contact and shadow**: does everything rest on something, with a dark line where it touches? Zoom into the deepest shade (under, behind, inside, where several shadows meet): it must be smooth, without dots, teeth or stains.
8. **Glitches**: black patches, holes, parts poking through, and anything that flickers or twinkles while the view turns. A still can't show flicker, so trust `check.py` and turn the model.

| You see | Usual cause | Fix |
|---|---|---|
| Flat, like clay | Light from everywhere; one gloss value | Lower the dome, larger angle for the key, vary roughness between parts |
| Plastic toy | Same roughness and saturation everywhere | Real material per part; cut saturation by a fifth; add a second material |
| Computer-made edges | No bevel | Kit shapes round by default; raise `r`/`bevel` to about 2 to 5% of the part |
| Text broken by a door gap, hinge or handle | Lettering placed without looking at the panel (clash) | One panel per piece of text; a separate layout for each side |
| Picture fades, sharpens or jumps when turning starts or stops | A second, better picture is swapped in at rest | One picture for both: use `studio.run`, which bakes the light once. Never add a slower "nice" pass for when things are still |
| Label looks like a sticker or a picture | Flat `decal` where a real plate or engraving belongs | `nameplate`, or `decal` with `relief`; `bend` on round surfaces |
| Door, lid or line looks unfinished | Shut line isn't a loop; no hinge or handle | `seam(..., { closed: true })`, then hinge side, handle, trim that breaks at the gap |
| Floating | No contact shade | Sink it 1 to 2 mm; check it touches; `studio.fit(model)` after building |
| Black part | Surface faces inwards, or metal with nothing to reflect | Use `turned`/`loft` (they correct this); use the `glossy` rig |
| Drab | Dark, brownish backdrop | Light, clean backdrop, or a clear colour that contrasts with the subject |

Anything else that looks wrong: `references/troubleshooting.md`.

## The kit

`references/kit-calls.md` lists every call with its options, so you needn't open the kit files. Never guess a name or an option: a wrong option is ignored without an error.

| File | For |
|---|---|
| `shapes.js` | Boxes, turned parts, tubes, cut sheet, lofts, bodies with openings, cushions, plants, nameplates and labels |
| `detail.js` | Real cuts and holes, shut lines, grilles, screws, rough natural surfaces |
| `materials.js` | Metal, paint, plastic, wood, cloth, leather, glass, ceramic, leaves, wax |
| `studio.js`, `light.js` | Light, backdrop, camera, stills, film frames. `light.js` works by itself |
| `motion.js` | Fans and wheels that spin, springs, timing, hover and tap, exploded view, cutaway |
| `toon.js`, `export.js`, `baked.js` | Cartoon look, GLB, rooms with baked lamps. Only when needed |

Rigs: `studio` `glossy` `window` `sun` `night` `toon`.

## Habits that matter

- **One unit, real sizes.** Bevels, texture scale and shadows all depend on it.
- **Small irregularity.** Nudge angles by a degree or two, vary colour by a few percent between copies, let cloth sag. Keep it below what a viewer would notice as damage.
- **Three materials beat one.** Contrast in gloss reads as quality.
- **Print sells it.** Lettering, badges, dials, size marks and maker's plates in an invented brand add more realism per minute than anything else. Give each one hierarchy: name large, details small.
- **Labels are objects, not pictures.** Before adding any lettering, decide how a factory would have made it: engraved, cast, pressed, inlaid, printed or painted. Only ink and paint may be flat. A plate, badge or number plate is a separate part with thickness, a rounded edge, a rim, pins, and letters that are cut in or stand up: use `nameplate`. A logo cut into the body itself is `decal` with `relief`. Never paint a gradient to fake metal. A label on a round surface bends with it.
- **Colour restraint.** One or two real colours plus neutrals. Base colours stay between about 5% and 85% brightness; nothing real is pure black or white.
- **Fix clear faults together, tune one thing at a time.** When you adjust light or gloss, change one value per picture, or you won't know what helped.
- **Say what is weak.** Faces, hands and animals built from code look like figurines. Offer a stylised version or ask for a scanned or sculpted model instead of promising realism.

## Delivering

- **Interactive page**: `index.html`, `model.js`, only the `tex/` files in use (`look.py` lists them), and `kit/` without `check.js` (`check.py` brings its own) and, unless the scene is baked, without `baked.js`. `await studio.run(...)` before you take the loading text away. Call `studio.wake()` whenever something changes. Then `python3 scripts/click.py SITE --on NAME`: it drags, lets go and clicks the named part, and says what each step changed. **Only what moves may change**: it reports a model that turns paler or darker as a whole.
- **Smooth on every device**: 30 pictures a second is the floor, 60 the aim. The viewer times itself before it shows anything and picks a quality once; if the device gets busy, it lowers it only while the view moves. With several viewers on one page, set `studio.share` to their number.
- **Still**: `look.py --stills`; inside a page, `studio.resize(w, h, 1); studio.still(64)`, then `canvas.toBlob`.
- **GLB, only if asked** (Blender, a website builder, a game engine, an app): `python3 scripts/export_glb.py SITE OUT.glb --unit 0.01 --web`. See `references/export.md`.
- **Phones**: under 300,000 triangles and 150 draw calls; `joinStill(model)` from `shapes.js` in the page joins still parts, `many` handles copies. The light uses fewer, smaller shadow maps there by itself.
- Tell the user plainly what you checked and what you couldn't, such as speed on their device.

## Credits
Made by Omar Mosaad. Written from scratch, with working habits learned from public skills: RobLe3/cc-blender-skill (block out first, a visual check at every stage), EL4CTEO/blender-skills (render and inspect headlessly) and cloudai-x/threejs-skills (three.js pitfalls), all three MIT-licensed, and gamedev-skills/awesome-gamedev-agent-skills (Apache 2.0). The kit runs on three.js 0.180 (MIT). The light baker fetches the xatlas unwrapping library (MIT).

Free to use, change and share, not to sell: see `LICENSE`.
