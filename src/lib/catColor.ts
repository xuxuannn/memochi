/**
 * 分类颜色：预设名字（peach、blue…，在 tokens.css 里），
 * 或者自己选的颜色，存成 'c-rrggbb'，这样 className `cat-${color}` 到处照样能用
 * （CustomCatColors 会给它生成 CSS）。
 */

export function isCustomColor(color: string | null | undefined): boolean {
  return !!color && /^c-[0-9a-f]{6}$/.test(color)
}

export function customColor(hex: string): string {
  return 'c-' + hex.replace('#', '').toLowerCase().slice(0, 6)
}

export function hexOf(color: string): string {
  return '#' + color.slice(2)
}

/** CSS for every custom colour in use: same variables the preset colours have. */
export function customColorCss(colors: Iterable<string>): string {
  const out: string[] = []
  for (const c of new Set(colors)) {
    if (!isCustomColor(c)) continue
    const h = hexOf(c)
    out.push(
      `:root,[data-theme='light']{--cat-${c}-bg:color-mix(in srgb,${h} 24%,#fff);--cat-${c}-fg:color-mix(in srgb,${h} 72%,#000)}`,
      `[data-theme='dark']{--cat-${c}-bg:color-mix(in srgb,${h} 28%,#262124);--cat-${c}-fg:color-mix(in srgb,${h} 55%,#fff)}`,
      `.cat-${c}{--cat-bg:var(--cat-${c}-bg);--cat-fg:var(--cat-${c}-fg);--cat-dot:${h}}`,
    )
  }
  return out.join('\n')
}

/** The bright middle colour of each named palette colour (same as --cat-dot in tokens.css). */
export const PALETTE_DOT: Record<string, string> = {
  peach: '#FF9F6E', blue: '#5B8DEF', mint: '#3DBE7E', pink: '#F07CA2', lilac: '#A07CF0', butter: '#F2BE2E',
  teal: '#2FB5A3', stone: '#A89B8C', coral: '#F2735F', orange: '#F59A2F', grape: '#B565D6', sage: '#8DAE5E',
}

export function dotOf(color: string): string {
  return isCustomColor(color) ? hexOf(color) : PALETTE_DOT[color] ?? '#A89B8C'
}

/** More ready-made colours besides the named palette (stored as custom). */
export const EXTRA_COLORS = [
  '#E8505B', '#FF7AA2', '#FF9F43', '#FFC93C', '#B5D334', '#4CC38A',
  '#20B2AA', '#38BDF8', '#4F7CF7', '#7C6CF2', '#C266E0', '#8D6E63',
  '#5C6B7A', '#2F3542',
]
