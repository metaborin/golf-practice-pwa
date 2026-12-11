'use strict';

importScripts('./offline-files.js');

const root = self.registration.scope;
const cachePrefix = 'golf-notebook:' + root + ':';
const cacheName = cachePrefix + OFFLINE_REVISION;
const files = new Map(OFFLINE_FILES.map(file => [new URL(file, root).href, file]));
const shellMarker = '<meta name="application-name" content="ゴルフ練習帳">';
let preparing;

async function isAppShell(response) {
  if (!response.ok || !response.headers.get('Content-Type')?.includes('text/html')) return false;
  return (await response.clone().text()).includes(shellMarker);
}

async function isExpectedFile(file, response) {
  if (response.status !== 200 || response.redirected || response.type === 'opaque') return false;
  if (file === './' || file.endsWith('.html')) return isAppShell(response);
  const type = (response.headers.get('Content-Type') || '').toLowerCase();
  if (file.endsWith('.js')) return /javascript|ecmascript/.test(type);
  if (file.endsWith('.css')) return type.includes('text/css');
  if (file.endsWith('.json')) return type.includes('json');
  return type.startsWith('image/');
}

async function downloadFile(file) {
  const response = await fetch(new URL(file, root).href, {
    credentials:'same-origin', cache:'no-store',
    headers:file === './' ? {Accept:'text/html'} : {}
  });
  if (!await isExpectedFile(file, response)) throw new Error('Offline file unavailable: ' + file);
  return response;
}

async function prepareOffline() {
  const cache = await caches.open(cacheName);
  if (await cache.match(root, {ignoreVary:true})) return;
  // The shell is written last, so it also marks a complete offline copy.
  const shell = await downloadFile('./');
  const assets = OFFLINE_FILES.filter(file => file !== './');
  for (let i = 0; i < assets.length; i += 6) {
    await Promise.all(assets.slice(i, i + 6).map(async file => {
      const response = await downloadFile(file);
      await cache.put(new URL(file, root).href, response);
    }));
  }
  await cache.put(root, shell);
}

function ensureOffline() {
  if (!preparing) preparing = prepareOffline().finally(() => { preparing = undefined; });
  return preparing;
}

self.addEventListener('install', event => {
  event.waitUntil(ensureOffline());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names.filter(name => name.startsWith(cachePrefix) && name !== cacheName).map(name => caches.delete(name)));
    await self.clients.claim();
  })());
});

self.addEventListener('message', event => {
  if (event.data !== 'offline-status' || !event.ports[0]) return;
  event.waitUntil(ensureOffline().then(
    () => event.ports[0].postMessage('ready'),
    () => event.ports[0].postMessage('unavailable')
  ));
});

async function fetchNotebook(request, key, isShell) {
  let response;
  try {
    response = await fetch(request);
  } catch {
    const cache = await caches.open(cacheName);
    const complete = await cache.match(root, {ignoreVary:true});
    if (!complete) return Response.error();
    return (isShell ? complete : await cache.match(key, {ignoreVary:true})) || Response.error();
  }
  // Keep the live authentication gate authoritative whenever the server answers.
  const denied = response.status === 401 || response.status === 403 || response.type === 'opaqueredirect';
  const html = response.headers.get('Content-Type')?.includes('text/html');
  const isNotebookPage = isShell || files.get(key)?.endsWith('.html');
  if (denied || (response.ok && html && (!isNotebookPage || !await isAppShell(response)))) {
    await caches.delete(cacheName);
  }
  return response;
}

self.addEventListener('fetch', event => {
  const request = event.request;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (request.method !== 'GET' || url.search) return;
  const isShell = url.href === root || url.href === new URL('index.html', root).href;
  if (!isShell && !files.has(url.href)) return;
  event.respondWith(fetchNotebook(request, isShell ? root : url.href, isShell));
});
