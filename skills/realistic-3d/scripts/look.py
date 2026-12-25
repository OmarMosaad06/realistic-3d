#!/usr/bin/env python3
"""Photographs a 3D page so you can judge it, and reports what numbers can catch.
   python3 look.py SITE_DIR [--page index.html] [--views views.json] [--out look.png] [--size 900x600] [--samples 6] [--qa] [--dots] [--stills DIR] [--three DIR]
The page must set window.ready = true and window.studio = a Studio (assets/kit/studio.js).
views.json: [{"name":"front","az":30,"el":18,"fill":0.7,"target":[0,1,0],"js":"optional code to run first"}]
A view may also have "light" (turn of the rig), "aperture" or "fstop" with "focus":[x,y,z],
"lens" (mm), "iso", "at":[x,y], "finish" (none, product, film, room, moody), "samples" and "size" ("1600x1000").
--stills DIR also saves every view as a clean PNG named after it, for delivery. --three DIR uses a local three.js package.
--guides draws thirds and centre lines, to judge composition.
--dots counts loose bright and dark pixels in each view and draws the worst enlarged. Rooms with baked lamps get this by themselves.
--qa adds, for the first view: clay (form only), greyscale (values), mirrored and thumbnail versions.
Missing textures are made first. No GPU is needed. three.js comes from npm into ~/.cache, so a blocked CDN doesn't matter.
Needs playwright with Chromium, numpy and opencv-python-headless."""
import argparse, asyncio, base64, functools, http.server, json, os, re, shutil, subprocess, sys, threading, cv2, numpy as np
from playwright.async_api import async_playwright
ap = argparse.ArgumentParser(); ap.add_argument('site'); ap.add_argument('--page', default='index.html'); ap.add_argument('--views'); ap.add_argument('--out', default='look.png'); ap.add_argument('--size', default='900x600'); ap.add_argument('--samples', type=int, default=6); ap.add_argument('--qa', action='store_true'); ap.add_argument('--dots', action='store_true'); ap.add_argument('--stills'); ap.add_argument('--guides', action='store_true'); ap.add_argument('--three'); a = ap.parse_args()
if os.path.isfile(a.site + '/kit/materials.js'): subprocess.run([sys.executable, os.path.dirname(os.path.abspath(__file__)) + '/textures.py', a.site + '/tex'], stdout=subprocess.DEVNULL)   # only the kinds that are missing
W, H = map(int, a.size.split('x')); views = json.load(open(a.views, encoding='utf-8')) if a.views else [dict(name='three-quarter', az=32, el=16), dict(name='front', az=0, el=6), dict(name='back', az=205, el=18), dict(name='above', az=-28, el=52)]
class Q(http.server.SimpleHTTPRequestHandler):
    extensions_map = {**http.server.SimpleHTTPRequestHandler.extensions_map, '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json'}
    def log_message(s, *x): pass
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Q, directory=a.site)); threading.Thread(target=srv.serve_forever, daemon=True).start()
problems = []
def package(url):
    """https://cdn.../npm/name@1.2.3/path -> the same file from the npm package, cached."""
    m = re.search(r'/((?:@[\w.-]+/)?[\w.-]+)@([\d.]+)/([^?]+)', url)
    if not m: return None
    name, ver, path = m.groups()
    if a.three and name == 'three': return f'{a.three}/{path}'
    d = os.path.expanduser(f'~/.cache/realistic-3d/{name.replace("/", "_")}-{ver}')
    if not os.path.isdir(d + '/package'):
        os.makedirs(d, exist_ok=True); t = subprocess.run([shutil.which('npm') or 'npm', 'pack', f'{name}@{ver}', '--silent'], cwd=d, capture_output=True, text=True).stdout.split()
        if not t: return None
        subprocess.run(['tar', 'xzf', t[-1]], cwd=d)
    f = f'{d}/package/{path}'; return f if os.path.isfile(f) else None
async def from_npm(r):
    f = package(r.request.url)
    await (r.fulfill(path=f, content_type='text/javascript') if f else r.continue_())

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'])
        pg = await b.new_page(viewport=dict(width=W, height=H)); pg.set_default_timeout(400000)
        pg.on('pageerror', lambda e: problems.append('ERROR ' + str(e)[:400])); pg.on('console', lambda m: problems.append(m.type + ' ' + m.text[:400]) if m.type in ('error', 'warning') and 'GPU stall' not in m.text and 'GL Driver' not in m.text else None)
        await pg.route(re.compile(r'https?://(cdn\.jsdelivr\.net|unpkg\.com)/.*'), from_npm)
        pg.on('response', lambda r: r.status == 404 and '/tex/' in r.url and problems.append('Missing texture ' + r.url.split('/')[-1] + ': the surface has no pattern or relief. python3 textures.py SITE/tex --all makes every kind.'))
        used = set(); pg.on('request', lambda r: '/tex/' in r.url and used.add(r.url.split('/')[-1].split('?')[0]))
        await pg.goto(f'http://127.0.0.1:{srv.server_port}/{a.page}?look')
        try: await pg.wait_for_function('window.ready === true', timeout=90000)
        except Exception: print('The page never set window.ready.', *problems, sep='\n'); raise SystemExit(1)
        shots = []
        async def shoot(name, v, n=None):
            n = n or v.get('samples', a.samples); w, h = map(int, v['size'].split('x')) if 'size' in v else (W, H)
            d = await pg.evaluate('''async ([v,W,H,n]) => { const s = window.studio; if (v.js) await eval('(async()=>{' + v.js + '})()'); s.controls && (s.controls.enabled = false); s.resize(W, H, 1); if (v.light !== undefined) s.light(v.light); if (['az', 'iso', 'lens', 'at', 'fill', 'target'].some(k => v[k] !== undefined)) s.view(v); s.aperture = v.aperture ?? s.aperture; if (v.fstop !== undefined) s.fstop(v.fstop, v.focus); if (v.finish) s.finish(v.finish); s.still(n); return s.canvas.toDataURL('image/png').split(',')[1]; }''', [v, w, h, n])
            im = cv2.imdecode(np.frombuffer(base64.b64decode(d), np.uint8), 1)
            if a.stills and v in views: os.makedirs(a.stills, exist_ok=True); open(f"{a.stills}/{re.sub(r'[^A-Za-z0-9_-]+', '-', name) or 'view'}.png", 'wb').write(base64.b64decode(d))
            if (w, h) != (W, H): k = min(W / w, H / h); s = cv2.resize(im, (int(w * k), int(h * k)), interpolation=cv2.INTER_AREA); im = np.full((H, W, 3), 24, np.uint8); im[:s.shape[0], :s.shape[1]] = s
            raw = im
            if a.guides:
                im = im.copy()
                for f, col in ((1 / 3, (255, 255, 255)), (.5, (60, 200, 255)), (2 / 3, (255, 255, 255))): cv2.line(im, (int(W * f), 0), (int(W * f), H), col, 1); cv2.line(im, (0, int(H * f)), (W, int(H * f)), col, 1)
            shots.append((name, im)); return raw
        async def specks(name):
            # The one quick picture people see while they turn the model, against the averaged one: single pixels far lighter or darker than anything beside them.
            A, B = [cv2.imdecode(np.frombuffer(base64.b64decode(x.split(',')[1]), np.uint8), 0).astype(np.int16) for x in await pg.evaluate('''() => { const s = window.studio, k = s.look, p = () => s.canvas.toDataURL('image/png'); s.look = null; s.present(); const a = p(); s.draw(); const b = p(); s.look = k; return [a, b]; }''')]
            ring = np.ones((5, 5), np.uint8); light, dark = B > cv2.dilate(A, ring) + 24, B < cv2.erode(A, ring) - 24; bad = (light | dark).astype(np.uint8); n = int(bad.sum())
            if n < 12 or n < bad.size * 1e-4: return
            _, _, st, mid = cv2.connectedComponentsWithStats(cv2.dilate(bad, np.ones((25, 25), np.uint8))); at = [mid[i + 1] for i in np.argsort([-int(bad[y:y + h, x:x + w].sum()) for x, y, w, h, _ in st[1:]])[:6]]
            tile = np.full((H, W, 3), 24, np.uint8); q = min(W // 3, H // 2) - 6; full = cv2.cvtColor(np.clip(B, 0, 255).astype(np.uint8), cv2.COLOR_GRAY2BGR); r = 24
            for i, (x, y) in enumerate(at): x, y = int(np.clip(x, r, B.shape[1] - r)), int(np.clip(y, r, B.shape[0] - r)); tile[(q + 6) * (i // 3):(q + 6) * (i // 3) + q, (q + 6) * (i % 3):(q + 6) * (i % 3) + q] = cv2.resize(full[y - r:y + r, x - r:x + r], (q, q), interpolation=cv2.INTER_NEAREST)
            shots.append((f'{name}: {n} loose dots, enlarged', tile)); problems.append(f"{name}: {int(light.sum())} light and {int(dark.sum())} dark loose dots, worst near " + ', '.join(f'({x:.0f}, {y:.0f})' for x, y in at[:4]) + '. They are drawn enlarged on the sheet; a smaller picture hides them. See "Loose dots" in references/troubleshooting.md.')
        first = None; count = a.dots or await pg.evaluate('(() => { let b = false; studio.scene.traverse(o => { b ||= o.isMesh && o.visible && [o.material].flat().some(m => m?.defines && "BAKED" in m.defines); }); return b; })()')
        for v in views:
            im = await shoot(v.get('name', ''), v); first = im if first is None else first
            if count and not (v.get('aperture') or v.get('fstop')) and v.get('samples', a.samples) >= 4: await specks(v.get('name', ''))
        info = await pg.evaluate('(()=>{let t=0,m=0;studio.draw();studio.scene.traverse(o=>{if(o.isMesh&&o.visible){m++;const g=o.geometry;t+=(g.index?g.index.count:g.attributes.position.count)/3*(o.isInstancedMesh?o.count:1)}});return [Math.round(t),m,studio.renderer.info.render.calls]})()')
        dots = await pg.evaluate('studio.soft.odd().slice(0, 5)')
        if dots: problems.append('Dots in the shading, where one point is much lighter or darker than its neighbours: ' + ', '.join(f"({', '.join(map(str, d['at']))})" for d in dots) + '. Look there for parts that overlap or poke through.')
        if a.qa:
            clay = await shoot('clay: is the form right?', {**views[0], 'js': (views[0].get('js') or '') + ";const T=studio.scene.constructor;window.__c||=(()=>{let q;studio.scene.traverse(o=>{if(!q&&o.isMesh&&o.material.isMeshStandardMaterial)q=o.material});const m=new q.constructor({color:'#b9b4ab',roughness:.6});return m})();studio.scene.traverse(o=>{if(o.isMesh&&o.material.isMeshStandardMaterial&&!o.material.transparent){o.userData.__m=o.material;o.material=window.__c}})"})
            await pg.evaluate('studio.scene.traverse(o=>{if(o.userData.__m){o.material=o.userData.__m;delete o.userData.__m}})')
            g = cv2.cvtColor(first, cv2.COLOR_BGR2GRAY); shots.append(('values: light, mid and dark?', cv2.cvtColor(g, cv2.COLOR_GRAY2BGR))); shots.append(('mirrored: does it lean?', first[:, ::-1])); t = np.full_like(first, 235); s = cv2.resize(first, (W // 6, H // 6), interpolation=cv2.INTER_AREA); t[H // 2 - H // 12:H // 2 - H // 12 + s.shape[0], W // 2 - W // 12:W // 2 - W // 12 + s.shape[1]] = s; shots.append(('thumbnail: still readable?', t))
        await b.close(); cols = 2 if len(shots) > 1 else 1; rows = -(-len(shots) // cols); sheet = np.full((rows * (H + 34), cols * W, 3), 24, np.uint8)
        for i, (n, im) in enumerate(shots): y, x = i // cols * (H + 34), i % cols * W; sheet[y + 34:y + 34 + H, x:x + W] = im; cv2.putText(sheet, n, (x + 12, y + 24), cv2.FONT_HERSHEY_SIMPLEX, .62, (235, 235, 235), 1, cv2.LINE_AA)
        cv2.imwrite(a.out, sheet); L = cv2.cvtColor(first, cv2.COLOR_BGR2GRAY); lo, hi = np.percentile(L, [2, 98]); sat = cv2.cvtColor(first, cv2.COLOR_BGR2HSV)[..., 1].mean() / 255
        print(f'{a.out}: {len(shots)} pictures. {info[0]:,} triangles, {info[1]} meshes, {info[2]} draw calls'); print('tex/ files in use:', ' '.join(sorted(used)) or 'none'); print(f'clipped white {100 * (first.min(2) > 252).mean():.1f}%, black {100 * (L < 4).mean():.1f}%, tonal range {lo:.0f}-{hi:.0f}, mean saturation {sat:.2f}')
        if (first.min(2) > 252).mean() > .02: problems.append('Highlights are burnt out: lower exposure or the key light.')
        if hi - lo < 110: problems.append('Low contrast: the picture will look flat. Darken the fill, or separate subject and backdrop.')
        if (L < 4).mean() > .08: problems.append('Large areas are pure black: check for surfaces facing inwards, or raise the dome light.')
        if info[2] > 400: problems.append('Many draw calls: call joinStill(model) in the page, or use many() for copies.')
        print(*(dict.fromkeys(problems) or ['no problems found by numbers; now look at the picture']), sep='\n')
asyncio.run(main())
