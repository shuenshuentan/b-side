# Draws the icon: a plain B. Run from the repo folder.
from playwright.sync_api import sync_playwright
from PIL import Image
h = '<body style="margin:0;width:512px;height:512px;background:#fff;color:#111;display:grid;place-items:center;font:700 330px/1 Helvetica,Arial,sans-serif">B</body>'
with sync_playwright() as p:
    b = p.chromium.launch(); g = b.new_page(viewport={'width': 512, 'height': 512}); g.set_content(h); g.screenshot(path='icons/icon-512.png'); b.close()
m = Image.open('icons/icon-512.png').convert('RGB')
for n, s in (('icon-192', 192), ('apple-touch-icon', 180)): m.resize((s, s), Image.LANCZOS).save(f'icons/{n}.png')
