import { describe, it, expect } from 'vitest'
import { resolveTheme, loadThemePref, saveThemePref } from '../src/lib/theme'

describe('resolveTheme', () => {
  it('follows the system when set to system', () => {
    expect(resolveTheme('system', true)).toBe('dark')
    expect(resolveTheme('system', false)).toBe('light')
  })
  it('respects a fixed preference', () => {
    expect(resolveTheme('light', true)).toBe('light')
    expect(resolveTheme('dark', false)).toBe('dark')
  })
})

describe('theme preference storage', () => {
  it('defaults to system and round-trips', () => {
    expect(loadThemePref()).toBe('system')
    saveThemePref('dark')
    expect(loadThemePref()).toBe('dark')
  })
})
