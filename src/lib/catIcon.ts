/**
 * 分类图标存在 category.icon 这一个字段里：
 *   '餐'            一个字（默认 = 名字第一个字）
 *   '🍜'            一个 emoji
 *   'lu:Utensils'   内置图标库里的一个图标
 *   'img:data:…'    自己上传的小图片（已经缩到 128px）
 */

const PICTO = /\p{Extended_Pictographic}/u

export type IconKind = 'text' | 'emoji' | 'lib' | 'img'

export function iconKind(icon: string | null | undefined): IconKind {
  if (!icon) return 'text'
  if (icon.startsWith('lu:')) return 'lib'
  if (icon.startsWith('img:')) return 'img'
  return PICTO.test(icon) ? 'emoji' : 'text'
}

export function isEmojiIcon(icon: string | null | undefined): boolean {
  return iconKind(icon) === 'emoji'
}

/** The first visible character (keeps multi-part emoji like 👩‍⚕️ whole). */
export function firstGrapheme(s: string): string {
  const t = s.trim()
  if (!t) return ''
  const Seg = (Intl as unknown as { Segmenter?: new (l?: string, o?: { granularity: string }) => { segment: (x: string) => Iterable<{ segment: string }> } }).Segmenter
  if (Seg) for (const part of new Seg(undefined, { granularity: 'grapheme' }).segment(t)) return part.segment
  return Array.from(t)[0]
}

/** What to store for a 字 or emoji: one character; empty = first 字 of the name. */
export function iconToSave(input: string, name: string): string {
  if (input.startsWith('lu:') || input.startsWith('img:')) return input
  return firstGrapheme(input) || firstGrapheme(name)
}

/** Quick picks; the 自己打 box opens the phone's own emoji keyboard for anything else. */
export const EMOJI_CHOICES = [
  '🍜', '🍱', '🍔', '☕', '🧋', '🍰', '🛒', '🛍️', '👗', '💄',
  '🚗', '🚌', '⛽', '🅿️', '✈️', '🏠', '💡', '📱', '💻', '🎮',
  '🎬', '🎤', '📚', '✏️', '🎓', '💊', '🏥', '🐶', '🎁', '💐',
  '💰', '💵', '🧧', '💳', '📈', '🏦', '🧾', '🔁', '❤️', '⭐',
]

/** Shrinks a picked photo to a 128×128 square (centre crop) and returns 'img:data:…'. */
export async function photoToIcon(file: File): Promise<string> {
  const url = URL.createObjectURL(file)
  try {
    const img = await new Promise<HTMLImageElement>((ok, bad) => {
      const i = new Image()
      i.onload = () => ok(i)
      i.onerror = bad
      i.src = url
    })
    const size = 128
    const side = Math.min(img.naturalWidth, img.naturalHeight)
    const c = document.createElement('canvas')
    c.width = size
    c.height = size
    const ctx = c.getContext('2d')!
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(0, 0, size, size)
    ctx.drawImage(img, (img.naturalWidth - side) / 2, (img.naturalHeight - side) / 2, side, side, 0, 0, size, size)
    return 'img:' + c.toDataURL('image/jpeg', 0.82)
  } finally {
    URL.revokeObjectURL(url)
  }
}
