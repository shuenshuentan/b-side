// Opens from the copy on the phone. Changes only reach people when VERSION is bumped, here and in app.js.
const VERSION = 'bside-v1';
const SHELL = ['./', 'index.html', 'style.css', 'app.js', 'logic.js', 'net.js', 'config.js', 'manifest.webmanifest', 'fonts/anybody.woff2', 'fonts/anybody-ext.woff2', 'icons/icon-192.png', 'icons/apple-touch-icon.png'];
self.addEventListener('install', (e) => e.waitUntil((async () => {
  const c = await caches.open(VERSION); await c.addAll(SHELL.map((f) => new Request(f, { cache: 'reload' })));
  // Right after an update the server can still hand out an old app.js. Don't mix two versions: try again next time.
  if (!(await (await c.match('app.js')).text()).includes(`const VERSION = ${VERSION.slice(7)},`)) { await caches.delete(VERSION); throw Error('not all new yet'); }
  await self.skipWaiting();
})()));
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((k) => Promise.all(k.filter((x) => x.startsWith('bside-') && x !== VERSION).map((x) => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(caches.open(VERSION).then(async (c) => await c.match(e.request, { ignoreSearch: true }) || (e.request.mode === 'navigate' && await c.match('index.html')) || fetch(e.request)));
});
