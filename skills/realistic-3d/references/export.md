# GLB export (optional)

Only when the user wants the model in Blender, a website builder, a game engine or an app. Pages and pictures don't need it.

```bash
python3 scripts/export_glb.py SITE model.glb --unit 0.01 --web --lite 0.3
```
- `--unit`: metres per unit in `model.js` (.01 for centimetres), so it arrives at its real size.
- `model.glb`: opens anywhere, usually 5 to 20 MB. `model-web.glb`: about a tenth of that (Draco, WebP) for pages and apps; the loader needs Draco support. `model-lite.glb`: fewer triangles, for phones and far views.
- The script runs the official validator. It should report 0 errors.
- The page must set `window.model` (the template does). For a download button: `import { download } from './kit/export.js'`.

**The model's structure comes along.** Groups stay groups with the same origin, so a door keeps its handle and still turns on its hinge. Parts are called after their `name` or `userData.label`; the rest get a plain description such as `metal tube` or `glass`. The script says how many groups have neither: label those before you hand the file over, because the user will look for "left wheel" and not for "group.014". Export from a page that doesn't call `joinStill`, which melts still parts together. `-web`, `-lite` and `-game` also join parts to stay light, so give people who want to edit or animate the plain file.

**Changes on the way out.** Projected textures turn into normal UVs with hard joins between sides, which you only see on coarse patterns up close. Wear, light through leaves and wax, baked light and the studio's lights stay behind, so the model looks as good as the lighting where it lands: suggest an HDRI and one soft key light.

**Look at it before sending.** Load the GLB in a second site (a `model.js` whose `build()` awaits `GLTFLoader`) and photograph it next to the original. Check `--lite` closely: bodies with many cut holes can crack when simplified. Use a higher ratio or leave it out.

To swap in the light version at a distance, use `THREE.LOD` with the web file first and the lite file from about ten times the object's size.
