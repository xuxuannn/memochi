import { useEffect, useMemo, useRef, useState } from 'react'
import { useData } from '../data/store'
import { useToast } from './UndoToast'
import { IconCamera, IconSend } from './Icons'
import { newId } from '../data/backend'
import { createCloudSender, intakeFromQueued, submitIntake } from '../data/intake'
import { compressImage, enqueueIntake, flushQueue } from '../lib/intakeQueue'
import { describeAction } from '../lib/ai'
import { supabase } from '../lib/supabase'

/** The AI 随手记 input: type (or dictate with the keyboard mic) or take a photo. */
export function AiBar() {
  const { backendKind, put, del, reload, today, data } = useData()
  const toast = useToast()
  const [text, setText] = useState('')
  const [photo, setPhoto] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)
  const send = useMemo(() => (supabase ? createCloudSender(supabase) : undefined), [])
  const catName = (id: string) => data.categories.find((c) => c.id === id)?.name

  async function pickPhoto(f: File | undefined) {
    if (!f) return
    try {
      setPhoto(await compressImage(f))
    } catch {
      toast('这张照片读不了，换一张试试')
    }
  }

  async function submit() {
    if (busy || (!text.trim() && !photo)) return
    setBusy(true)
    const q = { id: newId(), text: text.trim() || null, photo, client_now: new Date().toISOString() }
    try {
      const r = await submitIntake(q, { kind: backendKind, send, enqueue: enqueueIntake, saveIntake: (i) => put('intakes', i) })
      setText('')
      setPhoto(null)
      if (r.status === 'queued') toast('现在没网，先存在手机里，联网后自动送出')
      else if (r.status === 'inbox') {
        await reload()
        toast(r.reason === 'local' ? '已放进待整理（试用模式没有 AI）' : 'AI 出了点问题，原文已放进待整理')
      } else {
        await reload()
        const { applied, inbox_count } = r.outcome
        const undo = applied.length
          ? async () => { for (const a of applied) await del(a.table, a.id) }
          : undefined
        const first = applied.length === 1 ? describeAction(applied[0].action, today, catName) : applied.length ? `已加 ${applied.length} 条记录` : ''
        const tail = inbox_count ? `${first ? '，' : ''}${inbox_count} 条放进了待整理` : ''
        toast(first + tail || '已收到', undo)
      }
    } finally {
      setBusy(false)
    }
  }

  return (
    <form className={`aibar ${busy ? 'busy' : ''}`} onSubmit={(e) => { e.preventDefault(); void submit() }}>
      <input
        aria-label="丢给 AI" placeholder={busy ? 'AI 正在看…' : '丢给 AI… 午餐 12.5 TNG'} value={text} disabled={busy}
        onChange={(e) => setText(e.target.value)} enterKeyHint="send"
      />
      {photo && <img className="thumb" src={photo} alt="要发送的照片" onClick={() => setPhoto(null)} />}
      <button type="button" className="round" aria-label="拍照" onClick={() => fileRef.current?.click()} disabled={busy}><IconCamera /></button>
      <input ref={fileRef} type="file" accept="image/*" capture="environment" hidden onChange={(e) => { void pickPhoto(e.target.files?.[0]); e.target.value = '' }} />
      <button type="submit" className="round go" aria-label="发送" disabled={busy || (!text.trim() && !photo)}><IconSend /></button>
    </form>
  )
}

/** Sends what was queued offline, on start and whenever the phone comes back online. */
export function QueueFlusher() {
  const api = useData()
  const toast = useToast()
  const ref = useRef({ put: api.put, reload: api.reload, toast })
  ref.current = { put: api.put, reload: api.reload, toast }
  const { backendKind } = api
  useEffect(() => {
    if (backendKind !== 'supabase' || !supabase) return
    const send = createCloudSender(supabase)
    const run = async () => {
      const r = await flushQueue(async (q) => { await send(q) }, {
        onGiveUp: (q, e) => ref.current.put('intakes', { ...intakeFromQueued(q, 'failed', `AI 出错：${(e as Error)?.message ?? e}`), photo_path: null }),
      })
      if (r.sent) {
        await ref.current.reload()
        ref.current.toast(`离线时记的 ${r.sent} 条已送出`)
      }
    }
    void run()
    window.addEventListener('online', run)
    return () => window.removeEventListener('online', run)
  }, [backendKind])
  return null
}
