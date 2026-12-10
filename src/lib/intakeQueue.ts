// Offline queue for AI 随手记: anything typed or photographed without a
// connection is kept in IndexedDB and sent when the phone is back online.

export interface QueuedIntake {
  id: string
  text: string | null
  /** compressed JPEG as a data: URL */
  photo: string | null
  client_now: string
  attempts?: number
}

/** Thrown by a sender when there is no connection: the item stays queued. */
export class OfflineError extends Error {
  constructor(message = '没有网络') {
    super(message)
    this.name = 'OfflineError'
  }
}

const DB = 'memochi-queue'
const STORE = 'intakes'

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1)
    req.onupgradeneeded = () => req.result.createObjectStore(STORE, { keyPath: 'id' })
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
}

async function tx<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await openDb()
  try {
    return await new Promise<T>((resolve, reject) => {
      const t = db.transaction(STORE, mode)
      const req = fn(t.objectStore(STORE))
      t.oncomplete = () => resolve(req.result)
      t.onerror = () => reject(t.error)
    })
  } finally {
    db.close()
  }
}

export async function enqueueIntake(item: QueuedIntake): Promise<void> {
  await tx('readwrite', (s) => s.put({ attempts: 0, ...item }))
}

export async function listQueue(): Promise<QueuedIntake[]> {
  const all = await tx<QueuedIntake[]>('readonly', (s) => s.getAll() as IDBRequest<QueuedIntake[]>)
  return all.sort((a, b) => a.client_now.localeCompare(b.client_now))
}

async function removeQueued(id: string): Promise<void> {
  await tx('readwrite', (s) => s.delete(id))
}

let flushing: Promise<{ sent: number; left: number }> | null = null

/**
 * Sends queued items oldest first. Stops at the first OfflineError (the rest
 * stay queued). Any other error counts as an attempt; after `maxAttempts`
 * the item is handed to `onGiveUp` (which saves it to 待整理) and dropped.
 */
export function flushQueue(
  send: (q: QueuedIntake) => Promise<void>,
  opts: { maxAttempts?: number; onGiveUp?: (q: QueuedIntake, err: unknown) => Promise<void> } = {},
): Promise<{ sent: number; left: number }> {
  if (flushing) return flushing
  flushing = (async () => {
    let sent = 0
    const items = await listQueue()
    for (const q of items) {
      try {
        await send(q)
        await removeQueued(q.id)
        sent++
      } catch (e) {
        if (e instanceof OfflineError) break
        const attempts = (q.attempts ?? 0) + 1
        if (attempts >= (opts.maxAttempts ?? 3)) {
          await opts.onGiveUp?.(q, e)
          await removeQueued(q.id)
        } else {
          await tx('readwrite', (s) => s.put({ ...q, attempts }))
        }
      }
    }
    return { sent, left: (await listQueue()).length }
  })().finally(() => {
    flushing = null
  })
  return flushing
}

/** Shrinks a photo so its long side is at most `max` px, as a JPEG data URL. */
export async function compressImage(file: Blob, max = 1280, quality = 0.8): Promise<string> {
  const bmp = await createImageBitmap(file)
  const scale = Math.min(1, max / Math.max(bmp.width, bmp.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(bmp.width * scale)
  canvas.height = Math.round(bmp.height * scale)
  canvas.getContext('2d')!.drawImage(bmp, 0, 0, canvas.width, canvas.height)
  bmp.close?.()
  return canvas.toDataURL('image/jpeg', quality)
}

export function splitDataUrl(url: string): { media_type: string; data: string } {
  const m = /^data:([^;]+);base64,(.*)$/.exec(url)
  return m ? { media_type: m[1], data: m[2] } : { media_type: 'image/jpeg', data: url }
}
