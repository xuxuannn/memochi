import { useState } from 'react'
import { useData } from '../data/store'
import { PageHead } from '../components/PageHead'
import { CourseSheet } from '../components/ItemForms'
import { IconPlus } from '../components/Icons'
import type { Course } from '../lib/types'

const WD = ['一', '二', '三', '四', '五', '六', '日']

export function Courses() {
  const { data, ready, today } = useData()
  const [editing, setEditing] = useState<Course | 'new' | null>(null)
  if (!ready) return <div className="page" />
  const sorted = [...data.courses].sort((a, b) => a.weekday - b.weekday || a.start_time.localeCompare(b.start_time))
  return (
    <div className="page">
      <PageHead title="课表" back right={<button type="button" className="pill ink" onClick={() => setEditing('new')}><IconPlus />新课程</button>} />
      {sorted.length === 0 && <div className="card empty">还没有课。加了之后，学期里每周都会出现在日历上。</div>}
      {WD.map((w, i) => {
        const list = sorted.filter((c) => c.weekday === i + 1)
        if (!list.length) return null
        return (
          <div key={w} className="card" style={{ padding: '10px 14px' }}>
            <div className="section-title"><span>周{w}</span></div>
            {list.map((c) => (
              <button key={c.id} type="button" className="list-row" onClick={() => setEditing(c)}>
                <span className={`cat-icon cat-${c.color}`} style={{ width: 6, height: 32, borderRadius: 3, background: 'var(--cat-fg)' }} />
                <span className="grow">
                  <span className="t">{c.title}</span>
                  <span className="s">{c.start_time}–{c.end_time}{c.location ? ` · ${c.location}` : ''}</span>
                </span>
                <span className={`label ${today > c.term_end ? 'danger-text' : ''}`}>{today > c.term_end ? '学期已结束' : `到 ${c.term_end.slice(5).replace('-', '/')}`}</span>
              </button>
            ))}
          </div>
        )
      })}
      {editing && <CourseSheet course={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />}
    </div>
  )
}
