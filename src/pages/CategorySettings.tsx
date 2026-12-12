import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useData } from '../data/store'
import { PageHead } from '../components/PageHead'
import { Sheet } from '../components/Sheet'
import { SortableList, useLongPress } from '../components/Sortable'
import { resort } from '../lib/reorder'
import { PALETTE, PALETTE_LABEL, type PaletteKey } from '../lib/defaults'
import { newId } from '../data/backend'
import { CatGlyph } from '../components/CatGlyph'
import { CategoryEditor } from '../components/CategoryEditor'
import type { Category, CategoryKind } from '../lib/types'

type Editing = { cat: Category | null; kind: CategoryKind; parent: Category | null }

export function CategorySettings() {
  const { data, saveCategory } = useData()
  const [params] = useSearchParams()
  const [kind, setKind] = useState<CategoryKind>(params.get('kind') === 'income' ? 'income' : 'expense')
  const [editing, setEditing] = useState<Editing | null>(null)
  const cats = data.categories
  const majors = cats.filter((c) => c.kind === kind && !c.parent_id).sort((a, b) => a.sort - b.sort)

  const [sorting, setSorting] = useState<'majors' | string | null>(null)
  const press = useLongPress(() => setSorting('majors'))

  async function reorder(ordered: Category[]) {
    for (const x of resort(ordered)) await saveCategory(x)
  }

  return (
    <div className="page">
      <PageHead title="分类和小类" back={true} right={
        <div className="row" style={{ gap: 6 }}>
          <button type="button" className={`pill${sorting ? ' ink' : ''}`} onClick={() => setSorting(sorting ? null : 'majors')}>{sorting ? '完成' : '排序'}</button>
          {!sorting && <button type="button" className="pill" onClick={() => setEditing({ cat: null, kind, parent: null })}>+ 大类</button>}
        </div>
      } />
      <div className="seg" role="group" aria-label="支出或收入">
        <button type="button" aria-pressed={kind === 'expense'} onClick={() => setKind('expense')}>支出</button>
        <button type="button" aria-pressed={kind === 'income'} onClick={() => setKind('income')}>收入</button>
      </div>
      {sorting === 'majors' && (
        <>
          <div className="sort-hint">按住右边的 ≡ 上下拖动。记账页的分类卡片会按这个顺序排。</div>
          <div className="card" style={{ padding: '6px 8px 6px 14px' }}>
            <SortableList
              items={majors}
              keyOf={(c) => c.id}
              label={(c) => c.name}
              onReorder={reorder}
              render={(c) => (
                <div className={`list-row cat-${c.color}`}>
                  <span className="cat-icon"><CatGlyph icon={c.icon} name={c.name} size={16} /></span>
                  <span className="grow t">{c.name}</span>
                  <span className="s">{cats.filter((x) => x.parent_id === c.id).length} 个小类</span>
                </div>
              )}
            />
          </div>
        </>
      )}
      {sorting && sorting !== 'majors' && (() => {
        const m = majors.find((x) => x.id === sorting)
        if (!m) return null
        const subs = cats.filter((c) => c.parent_id === m.id).sort((a, b) => a.sort - b.sort)
        return (
          <>
            <div className="sort-hint">「{m.name}」的小类：按住 ≡ 拖动。记一笔时小类按这个顺序出现。</div>
            <div className="card" style={{ padding: '6px 8px 6px 14px' }}>
              <SortableList
                items={subs}
                keyOf={(c) => c.id}
                label={(c) => c.name}
                onReorder={reorder}
                render={(c) => (
                  <div className="list-row"><span className={`sub-chip cat-${m.color}`}>{c.name}</span></div>
                )}
              />
            </div>
          </>
        )
      })()}
      {!sorting && <div className="sort-hint">点名字修改 · 长按卡片可以排序</div>}
      {!sorting && majors.map((m) => {
        const subs = cats.filter((c) => c.parent_id === m.id).sort((a, b) => a.sort - b.sort)
        return (
          <div key={m.id} className={`card cat-${m.color} no-select`} style={{ display: 'flex', flexDirection: 'column', gap: 8 }} {...press}>
            <div className="row">
              <span className="cat-icon"><CatGlyph icon={m.icon} name={m.name} size={16} /></span>
              <button type="button" className="grow" style={{ background: 'none', border: 0, textAlign: 'left', fontSize: 15, fontWeight: 800, padding: 0 }} onClick={() => { if (!press.wasLongPress()) setEditing({ cat: m, kind, parent: null }) }}>{m.name}</button>
              {subs.length > 1 && <button type="button" className="chip" style={{ height: 28 }} onClick={() => setSorting(m.id)}>小类排序</button>}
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
      {editing && (editing.parent
        ? <CategorySheet {...editing} onClose={() => setEditing(null)} />
        : <CategoryEditor cat={editing.cat} kind={editing.kind} onClose={() => setEditing(null)} />)}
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
