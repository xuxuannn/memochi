import { describe, it, expect } from 'vitest'
import { firstGrapheme, iconKind, iconToSave, isEmojiIcon } from '../src/lib/catIcon'
import { customColor, customColorCss, isCustomColor } from '../src/lib/catColor'

describe('category icon', () => {
  it('defaults to the first 字 of the name', () => {
    expect(iconToSave('', '餐饮')).toBe('餐')
    expect(iconToSave('吃', '餐饮')).toBe('吃')
  })
  it('keeps a whole emoji, even multi-part ones', () => {
    expect(iconToSave('🍜', '餐饮')).toBe('🍜')
    expect(firstGrapheme('👩‍⚕️看病')).toBe('👩‍⚕️')
  })
  it('tells emoji from 字', () => {
    expect(isEmojiIcon('🍜')).toBe(true)
    expect(isEmojiIcon('餐')).toBe(false)
    expect(isEmojiIcon('')).toBe(false)
  })
})

describe('icon kinds and custom colours', () => {
  it('knows library icons and photos', () => {
    expect(iconKind('lu:Utensils')).toBe('lib')
    expect(iconKind('img:data:image/jpeg;base64,xx')).toBe('img')
    expect(iconToSave('lu:Car', '交通')).toBe('lu:Car')
  })
  it('stores a picked colour as c-rrggbb and makes CSS for it', () => {
    expect(customColor('#FF7AA2')).toBe('c-ff7aa2')
    expect(isCustomColor('c-ff7aa2')).toBe(true)
    expect(isCustomColor('peach')).toBe(false)
    const css = customColorCss(['peach', 'c-ff7aa2', 'c-ff7aa2'])
    expect(css).toContain('.cat-c-ff7aa2{')
    expect(css.match(/\.cat-c-ff7aa2\{/g)?.length).toBe(1)
    expect(css).not.toContain('peach')
  })
})
