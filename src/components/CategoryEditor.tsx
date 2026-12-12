import { useRef, useState } from 'react'
import { useData } from '../data/store'
import { Sheet } from './Sheet'
import { CatGlyph, ICON_LIBRARY } from './CatGlyph'
import { PALETTE, PALETTE_LABEL } from '../lib/defaults'
import { EMOJI_CHOICES, firstGrapheme, iconKind, iconToSave, photoToIcon } from '../lib/catIcon'
import { EXTRA_COLORS, customColor, dotOf, hexOf, isCustomColor } from '../lib/catColor'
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
  const colorRef = useRef<HTMLInputElement>(null)
  const subsNow = cat ? data.categories.filter((c) => c.parent_id === cat.id).sort((a, b) => a.sort - b.sort) : []
  const [subs, setSubs] = useState<SubDraft[]>(subsNow.map((s) => ({ id: s.id, name: s.name, isNew: false, removed: false })))
  const used = (id: string) => data.transactions.some((t) => t.category_id === id)
  const usedHere = cat ? [cat.id, ...subsNow.map((s) => s.id)].some(used) : false
  const shown = iconToSave(icon, name)

  async function save() {
    const n = name.trim()
    if (!n) return
    const majorId = cat?.id ?? newId()
    const siblings = data.categories.filter((c) => c.kind === kind && !c.parent_id)
    await saveCategory({
      ...(cat ?? { id: majorId, kind, parent_id: null, sort: Math.max(-1, ...siblings.map((s) => s.sort)) + 1, last_account_id: null }),
      name: n, icon: iconToSave(icon, n), color,
    } as Category)
    let sort = Math.max(-1, ...subsNow.map((s) => s.sort)) + 1
    for (const d of subs) {
      const nm = d.name.trim()
      const old = subsNow.find((s) => s.id === d.id)
      if (d.removed) { if (old && !used(old.id)) await deleteCategory(old.id); continue }
      if (!nm) continue
      if (d.isNew) await saveCategory({ id: d.id, kind, parent_id: majorId, name: nm, icon: firstGrapheme(nm), color, sort: sort++, last_account_id: null })
      else if (old && (old.name !== nm || old.color !== color)) await saveCategory({ ...old, name: nm, color })
    }
    onClose()
  }

  return (
    <Sheet title={cat ? '编辑分类' : '新分类'} onClose={onClose}>
      <div className="card form" style={{ '--cat-dot': dotOf(color) } as CSSProperties}>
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
          {PALETTE.map((p) => (
            <button key={p} type="button" className={`swatch cat-${p}`} aria-pressed={color === p} aria-label={PALETTE_LABEL[p]} onClick={() => setColor(p)} />
          ))}
          {EXTRA_COLORS.map((h) => {
            const c = customColor(h)
            return <button key={c} type="button" className="swatch" style={{ background: h }} aria-pressed={color === c} aria-label={h} onClick={() => setColor(c)} />
          })}
          <button type="button" className="swatch any" aria-label="自己选颜色" aria-pressed={isCustomColor(color) && !EXTRA_COLORS.map(customColor).includes(color)}
            style={isCustomColor(color) && !EXTRA_COLORS.map(customColor).includes(color) ? { background: hexOf(color) } : undefined}
            onClick={() => colorRef.current?.click()}>
            <span>自选</span>
          </button>
          <input ref={colorRef} type="color" hidden value={isCustomColor(color) ? hexOf(color) : '#ff7aa2'} onChange={(e) => setColor(customColor(e.target.value))} />
        </div>

        <span className="label">小类</span>
        <div className="sub-edit">
          {subs.map((d, i) => d.removed ? null : (
            <div key={d.id} className="row" style={{ gap: 6 }}>
              <input className="field grow" value={d.name} placeholder="小类名字" onChange={(e) => setSubs(subs.map((x, j) => j === i ? { ...x, name: e.target.value } : x))} />
              {!d.isNew && used(d.id)
                ? <span className="label" style={{ whiteSpace: 'nowrap' }}>有记录</span>
                : <button type="button" className="chip" aria-label="删除这个小类" onClick={() => setSubs(subs.map((x, j) => j === i ? { ...x, removed: true } : x))}>删除</button>}
            </div>
          ))}
          <button type="button" className="chip" style={{ alignSelf: 'flex-start' }} onClick={() => setSubs([...subs, { id: newId(), name: '', isNew: true, removed: false }])}>+ 加小类</button>
        </div>

        <button type="button" className="pill accent" onClick={save} disabled={!name.trim()}>保存</button>
        {cat && (usedHere
          ? <div className="label">这个分类已经有记录了，不能删除（可以改名）。</div>
          : <button type="button" className="pill danger-text" onClick={async () => {
              if (!window.confirm(`删除「${cat.name}」和它下面的小类？`)) return
              await deleteCategory(cat.id)
              onClose()
            }}>删除这个分类</button>)}
      </div>
    </Sheet>
  )
}
