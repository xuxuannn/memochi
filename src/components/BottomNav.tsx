import { NavLink, useNavigate } from 'react-router-dom'
import { IconCalendar, IconGrid, IconHome, IconPlus, IconWallet } from './Icons'

// Active tab shows a filled icon (iOS / Cashew convention); the raised + in the
// middle is the one-tap way to 记一笔 from anywhere, like most bookkeeping apps.
const FILL = { fill: 'currentColor', fillOpacity: 0.16 }
const LEFT = [
  { to: '/today', label: '今天', Icon: IconHome },
  { to: '/ledger', label: '记账', Icon: IconWallet },
]
const RIGHT = [
  { to: '/calendar', label: '日历', Icon: IconCalendar },
  { to: '/more', label: '更多', Icon: IconGrid },
]

function Tab({ to, label, Icon }: (typeof LEFT)[number]) {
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
  const nav = useNavigate()
  return (
    <nav className="nav" aria-label="主导航">
      {LEFT.map((t) => <Tab key={t.to} {...t} />)}
      <button type="button" className="nav-add" aria-label="记一笔" onClick={() => nav('/ledger/new?kind=expense')}>
        <span><IconPlus /></span>
      </button>
      {RIGHT.map((t) => <Tab key={t.to} {...t} />)}
    </nav>
  )
}
