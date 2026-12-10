import { createClient, type SupabaseClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined

/** null when no Supabase project is configured → the app runs in 本机试用模式. */
export const supabase: SupabaseClient | null = url && anonKey ? createClient(url, anonKey) : null

export const isLocalMode = supabase === null
