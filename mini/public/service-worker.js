// Stand-in for the regular Holodex service worker while holodex.net serves the
// temporary site: it clears the old app's caches and unregisters itself, so
// returning visitors get the live page instead of a cached, broken app shell.
// After the outage the real site ships its own sw.js again and re-registers.
self.addEventListener("install", () => self.skipWaiting())
self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys()
      await Promise.all(keys.map((key) => caches.delete(key)))
      await self.registration.unregister()
      const windows = await self.clients.matchAll({ type: "window" })
      windows.forEach((client) => client.navigate(client.url))
    })()
  )
})
