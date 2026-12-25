'use strict';
// 서비스 워커 (형규 지정 2026-12-26): 한 번 받은 그림·음원·스크립트를 브라우저에 보관해 두 번째 접속부터 바로 뜨고,
// 인터넷이 끊겨도 마지막으로 받은 판으로 게임을 열 수 있게 한다.
//  - 첫 화면(index.html): 인터넷 먼저(새 배포를 바로 받음), 실패하면 보관본
//  - 나머지 같은 사이트 파일: 보관본을 바로 쓰고 뒤에서 새로 받아 바꿔 둔다(stale-while-revalidate)
//    스크립트·CSS는 index.html의 ?v= 판 번호가 주소에 들어 있어 배포하면 새 주소로 받는다. 같은 파일의 옛 판은 지운다
//  - 다른 사이트(로그인·클라우드 저장), POST, 음원 일부 요청(Range)은 손대지 않는다
const CACHE = 'champ-v1';

/** 요청을 어떻게 다룰지: 'skip' | 'page' | 'asset' */
function strategyFor(request, origin) {
  if (request.method !== 'GET') return 'skip';
  let url;
  try { url = new URL(request.url); } catch { return 'skip'; }
  if (url.origin !== origin) return 'skip';
  if (request.headers?.get?.('range')) return 'skip';
  if (request.mode === 'navigate' || url.pathname.endsWith('/') || url.pathname.endsWith('/index.html')) return 'page';
  if (url.pathname.endsWith('/sw.js')) return 'skip';
  return 'asset';
}
/** 같은 파일의 다른 판(?v=)인지 */
function sameFileOtherVersion(a, b) {
  try {
    const x = new URL(a), y = new URL(b);
    return x.origin === y.origin && x.pathname === y.pathname && x.search !== y.search;
  } catch { return false; }
}

async function put(cache, request, response) {
  if (!response || !response.ok || response.type === 'opaque') return;
  await cache.put(request, response);
  if (new URL(request.url).search) {
    for (const old of await cache.keys()) if (sameFileOtherVersion(old.url, request.url)) await cache.delete(old);
  }
}
async function page(event) {
  const cache = await caches.open(CACHE);
  try {
    const fresh = await fetch(event.request);
    if (fresh.ok) await cache.put(event.request, fresh.clone());
    return fresh;
  } catch (err) {
    return (await cache.match(event.request, { ignoreSearch: true })) || (await cache.match('./')) || (await cache.match('./index.html')) || Promise.reject(err);
  }
}
async function asset(event) {
  const cache = await caches.open(CACHE);
  const cached = await cache.match(event.request);
  const refresh = fetch(event.request).then(async (fresh) => { await put(cache, event.request, fresh.clone()); return fresh; });
  if (cached) { event.waitUntil(refresh.catch(() => {})); return cached; }
  return refresh;
}

if (typeof self !== 'undefined' && self.addEventListener) {
  self.addEventListener('install', (event) => {
    event.waitUntil(caches.open(CACHE).then((c) => c.addAll(['./', './index.html']).catch(() => {})).then(() => self.skipWaiting()));
  });
  self.addEventListener('activate', (event) => {
    event.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
  });
  self.addEventListener('fetch', (event) => {
    const how = strategyFor(event.request, self.location.origin);
    if (how === 'page') event.respondWith(page(event));
    else if (how === 'asset') event.respondWith(asset(event));
  });
}
if (typeof globalThis !== 'undefined' && globalThis.__SW_TEST__) globalThis.__SW_TEST__ = { strategyFor, sameFileOtherVersion, CACHE }; // 테스트용
