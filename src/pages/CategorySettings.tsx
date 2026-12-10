import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useData } from '../data/store'
import { PageHead } from '../components/PageHead'
import { Sheet } from '../components/Sheet'
import { IconDown, IconUp } from '../components/Icons'
import { PALETTE, PALETTE_LABEL, type PaletteKey } from '../lib/defaults'
import { newId } from '../data/backend'
import type { Category, CategoryKind } from '../lib/types'

type Editing = { cat: Category | null; kind: CategoryKind; parent: Category | null }

export function CategorySettings() {
  const { data, saveCategory } = useData()
  const [params] = useSearchParams()
  const [kind, setKind] = useState<CategoryKind>(params.get('kind') === 'income' ? 'income' : 'expense')
  const [editing, setEditing] = useState<Editing | null>(null)
  const cats = data.categories
  const majors = cats.filter((c) => c.kind === kind && !c.parent_id).sort((a, b) => a.sort - b.sort)

  async function move(list: Category[], c: Category, dir: -1 | 1) {
    const i = list.findIndex((x) => x.id === c.id)
    if (!list[i + dir]) return
    const re = [...list]
    ;[re[i], re[i + dir]] = [re[i + dir], re[i]]
    for (const [k, x] of re.entries()) if (x.sort !== k) await saveCategory({ ...x, sort: k })
  }

  return (
    <div className="page">
      <PageHead title="分类和小类" back={true} right={<button type="button" className="pill" onClick={() => setEditing({ cat: null, kind, parent: null })}>+ 大类</button>} />
      <div className="seg" role="group" aria-label="支出或收入">
        <button type="button" aria-pressed={kind === 'expense'} onClick={() => setKind('expense')}>支出</button>
        <button type="button" aria-pressed={kind === 'income'} onClick={() => setKind('income')}>收入</button>
      </div>
      {majors.map((m) => {
        const subs = cats.filter((c) => c.parent_id === m.id).sort((a, b) => a.sort - b.sort)
        return (
          <div key={m.id} className={`card cat-${m.color}`} style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div className="row">
              <span className="cat-icon">{m.icon || m.name[0]}</span>
              <button type="button" className="grow" style={{ background: 'none', border: 0, textAlign: 'left', fontSize: 15, fontWeight: 800, padding: 0 }} onClick={() => setEditing({ cat: m, kind, parent: null })}>{m.name}</button>
              <button type="button" className="back" style={{ width: 30, height: 30, background: 'var(--card-soft)' }} aria-label={`${m.name} 上移`} onClick={() => move(majors, m, -1)}><IconUp /></button>
              <button type="button" className="back" style={{ width: 30, height: 30, background: 'var(--card-soft)' }} aria-label={`${m.name} 下移`} onClick={() => move(majors, m, 1)}><IconDown /></button>
            </div>
            <div className="chips">
              {subs.map((s) => (
                <button key={s.id} type="button" className={`sub-chip cat-${m.color}`} onClick={() => setEditing({ cat: s, kind, parent: m })}>{s.name}</button>
              ))}
              <button type="button" className="chip" style={{ height: 30 }} onClick={() => setEditing({ cat: null, kind, parent: m })}>+ 小类</button>
            </div>
          </div>
        )
      })}
      {editing && <CategorySheet {...editing} onClose={() => setEditing(null)} />}
    </div>
  )
}

function CategorySheet({ cat, kind, parent, onClose }: Editing & { onClose: () => void }) {
  const { data, saveCategory, deleteCategory } = useData()
  const [name, setName] = useState(cat?.name ?? '')
  const [icon, setIcon] = useState(cat?.icon ?? '')
  const [color, setColor] = useState<string>(cat?.color ?? parent?.color ?? 'stone')
  const isSub = !!parent
  const siblings = data.categories.filter((c) => c.kind === kind && c.parent_id === (parent?.id ?? null))
  const ids = cat ? [cat.id, ...data.categories.filter((c) => c.parent_id === cat.id).map((c) => c.id)] : []
  const usedCount = data.transactions.filter((t) => t.category_id && ids.includes(t.category_id)).length

  async function save() {
    const n = name.trim()
    if (!n) return
    const base: Category = cat ?? {
      id: newId(), kind, parent_id: parent?.id ?? null, name: n, icon: '', color, sort: Math.max(-1, ...siblings.map((s) => s.sort)) + 1, last_account_id: null,
    }
    await saveCategory({ ...base, name: n, icon: (icon.trim() || n)[0], color: isSub ? parent!.color : color })
    if (cat && !isSub && cat.color !== color) {
      // 小类 follow the colour of their 大类
      for (const s of data.categories.filter((c) => c.parent_id === cat.id)) await saveCategory({ ...s, color })
    }
    onClose()
  }

  return (
    <Sheet title={cat ? `编辑${isSub ? '小类' : '大类'}` : isSub ? `在「${parent!.name}」下加小类` : '新大类'} onClose={onClose}>
      <div className="card form">
        <label>名称<input className="field" value={name} onChange={(e) => setName(e.target.value)} autoFocus={!cat} /></label>
        {!isSub && (
          <>
            <label>图标字（一个字，例如「餐」）<input className="field" maxLength={2} value={icon} onChange={(e) => setIcon(e.target.value)} placeholder={name[0] ?? ''} /></label>
            <span className="label">颜色</span>
            <div className="chips">
              {PALETTE.map((p: PaletteKey) => (
                <button key={p} type="button" className={`sub-chip cat-${p}`} aria-pressed={color === p} onClick={() => setColor(p)}>{PALETTE_LABEL[p]}</button>
              ))}
            </div>
          </>
        )}
        <button type="button" className="pill accent" onClick={save} disabled={!name.trim()}>保存</button>
        {cat && (
          usedCount > 0 ? (
            <div className="label" style={{ lineHeight: 1.5 }}>已经有 {usedCount} 笔记录用了这个分类，所以不能删除（可以改名）。</div>
          ) : (
            <button type="button" className="pill danger-text" onClick={async () => {
              if (!window.confirm(`删除「${cat.name}」${isSub ? '' : '和它下面的小类'}？`)) return
              await deleteCategory(cat.id)
              onClose()
            }}>删除</button>
          )
        )}
      </div>
    </Sheet>
  )
}
