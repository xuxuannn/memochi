import { NavLink } from 'react-router-dom'
import { IconCalendar, IconGrid, IconHome, IconWallet } from './Icons'

const ITEMS = [
  { to: '/today', label: '今天', Icon: IconHome },
  { to: '/ledger', label: '记账', Icon: IconWallet },
  { to: '/calendar', label: '日历', Icon: IconCalendar },
  { to: '/more', label: '更多', Icon: IconGrid },
]

export function BottomNav() {
  return (
    <nav className="nav" aria-label="主导航">
      {ITEMS.map(({ to, label, Icon }) => (
        <NavLink key={to} to={to} className={({ isActive }) => (isActive ? 'active' : '')}>
          <Icon />
          <span>{label}</span>
          <span className="dot" />
        </NavLink>
      ))}
    </nav>
  )
}
