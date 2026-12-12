import { useData } from '../data/store'
import { customColorCss } from '../lib/catColor'

/** Puts the CSS for her own picked category colours on the page. */
export function CustomCatColors() {
  const { data } = useData()
  const css = customColorCss(data.categories.map((c) => c.color))
  return css ? <style>{css}</style> : null
}
