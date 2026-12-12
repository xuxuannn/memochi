import { lazy, Suspense, useEffect, useMemo, useState, type ReactNode } from 'react'
import { Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import { BottomNav } from './components/BottomNav'
import { CustomCatColors } from './components/CustomCatColors'
import { ToastProvider } from './components/UndoToast'
import { DataProvider } from './data/store'
import { createLocalBackend } from './data/localBackend'
import { createSupabaseBackend } from './data/supabaseBackend'
import type { Backend } from './data/backend'
import { initialLocation, supabase } from './lib/supabase'
import { useSession } from './lib/session'
import { Login } from './pages/Login'
import { SetPassword } from './pages/SetPassword'
import { cameFromResetLink, linkErrorFromHash } from './lib/auth'
import { Today } from './pages/Today'
import { Ledger } from './pages/Ledger'
import { Entry } from './pages/Entry'
import { TxnList } from './pages/TxnList'
import { Accounts } from './pages/Accounts'
import { AccountDetail } from './pages/AccountDetail'
import { Goals } from './pages/Goals'
const Stats = lazy(() => import('./pages/Stats').then((m) => ({ default: m.Stats })))
import { Calendar } from './pages/Calendar'
import { More } from './pages/More'
import { Settings } from './pages/Settings'
import { CategorySettings } from './pages/CategorySettings'
import { BudgetSettings } from './pages/BudgetSettings'
import { RecurringSettings } from './pages/RecurringSettings'
import { Todos } from './pages/Todos'
import { Courses } from './pages/Courses'
import { Inbox } from './pages/Inbox'
const Import = lazy(() => import('./pages/Import').then((m) => ({ default: m.Import })))
import { QueueFlusher } from './components/AiBar'

/** Pages without the bottom nav (full-screen flows). */
const NO_NAV = ['/ledger/new', '/ledger/edit', '/login']

function Shell({ children }: { children: ReactNode }) {
  const { pathname } = useLocation()
  const showNav = !NO_NAV.some((p) => pathname.startsWith(p))
  return (
    <div className="app">
      <CustomCatColors />
      {children}
      {showNav && <BottomNav />}
    </div>
  )
}

export function AppRoutes() {
  return (
    <Routes>
      <Route path="/" element={<Navigate to="/today" replace />} />
      <Route path="/today" element={<Today />} />
      <Route path="/ledger" element={<Ledger />} />
      <Route path="/ledger/new" element={<Entry />} />
      <Route path="/ledger/edit/:id" element={<Entry />} />
      <Route path="/ledger/list" element={<TxnList />} />
      <Route path="/accounts" element={<Accounts />} />
      <Route path="/accounts/:id" element={<AccountDetail />} />
      <Route path="/goals" element={<Goals />} />
      <Route path="/stats" element={<Suspense fallback={<div className="page" />}><Stats /></Suspense>} />
      <Route path="/calendar" element={<Calendar />} />
      <Route path="/todos" element={<Todos />} />
      <Route path="/courses" element={<Courses />} />
      <Route path="/inbox" element={<Inbox />} />
      <Route path="/settings/import" element={<Suspense fallback={<div className="page" />}><Import /></Suspense>} />
      <Route path="/more" element={<More />} />
      <Route path="/settings" element={<Settings />} />
      <Route path="/settings/categories" element={<CategorySettings />} />
      <Route path="/settings/budgets" element={<BudgetSettings />} />
      <Route path="/settings/recurring" element={<RecurringSettings />} />
      <Route path="/settings/password" element={<ChangePassword />} />
      <Route path="/login" element={<Navigate to="/today" replace />} />
      <Route path="*" element={<Navigate to="/today" replace />} />
    </Routes>
  )
}

function ChangePassword() {
  const session = useSession()
  return <SetPassword kind="change" email={session?.user?.email} />
}

export function App({ backend: injected }: { backend?: Backend } = {}) {
  const session = useSession()
  const navigate = useNavigate()
  // Opened from a "reset password" email → show the set-new-password screen first.
  const [recovering, setRecovering] = useState(() => !!supabase && cameFromResetLink(initialLocation))
  const [linkNotice, setLinkNotice] = useState<string | null>(() => linkErrorFromHash(initialLocation.hash))
  useEffect(() => {
    if (!supabase) return
    const { data } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'PASSWORD_RECOVERY') setRecovering(true)
    })
    return () => data.subscription.unsubscribe()
  }, [])
  useEffect(() => {
    // the reset link didn't sign anyone in (expired / already used)
    if (recovering && session === null) {
      setRecovering(false)
      setLinkNotice((n) => n ?? '重设密码的链接过期了，请在下面点「忘记密码」再发一次。')
    }
  }, [recovering, session])
  const backend = useMemo(
    () => injected ?? (supabase ? createSupabaseBackend(supabase) : createLocalBackend()),
    // a new backend per signed-in user
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [injected, session?.user?.id],
  )

  if (session === undefined) return <div className="app" />
  if (recovering && session) {
    return (
      <SetPassword
        kind="reset"
        onDone={() => {
          setRecovering(false)
          navigate('/today', { replace: true })
        }}
      />
    )
  }
  if (session === null) {
    return (
      <Routes>
        <Route path="/login" element={<Login notice={linkNotice} />} />
        <Route path="*" element={<Navigate to="/login" replace />} />
      </Routes>
    )
  }
  return (
    <DataProvider backend={backend} key={session.user.id}>
      <ToastProvider>
        <QueueFlusher />
        <Shell>
          <AppRoutes />
        </Shell>
      </ToastProvider>
    </DataProvider>
  )
}
