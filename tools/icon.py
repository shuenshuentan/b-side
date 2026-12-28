# Draws the icon: a record label with a B on it. Run from the repo folder.
from playwright.sync_api import sync_playwright
import base64
from PIL import Image
f = base64.b64encode(open('fonts/anybody.woff2', 'rb').read()).decode()
h = f'''<style>@font-face{{font-family:A;src:url(data:font/woff2;base64,{f});font-weight:100 900;font-stretch:50% 150%}}body{{margin:0;width:512px;height:512px;background:#A9CBEA;overflow:hidden;position:relative}}i{{position:absolute;border-radius:50%}}b{{position:absolute;left:0;right:0;top:80px;text-align:center;font:900 330px/352px A;font-stretch:120%;color:#1A0703}}</style><i style="inset:-24px;background:#E5482D"></i><b>B</b>'''
with sync_playwright() as p:
    b = p.chromium.launch(); g = b.new_page(viewport={'width': 512, 'height': 512}); g.set_content(h); g.evaluate('document.fonts.ready'); g.wait_for_timeout(200); g.screenshot(path='icons/icon-512.png'); b.close()
m = Image.open('icons/icon-512.png').convert('RGB')
for n, s in (('icon-192', 192), ('apple-touch-icon', 180)): m.resize((s, s), Image.LANCZOS).save(f'icons/{n}.png')
