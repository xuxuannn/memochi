const base = { width: 20, height: 20, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.9, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, 'aria-hidden': true }

export const IconHome = () => <svg {...base}><path d="M4 11l8-7 8 7v9a1 1 0 01-1 1h-4v-6h-6v6H5a1 1 0 01-1-1z" /></svg>
export const IconWallet = () => <svg {...base}><rect x="3" y="6" width="18" height="14" rx="3" /><path d="M3 10h18M16 15h2" /></svg>
export const IconCalendar = () => <svg {...base}><rect x="3" y="5" width="18" height="16" rx="3" /><path d="M3 10h18M8 3v4M16 3v4" /></svg>
export const IconGrid = () => <svg {...base}><rect x="4" y="4" width="7" height="7" rx="2" /><rect x="13" y="4" width="7" height="7" rx="2" /><rect x="4" y="13" width="7" height="7" rx="2" /><rect x="13" y="13" width="7" height="7" rx="2" /></svg>
export const IconBack = () => <svg {...base} width={18} height={18} strokeWidth={2.4}><path d="M15 18l-6-6 6-6" /></svg>
export const IconNext = () => <svg {...base} width={12} height={12} strokeWidth={2.6}><path d="M9 18l6-6-6-6" /></svg>
export const IconPrev = () => <svg {...base} width={12} height={12} strokeWidth={2.6}><path d="M15 18l-6-6 6-6" /></svg>
export const IconPlus = () => <svg {...base} width={18} height={18} strokeWidth={2.2}><path d="M12 5v14M5 12h14" /></svg>
export const IconUp = () => <svg {...base} width={16} height={16}><path d="M6 15l6-6 6 6" /></svg>
export const IconDown = () => <svg {...base} width={16} height={16}><path d="M6 9l6 6 6-6" /></svg>
