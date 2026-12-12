import { NavLink } from 'react-router-dom'
import { IconCalendar, IconGrid, IconHome, IconWallet } from './Icons'

// Active tab shows a filled icon (iOS / Cashew convention). No raised + button:
// Memochi is calendar + to-dos first, and 记一笔 lives in the 记账 tab and the AI bar.
const FILL = { fill: 'currentColor', fillOpacity: 0.16 }
const TABS = [
  { to: '/today', label: '今天', Icon: IconHome },
  { to: '/ledger', label: '记账', Icon: IconWallet },
  { to: '/calendar', label: '日历', Icon: IconCalendar },
  { to: '/more', label: '更多', Icon: IconGrid },
]

function Tab({ to, label, Icon }: (typeof TABS)[number]) {
  return (
    <NavLink to={to} className={({ isActive }) => (isActive ? 'active' : '')}>
      {({ isActive }) => (
        <>
          <Icon {...(isActive ? FILL : {})} />
          <span>{label}</span>
          <span className="dot" />
        </>
      )}
    </NavLink>
  )
}

export function BottomNav() {
  return (
    <nav className="nav" aria-label="主导航">
      {TABS.map((t) => <Tab key={t.to} {...t} />)}
    </nav>
  )
}
