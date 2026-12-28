# python3 tools/smoke.py [folder for screenshots]. Runs the whole app against made-up songs. Nothing here is real, and nothing goes online.
import http.server, json, os, sys, threading, functools, urllib.parse as U
from playwright.sync_api import sync_playwright
root = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); out = sys.argv[1] if len(sys.argv) > 1 else None
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Q, directory=root)); threading.Thread(target=srv.serve_forever, daemon=True).start()
BASE = f'http://127.0.0.1:{srv.server_port}/'
W = ['Paper Lanterns', 'Night Ferry', 'Salt', 'The Long Way Round to Your House', 'Honeycomb', 'Tram 28', 'Everything You Left in the Car', 'Low Tide', 'Unapologetically', '夜更けの電車', 'Marigold', 'Soft Landing', 'Window Seat', 'Okay, Maybe', 'Postcards']
A = ['Mira Vale', 'The Harbour Lights', 'Juno Park', 'Oslo Kids', 'Fennel', 'Dora & the Quiet Hours', 'Nightjar', 'Pale Coast']
track = lambda t, a: dict(type='track', id='id' + str(abs(hash((t, a))))[:12], uri='spotify:track:' + U.quote(t + a), name=t, artists=[dict(name=a)])
lists = [('Sunday cooking', 42), ('Gym', 18), ('Late drive home', 67), ('Rainy commute', 31), ('Songs for the kitchen floor at 2am', 1), ('Unapologetically', 24), ('Focus', 88)]
log, mode = [], {}
def spotify(r):
    q = r.request; u = U.urlparse(q.url); a = dict(U.parse_qsl(u.query)); p = u.path.replace('/v1', ''); log.append((q.method, p, a, q.post_data))
    H = {'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': '*'}
    if q.method == 'OPTIONS': return r.fulfill(status=204, headers=H)
    if q.headers.get('authorization') != 'Bearer good': return r.fulfill(status=401, headers=H, body='{}')
    if q.method != 'GET' and mode.get('deny'): return r.fulfill(status=403, headers=H, body='{}')
    if q.method != 'GET': return r.fulfill(status=200, headers=H, body='' if 'library' in p else '{"snapshot_id":"x"}')
    if p == '/me': j = dict(id='me')
    elif p == '/me/playlists': j = dict(next=None, items=[dict(id=f'p{i}', name=n, owner=dict(id='me'), collaborative=False, items=dict(total=c)) for i, (n, c) in enumerate(lists)] + [dict(id='no', name='Not mine', owner=dict(id='x'), collaborative=False), None])
    elif p.endswith('/items'): j = dict(next=None, items=[dict(item=track(f'Home {i}', A[i % 4])) for i in range(24)] + [dict(item=None), dict(item=dict(type='episode', name='pod'))])
    elif p == '/me/top/tracks': j = dict(items=[track(f'Top {i}', A[i % 4]) for i in range(20)])
    elif p == '/me/top/artists': j = dict(items=[dict(name=A[0])])
    elif p == '/me/tracks': j = dict(next=None, items=[dict(track=track('Kept', A[1]))])
    elif p == '/search': t, ar = a['q'].split('" artist:"') if '"' in a['q'] else ('', ''); t = t.replace('track:"', ''); ar = ar.rstrip('"'); assert int(a['limit']) <= 10; j = dict(tracks=dict(items=[track(t, 'Karaoke Crew')] + ([] if t == 'Salt' else [track(t, ar)])))
    else: raise Exception(p)
    r.fulfill(status=200, headers=H, content_type='application/json', body=json.dumps(j))
def lastfm(r):
    a = dict(U.parse_qsl(U.urlparse(r.request.url).query)); m = a['method']; H = {'Access-Control-Allow-Origin': '*'}
    if a['api_key'] != 'b' * 32: j = dict(error=10)
    elif m == 'track.getSimilar': n = len(a['track']) + ord(a['track'][-1]); j = dict(similartracks=dict(track=[dict(name=W[(n + k * 2) % len(W)], artist=dict(name=A[(n + k * 2) % len(W) % 8]), match=1 - k / 12) for k in range(9)]))
    elif m == 'artist.getTopTags': j = dict(toptags=dict(tag=[dict(name='indie folk', count=100), dict(name='seen live', count=90)]))
    else: j = {}
    r.fulfill(status=200, headers=H, content_type='application/json', body=json.dumps(j))
def token(r):
    log.append(('TOKEN', r.request.post_data)); r.fulfill(status=200, headers={'Access-Control-Allow-Origin': '*'}, content_type='application/json', body=json.dumps(dict(access_token='good', refresh_token='r2', expires_in=3600)))
errs = []
with sync_playwright() as p:
    b = p.chromium.launch()
    def page(w=393, h=759, signed=True):
        c = b.new_context(viewport=dict(width=w, height=h), device_scale_factor=2, has_touch=True, service_workers='block'); g = c.new_page(); g.on('pageerror', lambda e: errs.append(str(e))); g.set_default_timeout(8000)
        c.route('https://api.spotify.com/**', spotify); c.route('https://ws.audioscrobbler.com/**', lastfm); c.route('https://accounts.spotify.com/api/token', token)
        def auth(r): a = dict(U.parse_qsl(U.urlparse(r.request.url).query)); log.append(('AUTH', a)); r.fulfill(status=302, headers={'Location': a['redirect_uri'] + '?code=abc&state=' + a['state']})
        c.route('https://accounts.spotify.com/authorize**', auth)
        c.route('https://open.spotify.com/**', lambda r: r.fulfill(content_type='text/html', body='<body style="margin:0;background:#444;color:#fff;font:16px sans-serif;padding:28px 16px">Spotify player goes here</body>'))
        if signed: c.add_init_script("if(!localStorage['b-side-v1'])localStorage['b-side-v1']=JSON.stringify({cid:'%s',key:'%s',tok:{a:'good',r:'r',until:Date.now()+9e6}})" % ('a' * 32, 'b' * 32))
        g.goto(BASE); return g
    shot = lambda g, n: out and g.screenshot(path=f'{out}/{n}.png')
    title = lambda g: g.inner_text('.title span')
    ready = lambda g: (g.wait_for_selector('.title span'), g.wait_for_timeout(500))
    # first time: both keys, a wrong one, then Spotify and back
    g = page(signed=False); g.wait_for_selector('form'); shot(g, 'setup'); g.fill('input', 'nope'); g.click('.go'); assert '32' in g.inner_text('.err')
    g.fill('input', 'a' * 32); g.click('.go'); g.wait_for_selector('text=2 of 2'); g.fill('input', 'c' * 32); g.click('.go'); g.wait_for_selector('text=accept that key')
    g.fill('input', 'b' * 32); g.click('.go'); g.wait_for_selector('text=All set'); g.click('[data-do=in]'); g.wait_for_selector('.shelf')
    a = [x for x in log if x[0] == 'AUTH'][0][1]; assert a['redirect_uri'] == BASE and a['code_challenge_method'] == 'S256' and 'code_verifier=' in [x for x in log if x[0] == 'TOKEN'][0][1]; assert '?' not in g.url
    assert g.locator('.shelf .disc').count() == 7 and not g.locator('text=Not mine').count(); shot(g, 'home')
    # a playlist: add, undo, skip, swipe
    g.click('text=Sunday cooking'); ready(g); shot(g, 'song'); one = title(g); log.clear(); g.click('[data-do=add]'); g.wait_for_selector('text=Added to Sunday cooking'); ready(g); assert title(g) != one
    w = [x for x in log if x[0] == 'POST']; assert w[0][1] == '/playlists/p0/items' and 'uris' in w[0][3]; shot(g, 'added')
    g.click('text=Undo'); g.wait_for_selector('text=Taken out'); w = [x for x in log if x[0] == 'DELETE']; assert '"items"' in w[0][3]
    two = title(g); g.mouse.move(200, 300); g.mouse.down(); g.mouse.move(120, 300, steps=4); g.wait_for_timeout(50); shot(g, 'swipe'); g.mouse.move(40, 300, steps=4); g.mouse.up(); g.wait_for_timeout(1000); assert title(g) != two
    seen = {one, two}
    for _ in range(40):
        if g.locator('.again').count(): break
        if g.locator('.title').count(): assert title(g) not in seen, title(g); seen.add(title(g)); g.keyboard.press('ArrowLeft'); assert 'Salt' not in seen
        g.wait_for_timeout(750)
    assert g.locator('.again').count(); shot(g, 'end')
    g.click('.opt'); g.wait_for_timeout(900); assert 'New artists only' in g.inner_text('.opt'); g.click('[aria-label=Back]'); g.wait_for_selector('.shelf')
    # discover: no artist you already play, saves to Liked Songs
    g.click('.new'); ready(g); shot(g, 'new'); assert not any(x in g.inner_text('.artist') for x in A[:4]); log.clear(); g.click('[data-do=add]'); g.wait_for_selector('text=Saved to Liked'); assert [x for x in log if x[0] == 'PUT'][0][1] == '/me/library'
    g.click('.opt'); g.click('#sheet >> text=Focus'); assert 'Focus' in g.inner_text('.opt'); g.go_back(); g.wait_for_selector('.shelf'); g.click('[aria-label=Settings]'); g.wait_for_timeout(300); shot(g, 'settings'); g.click('#sheet >> text=Close')
    # a refused add puts the song back
    mode['deny'] = 1; g.click('text=Rainy commute'); ready(g); g.click('[data-do=add]'); g.wait_for_selector('text=Spotify said no'); mode.clear(); g.context.close()
    # sizes: nothing sideways, nothing cut, buttons on screen
    for w, h in ((320, 548), (375, 647), (393, 759), (440, 860), (820, 1156), (1180, 796), (852, 372)):
        g = page(w, h); g.wait_for_selector('.shelf'); assert g.evaluate('document.documentElement.scrollWidth<=innerWidth'), (w, h); tops = g.evaluate("[...document.querySelectorAll('.pick b')].filter(b=>{const r=document.createRange();r.selectNodeContents(b);return r.getBoundingClientRect().top<b.getBoundingClientRect().top-3}).map(b=>b.textContent)"); assert not tops, (w, tops); shot(g, f'home-{w}'); g.click('text=Gym'); ready(g)
        for t in ('The Long Way Round to Your House', 'Unapologetically', 'Everything You Left in the Car'): # worst cases
            g.evaluate("t=>{document.querySelector('.title span').textContent=t;dispatchEvent(new Event('resize'))}", t); bad = g.evaluate("""()=>{const o=[],r=q=>document.querySelector(q).getBoundingClientRect(),y=document.querySelector('.two').getBoundingClientRect();if(y.bottom>innerHeight+1)o.push('buttons');for(const q of ['.title','.why','.artist']){const b=r(q);if(b.left<0||b.right>innerWidth)o.push(q)}if(r('.title').top<r('.artist').bottom-2)o.push('artist on title');const t=document.querySelector('.title span');if(t.classList.contains('tight'))o.push('title cut');if(r('.title').bottom>r('.stage u').top+2)o.push('hole');if(r('.why').bottom>r('.stage').bottom)o.push('why');return o}"""); assert not bad, (w, h, t, bad)
        shot(g, f'song-{w}'); g.context.close()
    b.close()
assert not errs, errs
print('ok')
