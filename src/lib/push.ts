// Turning on push reminders. Must start from a tap (iOS requires it), and on
// iPhone only works when Memochi is opened from its Home Screen icon.
import { supabase } from './supabase'

const VAPID = import.meta.env.VITE_VAPID_PUBLIC_KEY as string | undefined

export type PushState = 'unsupported' | 'needs-home-screen' | 'no-key' | 'local' | 'denied' | 'off' | 'on'

function isStandalone(): boolean {
  return window.matchMedia?.('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true
}

export async function pushState(): Promise<PushState> {
  if (!supabase) return 'local'
  if (!VAPID) return 'no-key'
  if (!('serviceWorker' in navigator) || !('PushManager' in window)) return isStandalone() ? 'unsupported' : 'needs-home-screen'
  if (Notification.permission === 'denied') return 'denied'
  const reg = await navigator.serviceWorker.getRegistration()
  const sub = await reg?.pushManager.getSubscription()
  return sub ? 'on' : 'off'
}

function keyBytes(base64url: string): Uint8Array {
  const pad = '='.repeat((4 - (base64url.length % 4)) % 4)
  const raw = atob((base64url + pad).replace(/-/g, '+').replace(/_/g, '/'))
  return Uint8Array.from(raw, (c) => c.charCodeAt(0))
}

export async function enablePush(): Promise<PushState> {
  const state = await pushState()
  if (state !== 'off') return state
  const perm = await Notification.requestPermission()
  if (perm !== 'granted') return 'denied'
  const reg = await navigator.serviceWorker.ready
  const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(VAPID!) as BufferSource })
  const j = sub.toJSON()
  const { error } = await supabase!.from('push_subscriptions').upsert({ endpoint: j.endpoint, keys: j.keys }, { onConflict: 'endpoint' })
  if (error) throw error
  return 'on'
}

export const PUSH_LABEL: Record<PushState, string> = {
  unsupported: '这个浏览器不支持推送',
  'needs-home-screen': '先把 Memochi 添加到主屏幕，再从主屏幕图标打开',
  'no-key': '还没设置推送密钥（VITE_VAPID_PUBLIC_KEY）',
  local: '试用模式没有推送，接上 Supabase 之后才有',
  denied: '通知被关掉了，要去 iPhone 设置 → 通知 → Memochi 打开',
  off: '还没开启',
  on: '已开启',
}
