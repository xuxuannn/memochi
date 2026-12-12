import { createClient, type SupabaseClient } from '@supabase/supabase-js'

/** The URL as the page opened, read before Supabase tidies up any sign-in link in it. */
export const initialLocation = typeof window === 'undefined'
  ? { pathname: '/', hash: '' }
  : { pathname: window.location.pathname, hash: window.location.hash }

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined

/** null when no Supabase project is configured → the app runs in 本机试用模式. */
export const supabase: SupabaseClient | null = url && anonKey ? createClient(url, anonKey) : null

export const isLocalMode = supabase === null
