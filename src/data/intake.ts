// Sending one AI 随手记 entry: to the ai-intake Edge Function in cloud mode,
// straight to 待整理 in 本机试用模式, to the offline queue when there is no network.
import type { SupabaseClient } from '@supabase/supabase-js'
import type { Intake } from '../lib/types'
import type { DirectAction } from '../lib/ai'
import { OfflineError, splitDataUrl, type QueuedIntake } from '../lib/intakeQueue'

export const PHOTO_BUCKET = 'intake-photos'

/** What the Edge Function wrote. */
export interface IntakeOutcome {
  intake_id: string
  applied: { table: 'transactions' | 'events' | 'todos'; id: string; action: DirectAction }[]
  inbox_count: number
  failed?: boolean
}

export type Sender = (q: QueuedIntake) => Promise<IntakeOutcome>

export function createCloudSender(sb: SupabaseClient): Sender {
  return async (q) => {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) throw new OfflineError()
    let photo_path: string | null = null
    try {
      if (q.photo) {
        const { data: u } = await sb.auth.getUser()
        const { media_type, data } = splitDataUrl(q.photo)
        const bytes = Uint8Array.from(atob(data), (c) => c.charCodeAt(0))
        photo_path = `${u.user?.id}/${q.id}.jpg`
        const { error } = await sb.storage.from(PHOTO_BUCKET).upload(photo_path, bytes, { contentType: media_type, upsert: true })
        if (error) throw error
      }
      const { data, error } = await sb.functions.invoke<IntakeOutcome>('ai-intake', {
        body: { intake_id: q.id, text: q.text, photo_path, client_now: q.client_now },
      })
      if (error) throw error
      return data!
    } catch (e) {
      const name = (e as Error)?.name ?? ''
      if (name === 'FunctionsFetchError' || (e instanceof TypeError && /fetch|network/i.test(e.message))) throw new OfflineError()
      throw e
    }
  }
}

export interface SubmitDeps {
  kind: 'local' | 'supabase'
  send?: Sender
  enqueue: (q: QueuedIntake) => Promise<void>
  /** writes an intake row (used for 待整理 when AI is unavailable or fails) */
  saveIntake: (i: Intake) => Promise<void>
}

export type SubmitResult =
  | { status: 'done'; outcome: IntakeOutcome }
  | { status: 'queued' }
  | { status: 'inbox'; reason: 'local' | 'failed' }

export function intakeFromQueued(q: QueuedIntake, status: Intake['status'], error: string | null): Intake {
  return { id: q.id, raw_text: q.text, photo_path: q.photo, status, ai_actions: null, error, created_at: q.client_now }
}

/** Never loses the input: it is either processed, queued, or saved to 待整理. */
export async function submitIntake(q: QueuedIntake, deps: SubmitDeps): Promise<SubmitResult> {
  if (deps.kind === 'local' || !deps.send) {
    await deps.saveIntake(intakeFromQueued(q, 'pending', '本机试用模式没有 AI，请自己整理'))
    return { status: 'inbox', reason: 'local' }
  }
  try {
    const outcome = await deps.send(q)
    if (outcome.failed) return { status: 'inbox', reason: 'failed' }
    return { status: 'done', outcome }
  } catch (e) {
    if (e instanceof OfflineError) {
      await deps.enqueue(q)
      return { status: 'queued' }
    }
    // the photo stays out of the row in cloud mode (it may not have been uploaded)
    await deps.saveIntake({ ...intakeFromQueued(q, 'failed', `AI 出错：${(e as Error)?.message ?? e}`), photo_path: null })
    return { status: 'inbox', reason: 'failed' }
  }
}
