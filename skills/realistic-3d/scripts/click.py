#!/usr/bin/env python3
"""Tries a finished page the way a person does: waits, drags, lets go, clicks. Says what each step changed.
   python3 click.py SITE [--page index.html] [--on NAME] [--wait 4]
It also finds two faults that a still can't show: a model that changes colour as a whole when it is clicked, and light that is
worked out again in every picture while only a wheel or a knob turns.
--on NAME clicks the middle of that object (mesh.name or group.name); without it, the middle of the model.
--wait: seconds to watch after each click. Movement runs at full speed but isn't drawn; only the pictures that are compared are.
So it judges what changes, not how smooth it is.
The page must set window.studio, window.model and window.ready, as the template does. Exit code 1 when something is wrong.
Needs playwright with Chromium, numpy and opencv-python-headless. three.js comes from npm into ~/.cache."""
import argparse, asyncio, base64, functools, http.server, os, re, shutil, subprocess, sys, threading, cv2, numpy as np
from playwright.async_api import async_playwright
ap = argparse.ArgumentParser(); ap.add_argument('site'); ap.add_argument('--page', default='index.html'); ap.add_argument('--on'); ap.add_argument('--wait', type=float, default=4); a = ap.parse_args()
if os.path.isfile(a.site + '/kit/materials.js'): subprocess.run([sys.executable, os.path.dirname(os.path.abspath(__file__)) + '/textures.py', a.site + '/tex'], stdout=subprocess.DEVNULL)   # only the kinds that are missing
class Q(http.server.SimpleHTTPRequestHandler):
    extensions_map = {**http.server.SimpleHTTPRequestHandler.extensions_map, '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json'}
    def log_message(s, *x): pass
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Q, directory=a.site)); threading.Thread(target=srv.serve_forever, daemon=True).start()
async def from_npm(r):
    m = re.search(r'/((?:@[\w.-]+/)?[\w.-]+)@([\d.]+)/([^?]+)', r.request.url)
    if not m: return await r.abort()
    name, ver, path = m.groups(); d = os.path.expanduser(f'~/.cache/realistic-3d/{name.replace("/", "_")}-{ver}')
    if not os.path.isdir(d + '/package'):
        os.makedirs(d, exist_ok=True); t = subprocess.run([shutil.which('npm') or 'npm', 'pack', f'{name}@{ver}', '--silent'], cwd=d, capture_output=True, text=True).stdout.split()
        if not t: return await r.abort()
        subprocess.run(['tar', 'xzf', t[-1]], cwd=d)
    f = f'{d}/package/{path}'; await (r.fulfill(path=f, content_type='text/javascript') if os.path.isfile(f) else r.abort())
# Everything a person could see change, per object. The camera is kept apart.
STATE = '''() => { const f = x => +x.toFixed(3), out = {}; let i = 0; model.traverse(o => { const m = [o.material].flat()[0]; out[(o.name || o.type) + '#' + i++] = [o.visible, ...o.position.toArray().map(f), ...o.quaternion.toArray().map(f), ...o.scale.toArray().map(f), m ? f(m.opacity) : 1, m?.color?.getHexString() ?? '', m?.emissive ? f(m.emissiveIntensity) + m.emissive.getHexString() : '']; }); return { parts: out, cam: studio.camera.position.toArray().map(f), text: document.body.innerText }; }'''
def changed(x, y): return [k for k in y['parts'] if x['parts'].get(k) != y['parts'][k]]
# BLIND: the page goes on, without drawing or lighting. SEE: everything is drawn again, with the full light.
BLIND = '''() => { const s = studio; window.bakes = 0; s.live = function () { this.n = 0; this.stage = 'quiet'; this.calm = 0; this.mark(); }; s.soft.update = s.soft.quick = function () { window.bakes++; this.ready = false; this.few = 0; }; s.paint = s.keep = s.present = () => {}; }'''
SEE = '''() => { const s = studio; for (const k of ['live', 'paint', 'keep', 'present']) delete s[k]; delete s.soft.update; delete s.soft.quick; s.lively = false; s.soft.update(); s.paint(); s.n = 0; s.stage = 'live'; }'''
def picture(d): return cv2.imdecode(np.frombuffer(base64.b64decode(d.split(',')[1]), np.uint8), 1).astype(int)
EMPTY = '''() => { studio.paused = true; model.visible = false; const r = studio.renderer; r.setRenderTarget(null); r.render(studio.scene, studio.camera); const d = studio.canvas.toDataURL(); model.visible = true; studio.paused = false; studio.wake(false); return d; }'''
def names(l): return ', '.join(l[:6]) + (f' and {len(l) - 6} more' if len(l) > 6 else '')
async def main():
    wrong = []
    async with async_playwright() as p:
        b = await p.chromium.launch(args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']); pg = await b.new_page(viewport=dict(width=420, height=300)); pg.set_default_timeout(300000)
        pg.on('pageerror', lambda e: wrong.append('ERROR ' + str(e)[:300])); await pg.route(re.compile(r'https?://(cdn\.jsdelivr\.net|unpkg\.com)/.*'), from_npm)
        await pg.goto(f'http://127.0.0.1:{srv.server_port}/{a.page}')
        try: await pg.wait_for_function('window.ready === true', timeout=240000)
        except Exception: print('The page never set window.ready.', *wrong, sep='\n'); sys.exit(1)
        async def quiet():      # until nothing moves any more, 20 seconds at most
            s = await pg.evaluate(STATE)
            for _ in range(20):
                await pg.wait_for_timeout(1000); n = await pg.evaluate(STATE)
                if n == s: break
                s = n
            await pg.evaluate('''async () => { for (let i = 0; i < 90 && studio.stage && studio.stage !== 'done'; i++) await new Promise(r => setTimeout(r, 500)); }''')      # a slow device needs a while to come to rest
            s = await pg.evaluate(STATE)
            return s
        async def look():       # the page as it is now, drawn once
            await pg.evaluate(SEE); return picture(await pg.evaluate('(() => { studio.live(); const d = studio.canvas.toDataURL(); studio.wake(false); return d; })()'))
        await pg.evaluate(BLIND); s0 = await quiet(); await pg.mouse.move(210, 150); await pg.mouse.down(); await pg.mouse.move(290, 165, steps=4); await pg.mouse.up(); await pg.mouse.move(2, 2); s1 = await quiet()
        if s0['cam'] == s1['cam']: wrong.append('Dragging does not turn the view.')
        moved = changed(s0, s1); print('drag: view', 'turned' if s0['cam'] != s1['cam'] else 'did NOT turn', '| model changed:', names(moved) or 'nothing')
        if moved: print('  A drag should only turn the view, unless the model moves by itself.')
        await pg.evaluate(SEE); await quiet(); a1 = await pg.evaluate('studio.canvas.toDataURL()'); await pg.wait_for_timeout(2500); same = a1 == await pg.evaluate('studio.canvas.toDataURL()'); print('after letting go: picture', 'stays the same' if same else 'still changes')
        if not same and not moved: wrong.append('The picture keeps changing after letting go.')
        spot = await pg.evaluate('''name => { const o = name ? model.getObjectByName(name) : model; if (!o) return null; const V = studio.camera.position.constructor, v = new V(), lo = new V(1e9, 1e9, 1e9), hi = new V(-1e9, -1e9, -1e9); o.updateWorldMatrix(true, true); o.traverse(m => { if (!m.isMesh) return; const q = m.geometry.attributes.position; for (let i = 0; i < q.count; i += Math.max(1, q.count >> 8)) { v.fromBufferAttribute(q, i).applyMatrix4(m.matrixWorld); lo.min(v); hi.max(v); } }); lo.add(hi).multiplyScalar(.5).project(studio.camera); const r = studio.canvas.getBoundingClientRect(); return [r.left + (lo.x + 1) / 2 * r.width, r.top + (1 - lo.y) / 2 * r.height]; }''', a.on)
        if not spot: print(f'No object is named {a.on}.'); sys.exit(1)
        rest = picture(await pg.evaluate('studio.canvas.toDataURL()')); solid = np.abs(rest - picture(await pg.evaluate(EMPTY))).max(2) > 12; await pg.evaluate(BLIND); await quiet()
        for n in ('first', 'second'):
            x = await pg.evaluate(STATE); await pg.evaluate('window.bakes = 0'); await pg.mouse.move(*spot); await pg.mouse.click(*spot); await pg.wait_for_timeout(int(a.wait * 1000)); baking = await pg.evaluate('window.bakes') > 20; now = await look(); await pg.evaluate(BLIND); y = await pg.evaluate(STATE); await pg.mouse.move(2, 2); c = changed(x, y)
            print(f'{n} click on {a.on or "the model"}:', names(c) or 'nothing changed', '| page text changed' if x['text'] != y['text'] else '')
            d = (now - rest)[solid]; pale = np.median(d, 0) if solid.any() else np.zeros(3)      # what happened to most of the model
            if np.abs(pale).max() > 3 and (np.abs(d).max(1) > 2).mean() > .7: wrong.append(f'After the {n} click the whole model is a different colour ({"paler" if pale.min() > 0 else "darker" if pale.max() < 0 else "tinted"}, by {np.abs(pale).max():.0f} of 255). Unless the click switches a lamp, only what moves may change: look for a glow on the whole model or a see-through layer over it.')
            if baking: print('  The light is worked out again while this moves. Right for lids, doors and arms; a fan, wheel, knob or switch should use spin() or steady().')
            if a.on and not c and x['text'] == y['text']: wrong.append(f'The {n} click does nothing.')
        await b.close()
    print(*(dict.fromkeys(wrong) or ['no problems found']), sep='\n'); sys.exit(bool(wrong))
asyncio.run(main())
