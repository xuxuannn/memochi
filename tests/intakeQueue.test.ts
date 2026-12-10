import { enqueueIntake, flushQueue, listQueue, OfflineError, type QueuedIntake } from '../src/lib/intakeQueue'

const item = (id: string, t = '2026-12-10T12:00:00Z'): QueuedIntake => ({ id, text: `午餐 ${id}`, photo: null, client_now: t })

beforeEach(async () => {
  // drain anything a previous test left behind
  await flushQueue(async () => {})
})

it('queues intake offline and flushes on reconnect', async () => {
  await enqueueIntake(item('a', '2026-12-10T12:00:00Z'))
  await enqueueIntake(item('b', '2026-12-10T12:05:00Z'))

  // still offline: nothing is lost
  const offline = await flushQueue(async () => { throw new OfflineError() })
  expect(offline).toEqual({ sent: 0, left: 2 })

  // back online: sent oldest first, queue emptied
  const sent: string[] = []
  const online = await flushQueue(async (q) => { sent.push(q.id) })
  expect(online).toEqual({ sent: 2, left: 0 })
  expect(sent).toEqual(['a', 'b'])
})

it('keeps an item that failed for another reason, then gives it up to 待整理', async () => {
  await enqueueIntake(item('c'))
  const gaveUp: string[] = []
  const boom = async () => { throw new Error('500') }
  const onGiveUp = async (q: QueuedIntake) => { gaveUp.push(q.text ?? '') }
  await flushQueue(boom, { maxAttempts: 2, onGiveUp })
  expect(await listQueue()).toHaveLength(1)
  await flushQueue(boom, { maxAttempts: 2, onGiveUp })
  expect(await listQueue()).toHaveLength(0)
  expect(gaveUp).toEqual(['午餐 c'])
})
