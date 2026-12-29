import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vite'

/**
 * The page may load its own files and nothing else. It can't send a timetable anywhere even by mistake:
 * the browser itself refuses.
 */
const POLICY = [
  "default-src 'self'",
  "img-src 'self' data: blob:",
  "connect-src 'self'",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'none'",
].join('; ')

/** Keeps a copy of every file, so that the page opens in a school without internet. */
const worker = (files: string[]) => `const NAME = 'same-floor-${hash(files.join())}'
const FILES = ${JSON.stringify(['./', ...files])}
self.addEventListener('install', e => e.waitUntil(caches.open(NAME).then(c => c.addAll(FILES)).then(() => self.skipWaiting())))
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('same-floor-') && k !== NAME).map(k => caches.delete(k)))).then(() => self.clients.claim())))
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url)
  if (e.request.method !== 'GET' || url.origin !== location.origin) return
  // The page itself is asked for afresh when there is a network; everything it loads has its version in the name.
  e.respondWith(e.request.mode === 'navigate' ? fetch(e.request).catch(() => caches.match('./', { ignoreVary: true })) : caches.match(e.request, { ignoreVary: true }).then(r => r ?? fetch(e.request)))
})
`
const hash = (s: string) => [...s].reduce((h, c) => (Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0), 2166136261).toString(36)

const own = (): Plugin => ({
  name: 'same-floor',
  apply: 'build',
  transformIndexHtml: () => [{ tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content: POLICY }, injectTo: 'head-prepend' }],
  generateBundle(_, bundle) {
    const files = Object.keys(bundle).filter(f => !f.endsWith('.html') && !f.endsWith('.map'))
    this.emitFile({ type: 'asset', fileName: 'sw.js', source: worker([...files, 'icon.svg', 'manifest.webmanifest']) })
  },
})

export default defineConfig({
  // Relative paths, so the built page works from any folder.
  base: './',
  plugins: [react(), own()],
  worker: { format: 'es' },
  build: { target: 'es2023', chunkSizeWarningLimit: 900 },
})
