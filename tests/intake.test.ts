import { submitIntake, type SubmitDeps } from '../src/data/intake'
import { OfflineError, type QueuedIntake } from '../src/lib/intakeQueue'
import type { Intake } from '../src/lib/types'

const q: QueuedIntake = { id: 'i1', text: '午餐 12.5 TNG', photo: null, client_now: '2026-12-10T04:00:00Z' }

function deps(send: SubmitDeps['send']) {
  const saved: Intake[] = []
  const queued: QueuedIntake[] = []
  const d: SubmitDeps = { kind: 'supabase', send, enqueue: async (x) => { queued.push(x) }, saveIntake: async (i) => { saved.push(i) } }
  return { d, saved, queued }
}

it('AI 请求失败时原文进入待整理', async () => {
  const { d, saved, queued } = deps(async () => { throw new Error('500 Internal') })
  const r = await submitIntake(q, d)
  expect(r).toEqual({ status: 'inbox', reason: 'failed' })
  expect(queued).toHaveLength(0)
  expect(saved[0]).toMatchObject({ id: 'i1', raw_text: '午餐 12.5 TNG', status: 'failed' })
})

it('offline input goes to the queue, not lost', async () => {
  const { d, saved, queued } = deps(async () => { throw new OfflineError() })
  expect(await submitIntake(q, d)).toEqual({ status: 'queued' })
  expect(queued.map((x) => x.id)).toEqual(['i1'])
  expect(saved).toHaveLength(0)
})

it('本机试用模式 saves straight to 待整理', async () => {
  const { d, saved } = deps(undefined)
  d.kind = 'local'
  expect(await submitIntake(q, d)).toEqual({ status: 'inbox', reason: 'local' })
  expect(saved[0].status).toBe('pending')
})
