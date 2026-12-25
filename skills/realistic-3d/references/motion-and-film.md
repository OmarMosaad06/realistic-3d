# Motion and film

## Motion
**Two rules come first, for anything that moves or is clicked:**
1. **Only what moves may change.** The rest of the picture keeps exactly its colours, shadows and sharpness, before, during and after. People see at once when the whole model turns paler or darker. The usual causes: a glow on the whole model while the pointer rests on it, a see-through layer in front of it, light that is worked out again for a small part.
2. **Movement must be readable.** You always see the real part travel, start and stop. Never hide a part and show an effect in its place (a disc for fan blades, a streak for a wheel): it looks like fog, and nothing seems to turn. Blur is a soft edge on a solid part.

- Run everything from one `step(dt)` that never reads the clock, so films and tests repeat exactly.
- Ease in and out; let heavy things start slowly and overshoot slightly. Overlap movements by 10 to 20%, since nothing in life starts together.
- `studio.run(dt => { step(dt); return somethingMoved; })`. Return `'camera'` when only the view moves (orbit controls, a turntable made by the camera), true when a part of the model moves, false at rest. `studio.light()` needs nothing extra.
- **One picture, moving or still.** Studios bake the light into the model once and reuse it; only the camera changes. The kit does the same: `run` bakes the light before the first picture, and the picture that rests is simply the last one that moved. So there is nothing to fade and nothing to jump. Keep it that way in your own code: no quick version while turning that is replaced by a nicer one at rest, and no first picture that improves in view. `await studio.run(...)`, then take the loading text away.
- **Does the movement change the light?** A lid, a door, an arm or a drawer moves its shadow: `run` then follows the shade of that part in every frame and leaves the light everywhere else as it was. A fan, a wheel, a knob, a switch or a clock hand looks the same to the light all the time: use `spin()` or `steady()`, and the light isn't touched. That is smoother, and nothing around the part can change.
- **Smoothness comes before polish.** 30 pictures a second is the floor and 60 the aim. `run` picks the quality before anyone sees the model, and only lowers it while the view moves, where nobody notices.
- Saving a large still from a live page: set `studio.paused = true`, render, set it back to false and call `studio.wake()`.
- Turning a model for show? Move the camera, not the model. It looks the same, and the baked light stays untouched.
- Judge movement too, not only stills: turn, let go, turn again. If anything but the view changes, it's a fault.
- Fast spinning parts (fans, wheels, propellers): `spin()`. Two to three turns a second read best; faster only turns to mush.
- Exploded views: move parts along the axis they assemble on, outer parts furthest, with a small delay each.

## Ready-made (`kit/motion.js`)
```js
const turn = turntable(model, { seconds: 12 });                         // turn(t): one full turn, loops without a jump
const ex = explode([{ object: lid, move: [0, 6, 0] }, { object: cup, move: [0, 3, 0], order: 1 }]);  ex(at(t, 1, 3));
const cut = cutaway(studio, model, { axis: [1, 0, 0] });  cut.set(0);   // closed parts only; cut.off() restores
const hov = hover(studio, { door, lamp }, { click: name => toggle(name) });
studio.run(dt => { time += dt; turn(time); hov.step(dt); return true; });
```
- `spring()` for anything a person controls: it has weight and can change its mind halfway. `at()` and `ease` for anything timed.
- Turn a product 10 to 14 seconds a circle. Stop the turntable when someone touches it.
- `hover` shows a hand, and brightens small parts in their own colour until they are clicked. It leaves a part that is most of the model alone. `hov.step(dt)` must run every frame, also at rest.

## A part that spins on a click
```js
import { hover, spin, spring, steady } from './kit/motion.js';
const blades = spin(model.getObjectByName('blades'), { axis: 'z', count: 4 });   // the group's origin is on the axle; count: equal blades or spokes
const knob = steady(model.getObjectByName('knob')), dial = spring(0, 60);         // a switch that follows
window.setSpin = (turns, angle) => blades.set(turns, angle);                      // for look.py: setSpin(2.6, .4)
const hov = hover(studio, { model }, { click: () => { dial.to = blades.toggle() ? 1 : 0; } });
await studio.run(dt => { controls.update(); const a = blades.step(dt), b = dial.step(dt), c = hov.step(dt); if (b) knob.rotation.y = dial.value * 1.9; return a || b || c ? true : moving-- > 0 ? 'camera' : false; });
```
It speeds up, gets a soft smear that grows with speed, coasts, and stops exactly where it began. Don't build your own version.

## A part that opens on a click
```js
import { hover, spring } from './kit/motion.js';
const lid = model.getObjectByName('lid'), open = spring(0, 24);            // the lid group's origin is on the hinge
const pose = window.setOpen = k => { lid.rotation.x = -1.8 * k; };          // on window, so look.py can use it
const hov = hover(studio, { lid }, { click: () => { open.to = 1 - open.to; } });
await studio.run(dt => { controls.update(); const a = open.step(dt), b = hov.step(dt); if (a) pose(open.value); return a || b ? true : moving-- > 0 ? 'camera' : false; });
```
Look at it closed, half open and open, and run `check.py` with `--pose` for the open one. Straps, trim and latches part at the opening; the inside needs its own finish.

## Light that travels (signals, energy, data)
Avoid glowing balls. Draw a thin tube along the path and light only the stretch behind a moving head:
- A core tube, nearly white at the head and coloured behind it; around it a wider, additive tube at 20 to 40% strength that fades towards its edges.
- A tail 15 to 40% of the path long, fading exponentially. Small packets inside it moving with the head.
- Follow a real route: the wire, the pipe, the wall. Where something hides the path, show it at about a third of the strength.
- End with a cause: the lamp comes on, a ring opens, the gauge moves. Constant speed, 0.6 to 1.5 s for a room.

## Film
- Shots of 2 to 6 seconds, one idea each. Camera moves slowly and in one direction: a 10 to 25° orbit, a slow push-in, or a slide. Ease only at the ends.
- Open with the most striking view, not a logo.
- Render frame by frame, never by screen recording: `studio.frame(step, { fps: 30, samples: 16 })`, which also gives real motion blur (use 24 or more samples for fast spins), then draw the canvas into the encoder. 
- In the browser, the `mediabunny` package (`CanvasSource`, `Mp4OutputFormat`) writes MP4 through WebCodecs. From a script, save frames and use ffmpeg.
- Draw captions on a 2D canvas over the frame. Set `ctx.direction = 'rtl'` for Arabic and Hebrew so mixed text keeps its order.
- Offer a version without text for editors, and stills as first frames for AI video tools.
