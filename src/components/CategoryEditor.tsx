import { useRef, useState } from 'react'
import { useData } from '../data/store'
import { Sheet } from './Sheet'
import { SortableList } from './Sortable'
import { CatGlyph, ICON_LIBRARY } from './CatGlyph'
import { EMOJI_CHOICES, firstGrapheme, iconKind, iconToSave, photoToIcon } from '../lib/catIcon'
import { BASIC_COLORS, COLOR_GRID, customColor, dotOf } from '../lib/catColor'
import type { CSSProperties } from 'react'
import { newId } from '../data/backend'
import type { Category, CategoryKind } from '../lib/types'

type SubDraft = { id: string; name: string; isNew: boolean; removed: boolean }

/**
 * 编辑一个大类：名字、图标（字 / 图标库 / emoji / 照片）、颜色（预设 + 自选）、小类。
 * cat = null 时是新建大类。
 */
export function CategoryEditor({ cat, kind, onClose }: { cat: Category | null; kind: CategoryKind; onClose: () => void }) {
  const { data, saveCategory, deleteCategory } = useData()
  const [name, setName] = useState(cat?.name ?? '')
  const [icon, setIcon] = useState(cat?.icon ?? '')
  const [color, setColor] = useState<string>(cat?.color ?? 'peach')
  const [tab, setTab] = useState<'text' | 'lib' | 'emoji' | 'img'>(() => {
    const k = iconKind(cat?.icon)
    return k === 'text' ? 'lib' : k
  })
  const [picking, setPicking] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)
  const [gridOpen, setGridOpen] = useState(false)
  const inRow = BASIC_COLORS.some((b) => b.key === color)
  const subsNow = cat ? data.categories.filter((c) => c.parent_id === cat.id).sort((a, b) => a.sort - b.sort) : []
  const [subs, setSubs] = useState<SubDraft[]>(subsNow.map((s) => ({ id: s.id, name: s.name, isNew: false, removed: false })))
  const used = (id: string) => data.transactions.some((t) => t.category_id === id)
  const shown = iconToSave(icon, name)
  const visibleSubs = subs.filter((d) => !d.removed)
  const [note, setNote] = useState('')

  async function save() {
    const n = name.trim()
    if (!n) return
    const majorId = cat?.id ?? newId()
    const siblings = data.categories.filter((c) => c.kind === kind && !c.parent_id)
    await saveCategory({
      ...(cat ?? { id: majorId, kind, parent_id: null, sort: Math.max(-1, ...siblings.map((s) => s.sort)) + 1, last_account_id: null }),
      name: n, icon: iconToSave(icon, n), color,
    } as Category)
    // 小类按列表里的顺序存 sort
    let sort = 0
    for (const d of subs) {
      const nm = d.name.trim()
      const old = subsNow.find((s) => s.id === d.id)
      if (d.removed) { if (old && !used(old.id)) await deleteCategory(old.id); continue }
      if (!nm) continue
      const at = sort++
      if (d.isNew) await saveCategory({ id: d.id, kind, parent_id: majorId, name: nm, icon: firstGrapheme(nm), color, sort: at, last_account_id: null })
      else if (old && (old.name !== nm || old.color !== color || old.sort !== at)) await saveCategory({ ...old, name: nm, color, sort: at })
    }
    onClose()
  }

  return (
    <Sheet title={cat ? '编辑分类' : '新分类'} onClose={onClose} className="fixed">
      <div className="cat-editor" style={{ '--cat-dot': dotOf(color) } as CSSProperties}>
      {/* 上面固定：图标、名字、颜色 */}
      <div className="card form cat-editor-top">
        <div className="row" style={{ gap: 12, alignItems: 'center' }}>
          <button type="button" className={`cat-preview cat-${color} k-${iconKind(shown)}`} aria-label="换图标" onClick={() => setPicking(!picking)}>
            <CatGlyph icon={shown} name={name || '?'} size={22} />
          </button>
          <label className="grow">名称<input className="field" value={name} onChange={(e) => setName(e.target.value)} autoFocus={!cat} placeholder="例如 餐饮" /></label>
        </div>
        <span className="label">点左边的图标可以换{picking ? '' : ' →'}</span>

        {picking && (
          <div className="icon-picker">
            <div className="seg" role="group" aria-label="图标类型">
              <button type="button" aria-pressed={tab === 'lib'} onClick={() => setTab('lib')}>图标</button>
              <button type="button" aria-pressed={tab === 'emoji'} onClick={() => setTab('emoji')}>Emoji</button>
              <button type="button" aria-pressed={tab === 'img'} onClick={() => setTab('img')}>照片</button>
              <button type="button" aria-pressed={tab === 'text'} onClick={() => setTab('text')}>字</button>
            </div>
            {tab === 'lib' && (
              <div className="icon-grid">
                {Object.keys(ICON_LIBRARY).map((k) => (
                  <button key={k} type="button" className={`cat-${color}`} aria-pressed={icon === `lu:${k}`} aria-label={k} onClick={() => setIcon(`lu:${k}`)}>
                    <CatGlyph icon={`lu:${k}`} name="" size={20} />
                  </button>
                ))}
              </div>
            )}
            {tab === 'emoji' && (
              <>
                <label>用手机的 emoji 键盘打一个<input className="field" value={iconKind(icon) === 'emoji' ? icon : ''} onChange={(e) => setIcon(firstGrapheme(e.target.value))} placeholder="😀" /></label>
                <div className="emoji-grid">
                  {EMOJI_CHOICES.map((e) => (
                    <button key={e} type="button" aria-pressed={icon === e} onClick={() => setIcon(e)}>{e}</button>
                  ))}
                </div>
              </>
            )}
            {tab === 'img' && (
              <>
                <input ref={fileRef} type="file" accept="image/*" hidden onChange={async (e) => { const f = e.target.files?.[0]; if (f) setIcon(await photoToIcon(f)); e.target.value = '' }} />
                <button type="button" className="pill" onClick={() => fileRef.current?.click()}>{iconKind(icon) === 'img' ? '换一张照片' : '从相册选一张照片'}</button>
                <span className="label">会自动裁成正方形、缩小。</span>
              </>
            )}
            {tab === 'text' && (
              <label>一个字（不填就用名字的第一个字）<input className="field" maxLength={2} value={iconKind(icon) === 'text' ? icon : ''} onChange={(e) => setIcon(e.target.value)} placeholder={name[0] ?? ''} /></label>
            )}
          </div>
        )}

        <span className="label">颜色</span>
        <div className="swatches">
          <button type="button" className="swatch any" aria-label="自己选颜色" aria-expanded={gridOpen} aria-pressed={!inRow}
            onClick={() => setGridOpen(!gridOpen)} />
          {BASIC_COLORS.map(({ key, label }) => (
            <button key={key} type="button" className="swatch" style={{ background: dotOf(key) }} aria-pressed={color === key} aria-label={label} onClick={() => setColor(key)} />
          ))}
        </div>
        {gridOpen && (
          <div className="color-grid" role="group" aria-label="自选颜色">
            {COLOR_GRID.flat().map((h) => {
              const c = customColor(h)
              return <button key={h} type="button" style={{ background: h }} aria-label={h} aria-pressed={color === c} onClick={() => setColor(c)} />
            })}
          </div>
        )}

      </div>

      {/* 中间可以滑动：小类（左边删除，右边 ≡ 拖动排序） */}
      <div className="sub-head">
        <span>小类</span>
        <button type="button" className="chip" onClick={() => setSubs([...subs, { id: newId(), name: '', isNew: true, removed: false }])}>+ 加小类</button>
      </div>
      <div className="sub-scroll card">
        {visibleSubs.length === 0 && <div className="empty">还没有小类</div>}
        <SortableList
          items={visibleSubs}
          keyOf={(d) => d.id}
          label={(d) => d.name || '小类'}
          onReorder={(ordered) => setSubs([...ordered, ...subs.filter((d) => d.removed)])}
          render={(d) => {
            const locked = !d.isNew && used(d.id)
            return (
              <div className="sub-row">
                <button type="button" className={`sub-del${locked ? ' locked' : ''}`} aria-label={locked ? `${d.name} 有记录，不能删除` : `删除 ${d.name}`}
                  onClick={() => { if (locked) setNote(`「${d.name}」已经有记录，不能删除（可以改名）`); else setSubs(subs.map((x) => x.id === d.id ? { ...x, removed: true } : x)) }}>
                  <span />
                </button>
                <input className="sub-name" value={d.name} placeholder="小类名字" size={Math.max(4, d.name.length + 1)}
                  autoFocus={d.isNew && !d.name}
                  onChange={(e) => setSubs(subs.map((x) => x.id === d.id ? { ...x, name: e.target.value } : x))} />
              </div>
            )
          }}
        />
      </div>
      {note && <div className="label" style={{ padding: '0 4px' }}>{note}</div>}

      {/* 最下面：保存 */}
      <div className="cat-editor-bottom">
        <button type="button" className="pill accent" onClick={save} disabled={!name.trim()}>保存</button>
      </div>
      </div>
    </Sheet>
  )
}
