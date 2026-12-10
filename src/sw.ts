// Service worker: offline app shell (precache) + push notifications.
import { cleanupOutdatedCaches, createHandlerBoundToURL, precacheAndRoute } from 'workbox-precaching'
import { NavigationRoute, registerRoute } from 'workbox-routing'
import { clientsClaim } from 'workbox-core'

interface SwEvent extends Event { waitUntil(p: Promise<unknown>): void }
interface PushEvt extends SwEvent { data: { json(): unknown } | null }
interface ClickEvt extends SwEvent { notification: Notification & { data?: { url?: string } } }
interface WindowClientLike { url: string; focus(): Promise<unknown>; navigate(url: string): Promise<unknown> }
const sw = self as unknown as {
  registration: ServiceWorkerRegistration
  clients: { matchAll(o: object): Promise<WindowClientLike[]>; openWindow(url: string): Promise<unknown> }
  skipWaiting(): Promise<void>
  addEventListener(type: 'push', fn: (e: PushEvt) => void): void
  addEventListener(type: 'notificationclick', fn: (e: ClickEvt) => void): void
}

void sw.skipWaiting()
clientsClaim()
cleanupOutdatedCaches()
// the literal `self.__WB_MANIFEST` is what the build replaces with the file list
precacheAndRoute((self as unknown as { __WB_MANIFEST: Array<{ url: string; revision: string | null }> }).__WB_MANIFEST)
registerRoute(new NavigationRoute(createHandlerBoundToURL('index.html')))

sw.addEventListener('push', (e) => {
  // The server only ever sends neutral text (see notifyText.ts).
  const d = (e.data?.json() ?? {}) as { title?: string; body?: string; url?: string }
  e.waitUntil(
    sw.registration.showNotification(d.title ?? 'Memochi', {
      body: d.body ?? '你有一条提醒',
      icon: '/icon-192.png',
      badge: '/icon-192.png',
      data: { url: d.url ?? '/today' },
    }),
  )
})

sw.addEventListener('notificationclick', (e) => {
  e.notification.close()
  const url = e.notification.data?.url ?? '/today'
  e.waitUntil(
    sw.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
      const open = list[0]
      return open ? open.navigate(url).then(() => open.focus()) : sw.clients.openWindow(url)
    }),
  )
})
