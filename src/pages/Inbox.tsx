import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useData } from '../data/store'
import { PageHead } from '../components/PageHead'
import { EventSheet, TodoSheet } from '../components/ItemForms'
import { GUESS_LABEL, type GuessType, type UnsureAction } from '../lib/ai'
import { klParts, shortDateZh } from '../lib/dates'
import { formatMoney } from '../lib/money'
import { supabase } from '../lib/supabase'
import { PHOTO_BUCKET } from '../data/intake'
import type { Currency, Intake } from '../lib/types'

type Target = 'expense' | 'income' | 'event' | 'todo'
interface Sorting { intake: Intake; index: number | 'all'; target: 'event' | 'todo'; fields: Record<string, unknown> }

const str = (v: unknown) => (typeof v === 'string' && v ? v : undefined)

function fieldSummary(f: Record<string, unknown>): string {
  const parts: string[] = []
  if (str(f.title) || str(f.note)) parts.push(String(f.title ?? f.note))
  const amt = typeof f.amount_minor === 'number' ? f.amount_minor : null
  if (amt) parts.push(formatMoney(amt, (str(f.currency) as Currency) ?? 'MYR'))
  const date = str(f.date) ?? str(f.occurred_on) ?? str(f.due_date)
  if (date) parts.push(shortDateZh(date))
  if (str(f.time)) parts.push(String(f.time))
  if (str(f.starts_at)) { const p = klParts(String(f.starts_at)); parts.push(`${shortDateZh(p.date)} ${p.time}`) }
  return parts.join(' · ')
}

function Photo({ path }: { path: string }) {
  const [url, setUrl] = useState(path.startsWith('data:') ? path : null)
  useEffect(() => {
    if (path.startsWith('data:') || !supabase) return
    // private bucket: short-lived signed link
    supabase.storage.from(PHOTO_BUCKET).createSignedUrl(path, 600).then(({ data }) => setUrl(data?.signedUrl ?? null))
  }, [path])
  return url ? <img className="intake-photo" src={url} alt="原始照片" /> : null
}

export function Inbox() {
  const { data, ready, del, resolveIntake } = useData()
  const nav = useNavigate()
  const [sorting, setSorting] = useState<Sorting | null>(null)
  if (!ready) return <div className="page" />
  const list = data.intakes.filter((i) => i.status !== 'applied').sort((a, b) => b.created_at.localeCompare(a.created_at))

  function go(intake: Intake, index: number | 'all', target: Target, fields: Record<string, unknown>) {
    if (target === 'event' || target === 'todo') {
      setSorting({ intake, index, target, fields })
      return
    }
    const q = new URLSearchParams({ kind: target, intake: intake.id, idx: index === 'all' ? '0' : String(index) })
    if (typeof fields.amount_minor === 'number') q.set('amount', String(fields.amount_minor))
    const date = str(fields.date) ?? str(fields.occurred_on)
    if (date) q.set('date', date)
    const note = str(fields.note) ?? str(fields.title) ?? (index === 'all' ? intake.raw_text ?? undefined : undefined)
    if (note) q.set('note', note.slice(0, 60))
    if (str(fields.account_id)) q.set('acc', String(fields.account_id))
    if (str(fields.category_id)) q.set('cat', String(fields.category_id))
    nav(`/ledger/new?${q}`)
  }

  const targets: Target[] = ['expense', 'event', 'todo', 'income']

  return (
    <div className="page">
      <PageHead title="待整理" back />
      {list.length === 0 && <div className="card empty">都整理好了</div>}
      {list.map((it) => {
        const guesses = (it.ai_actions ?? []).map((a, i) => ({ a: a as UnsureAction | null, i })).filter((x) => x.a)
        const t = klParts(it.created_at)
        return (
          <div key={it.id} className="card form">
            <div className="between">
              <span className="label">{shortDateZh(t.date)} {t.time}</span>
              <button type="button" className="chip" style={{ height: 26 }} onClick={async () => { if (window.confirm('删除这条随手记？')) await del('intakes', it.id) }}>删除</button>
            </div>
            {it.raw_text && <div className="intake-raw">{it.raw_text}</div>}
            {it.photo_path && <Photo path={it.photo_path} />}
            {it.error && <div className="label">{it.error}</div>}

            {guesses.map(({ a, i }) => {
              const g = (a!.guess_type ?? null) as GuessType | null
              const fields = { ...(a!.fields ?? {}), title: (a!.fields as Record<string, unknown>)?.title ?? it.raw_text }
              return (
                <div key={i} className="guess">
                  <span className="k">AI 猜：{g ? GUESS_LABEL[g] : '不确定'}{a!.reason ? ` · ${a!.reason}` : ''}</span>
                  {fieldSummary(a!.fields ?? {}) && <span className="f">{fieldSummary(a!.fields ?? {})}</span>}
                  <div className="btn-row">
                    {g && g !== 'other' && <button type="button" className="pill accent" onClick={() => go(it, i, g, fields)}>确认 / 修改</button>}
                    {targets.filter((x) => x !== g).map((x) => (
                      <button key={x} type="button" className="pill" style={{ background: 'var(--card)' }} onClick={() => go(it, i, x, fields)}>改成{GUESS_LABEL[x]}</button>
                    ))}
                    <button type="button" className="pill" style={{ background: 'var(--card)' }} onClick={() => resolveIntake(it.id, i)}>不要了</button>
                  </div>
                </div>
              )
            })}
            {guesses.length === 0 && (
              <div className="btn-row">
                {targets.map((x) => (
                  <button key={x} type="button" className="pill" style={{ background: 'var(--chip)' }} onClick={() => go(it, 'all', x, { title: it.raw_text })}>记成{GUESS_LABEL[x]}</button>
                ))}
              </div>
            )}
          </div>
        )
      })}

      {sorting?.target === 'event' && (
        <EventSheet
          event={null}
          initial={{ title: str(sorting.fields.title), date: str(sorting.fields.date), start: str(sorting.fields.time), location: str(sorting.fields.location) }}
          fromIntake={sorting.intake.id}
          onSaved={sortedInto}
          onClose={() => setSorting(null)}
        />
      )}
      {sorting?.target === 'todo' && (
        <TodoSheet
          todo={null}
          initial={{ title: str(sorting.fields.title), date: str(sorting.fields.date) ?? str(sorting.fields.due_date), time: str(sorting.fields.time) }}
          fromIntake={sorting.intake.id}
          onSaved={sortedInto}
          onClose={() => setSorting(null)}
        />
      )}
    </div>
  )

  async function sortedInto() {
    if (sorting) await resolveIntake(sorting.intake.id, sorting.index)
  }
}
