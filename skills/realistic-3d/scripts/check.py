#!/usr/bin/env python3
"""Checks that a model holds together: floating parts, flickering faces, unfinished lines, open shells, clashes.
   python3 check.py SITE_DIR [--page index.html] [--model model.js] [--pose "code"] [--all]
--pose runs JavaScript on `model` first, to check a lid or door while it is open: --pose "model.getObjectByName('lid').rotation.x = -1.8"
Builds the model without drawing it, so it takes seconds. Exit code 1 when something was found.
Needs playwright with Chromium. three.js comes from npm into ~/.cache."""
import argparse, asyncio, functools, http.server, json, os, re, shutil, subprocess, sys, threading
from playwright.async_api import async_playwright
ap = argparse.ArgumentParser(); ap.add_argument('site'); ap.add_argument('--page', default='index.html'); ap.add_argument('--model', default='model.js'); ap.add_argument('--kit', default='kit'); ap.add_argument('--pose', default=''); ap.add_argument('--all', action='store_true'); a = ap.parse_args()
class Q(http.server.SimpleHTTPRequestHandler):
    extensions_map = {**http.server.SimpleHTTPRequestHandler.extensions_map, '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json'}
    def log_message(s, *x): pass
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Q, directory=a.site)); threading.Thread(target=srv.serve_forever, daemon=True).start()
def package(url):
    m = re.search(r'/((?:@[\w.-]+/)?[\w.-]+)@([\d.]+)/([^?]+)', url)
    if not m: return None
    name, ver, path = m.groups(); d = os.path.expanduser(f'~/.cache/realistic-3d/{name.replace("/", "_")}-{ver}')
    if not os.path.isdir(d + '/package'):
        os.makedirs(d, exist_ok=True); t = subprocess.run([shutil.which('npm') or 'npm', 'pack', f'{name}@{ver}', '--silent'], cwd=d, capture_output=True, text=True).stdout.split()
        if not t: return None
        subprocess.run(['tar', 'xzf', t[-1]], cwd=d)
    f = f'{d}/package/{path}'; return f if os.path.isfile(f) else None
async def main():
    base = f'http://127.0.0.1:{srv.server_address[1]}'; maps = re.search(r'<script type="importmap">.*?</script>', open(os.path.join(a.site, a.page), encoding='utf-8').read(), re.S).group(0)
    html = f'''<!doctype html>{maps}<script type="module">try {{ const {{ build, lamps }} = await import('./{a.model}'), {{ inspect }} = await import('./{a.kit}/check.js'); const model = await build(); {a.pose}; window.report = inspect(model, {{ show: {9999 if a.all else 25}, baked: !!lamps }}); }} catch (e) {{ window.report = {{ error: e.stack }}; }}</script>'''
    async with async_playwright() as p:
        b = await p.chromium.launch(); page = await b.new_page()
        async def serve(r):
            u = r.request.url
            if u == base + '/__check.html': return await r.fulfill(body=html, content_type='text/html')
            if r.request.resource_type == 'image' or u.endswith(('.jpg', '.png')): return await r.abort()     # textures don't matter here
            if u.endswith('/check.js') and not os.path.isfile(os.path.join(a.site, a.kit, 'check.js')): return await r.fulfill(path=os.path.join(os.path.dirname(os.path.abspath(__file__)), '../assets/kit/check.js'), content_type='text/javascript')
            if u.startswith(base): return await r.continue_()
            f = package(u); await (r.fulfill(path=f, content_type='text/javascript') if f else r.abort())
        await page.route('**/*', serve); await page.goto(base + '/__check.html'); await page.wait_for_function('window.report', timeout=240000); r = await page.evaluate('window.report'); await b.close()
    if 'error' in r: sys.exit(r['error'])
    print(r['text']); sys.exit(1 if any(r[k] for k in ('floating', 'flicker', 'lines', 'holes', 'clashes', 'specks')) else 0)
asyncio.run(main())
