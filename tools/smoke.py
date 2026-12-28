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
LOUD_ALL = lambda: [LOUD.add(track('Salt', a)['id']) for a in A]
lists = [('Sunday cooking', 42), ('Gym', 18), ('Late drive home', 67), ('Rainy commute', 31), ('Songs for the kitchen floor at 2am', 1), ('Unapologetically', 24), ('Focus', 88), ('Love, always', 20)]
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
    elif p == '/search' and a['q'].startswith('track:'): x = a['q'].split('"'); j = dict(tracks=dict(items=[track(x[1], 'Karaoke Crew'), track(x[1], x[3])]))
    elif p == '/search': ar = a['q'].split('"')[1]; assert int(a['limit']) <= 10; o = int(a['offset']); j = dict(tracks=dict(items=[track(t, ar) for t in W[o:o + 8]] + [track('Not theirs', 'Karaoke Crew'), track('Honeycomb - Live at Home', ar)]))
    else: raise Exception(p)
    r.fulfill(status=200, headers=H, content_type='application/json', body=json.dumps(j))
def deezer(r):
    u = U.urlparse(r.request.url); a = dict(U.parse_qsl(u.query)); p = u.path.split('/'); assert a['output'] == 'jsonp'; art = lambda i: dict(id=i, name=A[i], nb_fan=9)
    if p[1] == 'search': n = a['q'].split('"')[1] if '"' in a['q'] else a['q']; j = dict(data=[dict(title='x', artist=art(A.index(n)))] if n in A else [])
    elif p[3] == 'related': j = dict(data=[art((int(p[2]) + k) % 8) for k in (3, 4, 5, 1)])
    r.fulfill(status=200, content_type='application/javascript', body=f"{a['callback']}({json.dumps(j)})")
LOUD = set() # ids of 'Salt', which is far too loud for these playlists
def mood(r):
    ids = dict(U.parse_qsl(U.urlparse(r.request.url).query))['ids'].split(','); assert len(ids) <= 40
    if mode.get('nomood'): return r.fulfill(status=500, headers={'Access-Control-Allow-Origin': '*'}, body='')
    f = lambda i: dict(href='https://open.spotify.com/track/' + i, energy=.95 if i in LOUD else .3 + (int(i[2:]) % 7) / 100, valence=.4, acousticness=.5, danceability=.5, loudness=-9, instrumentalness=0, speechiness=.04, tempo=100)
    r.fulfill(status=200, headers={'Access-Control-Allow-Origin': '*'}, content_type='application/json', body=json.dumps(dict(content=[f(i) for i in ids])))
def labs(r):
    u = U.urlparse(r.request.url); a = dict(U.parse_qsl(u.query))
    if mode.get('nolab'): return r.abort()
    if 'search' in u.path: j = [dict(recording_name=a['query'].split(' ', 2)[-1], recording_mbid='m', artist_credit_name=n) for n in A if a['query'].startswith(n)]; j = [dict(x, recording_name=a['query'][len(x['artist_credit_name']) + 1:]) for x in j]
    else: j = [dict(recording_name='Arm in Arm', artist_credit_name=A[6], score=90), dict(recording_name='Salt', artist_credit_name=A[7], score=80)]
    r.fulfill(status=200, headers={'Access-Control-Allow-Origin': '*'}, content_type='application/json', body=json.dumps(j))
def lyrics(r): # only songs starting with a letter up to N are love songs here
    a = dict(U.parse_qsl(U.urlparse(r.request.url).query)); log.append(('WORDS', a['track_name'])); love = a['track_name'][0] <= 'n' and not a['track_name'].startswith('home')
    r.fulfill(status=200, headers={'Access-Control-Allow-Origin': '*'}, content_type='application/json', body=json.dumps([dict(artistName=a['artist_name'], plainLyrics=('I love you, my darling, kiss me and hold me tonight ' if love else 'Driving down the road with the radio on and the city lights ') * 5)]))
def token(r):
    log.append(('TOKEN', r.request.post_data)); r.fulfill(status=200, headers={'Access-Control-Allow-Origin': '*'}, content_type='application/json', body=json.dumps(dict(access_token='good', refresh_token='r2', expires_in=3600)))
LOUD_ALL(); errs = []
with sync_playwright() as p:
    b = p.chromium.launch()
    def page(w=393, h=759, signed=True):
        c = b.new_context(viewport=dict(width=w, height=h), device_scale_factor=2, has_touch=True, service_workers='block'); g = c.new_page(); g.on('pageerror', lambda e: None if 'sandboxed' in str(e) else errs.append(str(e))); g.set_default_timeout(8000)
        c.route('https://api.spotify.com/**', spotify); c.route('https://api.deezer.com/**', deezer); c.route('https://api.reccobeats.com/**', mood); c.route('https://lrclib.net/**', lyrics); c.route('https://labs.api.listenbrainz.org/**', labs); c.route('https://accounts.spotify.com/api/token', token)
        def auth(r): a = dict(U.parse_qsl(U.urlparse(r.request.url).query)); log.append(('AUTH', a)); r.fulfill(status=302, headers={'Location': a['redirect_uri'] + '?code=abc&state=' + a['state']})
        c.route('https://accounts.spotify.com/authorize**', auth)
        c.route('https://open.spotify.com/**', lambda r: r.fulfill(content_type='text/html', body='<body style="margin:0;background:#444;color:#fff;font:16px sans-serif;padding:28px 16px">Spotify player goes here</body>'))
        if signed: c.add_init_script("if(!localStorage['b-side-v1'])localStorage['b-side-v1']=JSON.stringify({cid:'%s',tok:{a:'good',r:'r',until:Date.now()+9e6}})" % ('a' * 32))
        g.goto(BASE); return g
    shot = lambda g, n: out and g.screenshot(path=f'{out}/{n}.png')
    title = lambda g: g.inner_text('.title') + ' | ' + g.inner_text('.artist')
    ready = lambda g: (g.wait_for_selector('.title'), g.wait_for_timeout(500))
    # first time: a wrong Client ID, a right one, then Spotify and back
    g = page(signed=False); g.wait_for_selector('form'); shot(g, 'setup'); g.fill('input', 'nope'); g.click('.go'); assert '32' in g.inner_text('.err')
    g.fill('input', 'a' * 32); g.click('.go'); g.wait_for_selector('text=All set'); g.click('[data-do=in]'); g.wait_for_selector('.shelf')
    a = [x for x in log if x[0] == 'AUTH'][0][1]; assert a['redirect_uri'] == BASE and a['code_challenge_method'] == 'S256' and 'code_verifier=' in [x for x in log if x[0] == 'TOKEN'][0][1]; assert '?' not in g.url
    assert g.locator('.shelf button').count() == 9 and not g.locator('text=Not mine').count(); shot(g, 'home')
    # (errors about being sandboxed come from the test's own scripts meeting Deezer's locked frame)
    # a playlist: add, undo, skip
    g.click('text=Sunday cooking'); ready(g); assert 'Feels like Home' in g.inner_text('.why'); shot(g, 'song'); one = title(g); log.clear(); g.click('[data-do=add]'); g.wait_for_selector('text=Added to Sunday cooking'); ready(g); assert title(g) != one
    w = [x for x in log if x[0] == 'POST']; assert w[0][1] == '/playlists/p0/items' and 'uris' in w[0][3]; shot(g, 'added')
    g.click('text=Undo'); g.wait_for_selector('text=Taken out'); w = [x for x in log if x[0] == 'DELETE']; assert '"items"' in w[0][3]
    two = title(g); g.click('[data-do=skip]'); g.wait_for_timeout(500); assert title(g) != two
    log_ = lambda: g.evaluate("JSON.parse(localStorage['b-side-v1']).log.p0"); l = log_(); assert len(l) == 1 and l[0]['y'] == 0 and len(l[0]['v']) == 8 and 'w' in l[0], l
    seen = {one, two}
    for _ in range(60):
        if g.locator('.again').count(): break
        if g.locator('.title').count(): assert title(g) not in seen, title(g); seen.add(title(g)); g.keyboard.press('ArrowLeft'); assert not any(x.startswith('Salt |') for x in seen)
        g.wait_for_timeout(750)
    assert g.locator('.again').count(); assert any(x.startswith('Arm in Arm') for x in seen), seen; shot(g, 'end')
    g.click('.opt'); g.wait_for_timeout(900); assert 'New artists only' in g.inner_text('.opt'); g.click('[aria-label=Back]'); g.wait_for_selector('.shelf')
    # opening it again shows the song that was next at once, before anything is looked up
    g.click('text=Rainy commute'); ready(g); was = title(g); g.wait_for_timeout(1500); g.click('[aria-label=Back]'); g.wait_for_selector('.shelf'); g.reload(); g.wait_for_selector('.shelf'); g.click('text=Rainy commute'); assert g.locator('.title').count() and title(g) == was; g.click('[aria-label=Back]'); g.wait_for_selector('.shelf')
    # a playlist about love only gets love songs, and that can be turned off
    g.click('text=Love, always'); assert 'Love songs only' in g.inner_text('.opts')
    for _ in range(8): ready(g); assert title(g)[0].lower() <= 'n', title(g); g.click('[data-do=skip]')
    shot(g, 'love'); g.click('[data-do=love]'); assert 'Any subject' in g.inner_text('.opts'); ready(g); g.click('[aria-label=Back]'); g.wait_for_selector('.shelf')
    # discover: no artist you already play, saves to Liked Songs
    g.click('[data-open=new]'); ready(g); shot(g, 'new'); assert not any(x in g.inner_text('.artist') for x in A[:4]); log.clear(); g.click('[data-do=add]'); g.wait_for_selector('text=Saved to Liked'); assert [x for x in log if x[0] == 'PUT'][0][1] == '/me/library'
    g.click('.opt'); g.click('#sheet >> text=Focus'); assert 'Focus' in g.inner_text('.opt'); g.go_back(); g.wait_for_selector('.shelf'); g.click('[aria-label=Settings]'); g.wait_for_timeout(300); shot(g, 'settings'); g.click('#sheet >> text=Close')
    # without mood data it still works, by artist
    mode['nomood'] = mode['nolab'] = 1; g.reload(); g.wait_for_selector('.shelf'); g.click('text=Focus'); g.set_default_timeout(20000); ready(g); assert 'Similar to' in g.inner_text('.why'); mode.clear(); g.click('[aria-label=Back]'); g.wait_for_selector('.shelf')
    # a refused add puts the song back
    mode['deny'] = 1; g.click('text=Rainy commute'); ready(g); g.click('[data-do=add]'); g.wait_for_selector('text=Spotify said no'); mode.clear(); g.context.close()
    # files of two versions mixed up by an update: it loads again by itself
    g = page(); g.wait_for_selector('.shelf'); hit = []
    def mixed(r):
        hit.append(1); r.fulfill(content_type='text/javascript', body='export const plain = 1;') if len(hit) == 1 else r.continue_()
    n = len(errs); g.route('**/logic.js', mixed); g.reload(); g.wait_for_selector('.shelf'); assert len(hit) == 2; del errs[n:]; g.context.close()
    # sizes: nothing sideways, nothing cut, buttons on screen
    for w, h in ((320, 548), (375, 647), (393, 759), (440, 860), (820, 1156), (1180, 796), (852, 372)):
        g = page(w, h); g.wait_for_selector('.shelf'); assert g.evaluate('document.documentElement.scrollWidth<=innerWidth'), (w, h); shot(g, f'home-{w}'); g.click('text=Gym'); ready(g)
        for t in ('The Long Way Round to Your House', 'Unapologetically', 'Everything You Left in the Car'): # worst cases
            g.evaluate("t=>{document.querySelector('.title').textContent=t}", t); bad = g.evaluate("()=>{const r=q=>document.querySelector(q).getBoundingClientRect(),o=[];if(r('.two').bottom>innerHeight+1)o.push('buttons');if(r('.why').bottom>r('.two').top+1&&r('.why').right>r('.two').left)o.push('why');if(document.documentElement.scrollWidth>innerWidth)o.push('wide');return o}"); assert not bad, (w, h, t, bad)
        shot(g, f'song-{w}'); g.context.close()
    b.close()
assert not errs, errs
print('ok')
