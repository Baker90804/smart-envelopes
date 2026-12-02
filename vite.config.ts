import { defineConfig, type Plugin } from 'vite'
import tailwindcss from '@tailwindcss/vite'
function offline():Plugin {
  return {
    name:'azrofi-offline',
    apply:'build',
    generateBundle(_options,bundle){
      const urls=['./','./index.html','./manifest.webmanifest','./icon.svg','./icon-192.png','./icon-512.png',...Object.keys(bundle).filter(n=>n!=='index.html').map(n=>'./'+n)]
      const version=Object.keys(bundle).join('|').split('').reduce((a,c)=>Math.imul(a,31)+c.charCodeAt(0)|0,0)
      this.emitFile({type:'asset',fileName:'sw.js',source:`
const CACHE = 'azrofi-' + self.registration.scope + '-${version}';
const URLS = ${JSON.stringify(urls)};
self.addEventListener('install', event => event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(URLS))));
self.addEventListener('activate', event => event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(key => key.startsWith('azrofi-' + self.registration.scope + '-') && key !== CACHE).map(key => caches.delete(key)))).then(() => self.clients.claim())));
self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET' || !request.url.startsWith(self.registration.scope)) return;
  event.respondWith(caches.open(CACHE).then(async cache => {
    if (request.mode === 'navigate') return (await cache.match('./index.html')) || fetch(request);
    return (await cache.match(request)) || fetch(request);
  }));
});`})
    }
  }
}
export default defineConfig({base:'./',plugins:[tailwindcss(),offline()]})
