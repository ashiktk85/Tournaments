import { createClient } from '@supabase/supabase-js'

// Public values (safe in the browser). Injected at build time from GitHub secrets / .env.local
const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined

export const supabase = url && key ? createClient(url, key) : null
