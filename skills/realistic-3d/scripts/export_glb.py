#!/usr/bin/env python3
"""Optional: saves the model as GLB.   python3 export_glb.py SITE_DIR OUT.glb [--unit 0.01] [--size 1024] [--web] [--lite 0.3] [--game]
OUT.glb        plain file that opens anywhere: Blender, website builders, game engines. --unit: metres per unit in model.js.
--web          also OUT-web.glb: much smaller (Draco geometry, WebP pictures) for loading on a page or in an app.
--lite RATIO   also OUT-lite.glb: that share of the triangles, for phones or for showing it far away. Look at it before using it.
--game         also OUT-game.glb: parts joined per material, 512 px pictures, origin at the base, no special compression, so
               Unity, Unreal and Godot read it. Build with setDetail('game') first; this reports whether it's light enough.
Checks every file with the official glTF validator. Needs playwright, node and npm."""
import argparse, asyncio, base64, functools, http.server, json, os, re, shutil, subprocess, sys, threading
from playwright.async_api import async_playwright
ap = argparse.ArgumentParser(); ap.add_argument('site'); ap.add_argument('out'); ap.add_argument('--unit', type=float, default=1); ap.add_argument('--size', type=int, default=1024); ap.add_argument('--web', action='store_true'); ap.add_argument('--lite', type=float); ap.add_argument('--game', action='store_true'); a = ap.parse_args()
if a.game: a.size = min(a.size, 512)
class Q(http.server.SimpleHTTPRequestHandler):
    extensions_map = {**http.server.SimpleHTTPRequestHandler.extensions_map, '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json'}
    def log_message(s, *x): pass
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Q, directory=a.site)); threading.Thread(target=srv.serve_forever, daemon=True).start()
CACHE = os.path.expanduser('~/.cache/realistic-3d')
async def from_npm(r):
    m = re.search(r'/((?:@[\w.-]+/)?[\w.-]+)@([\d.]+)/([^?]+)', r.request.url); f = None
    if m:
        d = f'{CACHE}/{m[1].replace("/", "_")}-{m[2]}'
        if not os.path.isdir(d + '/package'):
            os.makedirs(d, exist_ok=True); t = subprocess.run([shutil.which('npm') or 'npm', 'pack', f'{m[1]}@{m[2]}', '--silent'], cwd=d, capture_output=True, text=True).stdout.split()
            if t: subprocess.run(['tar', 'xzf', t[-1]], cwd=d)
        f = f'{d}/package/{m[3]}'
    await (r.fulfill(path=f, content_type='text/javascript') if f and os.path.isfile(f) else r.continue_())
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']); pg = await b.new_page(viewport=dict(width=400, height=300)); pg.set_default_timeout(400000)
        pg.on('pageerror', lambda e: print('ERROR', str(e)[:300])); await pg.route(re.compile(r'https?://(cdn\.jsdelivr\.net|unpkg\.com)/.*'), from_npm)
        await pg.goto(f'http://127.0.0.1:{srv.server_port}/index.html?look'); await pg.wait_for_function('window.ready === true', timeout=90000)
        d = await pg.evaluate('''async ([unit, size, stand]) => { const { toGLB } = await import(new URL('./kit/export.js', location.href)); if (!window.model) throw Error('The page must set window.model'); const u = new Uint8Array(await toGLB(model, { unit, size, stand })); let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768)); return btoa(s); }''', [a.unit, a.size, a.game]); await b.close(); return base64.b64decode(d)
open(a.out, 'wb').write(asyncio.run(main())); stem = a.out[:-4]; files = [a.out]; tools = f'{CACHE}/gltf-tools'
if not os.path.isdir(tools + '/node_modules/gltf-validator'): os.makedirs(tools, exist_ok=True); subprocess.run([shutil.which('npm') or 'npm', 'install', '--silent', '--no-audit', '--no-fund', '--prefix', tools, '@gltf-transform/cli@4.5.1', 'gltf-validator@2.0.0-dev.3.10'], check=True)
def shrink(out, *o):
    r = subprocess.run([tools + '/node_modules/.bin/gltf-transform' + ('.cmd' if os.name == 'nt' else ''), 'optimize', a.out, out, '--texture-size', str(a.size), *o], capture_output=True, text=True)
    if r.returncode or not os.path.exists(out): print('Could not make', out, (r.stderr or r.stdout)[-400:])
    else: files.append(out)
if a.web: shrink(stem + '-web.glb', '--compress', 'draco', '--texture-compress', 'webp', '--simplify', 'false')
if a.lite: shrink(stem + '-lite.glb', '--compress', 'draco', '--texture-compress', 'webp', '--texture-size', '512', '--simplify', 'true', '--simplify-ratio', str(a.lite), '--simplify-error', '0.002')
if a.game:
    # Ordinary JPEG pictures: every engine reads them, unlike WebP, and they are a fifth of the size of PNG.
    out = stem + '-game.glb'; shrink(out, '--compress', 'false', '--texture-compress', 'false', '--simplify', 'false', '--palette', 'false')
    if out in files: subprocess.run([tools + '/node_modules/.bin/gltf-transform' + ('.cmd' if os.name == 'nt' else ''), 'jpeg', out, out, '--formats', '*', '--quality', '85'], capture_output=True)
JS = "const v=require('gltf-validator'),fs=require('fs');for(const f of process.argv.slice(1))v.validateBytes(new Uint8Array(fs.readFileSync(f))).then(r=>{const i=r.info;console.log(f+': '+(fs.statSync(f).size/1e6).toFixed(2)+' MB, '+i.totalTriangleCount.toLocaleString()+' triangles, '+i.materialCount+' materials, '+r.issues.numErrors+' errors, '+(r.issues.numWarnings-r.issues.messages.filter(m=>/TANGENT_SPACE/.test(m.code)).length)+' warnings');r.issues.messages.filter(m=>m.severity<2&&!/TANGENT_SPACE/.test(m.code)).slice(0,6).forEach(m=>console.log('  ',m.code,m.message,m.pointer))})"
subprocess.run(['node', '-e', JS, *map(os.path.abspath, files)], cwd=tools)
raw = open(a.out, 'rb').read(); nodes = json.loads(raw[20:20 + int.from_bytes(raw[12:16], 'little')])['nodes']; groups = [n for n in nodes if 'mesh' not in n]; plain = sum(re.sub(r'[_.]?\d+$', '', n.get('name', '')) in ('', 'group') for n in groups)
print(f'{len(nodes) - len(groups)} parts in {len(groups)} groups' + (f'; {plain} groups have no name: set name or userData.label on them' if plain else ', all named'))
if a.game: print('For one prop aim for about 500 to 5,000 triangles on phones, up to 15,000 on PC, and 1 to 4 materials.')
