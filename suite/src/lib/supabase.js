import { createClient } from '@supabase/supabase-js'

// Public values (safe in the browser). Same backend as the current dashboard.
const SUPABASE_URL = 'https://mvfjctnkceegnaryqcfm.supabase.co'
const SUPABASE_ANON = 'sb_publishable_JUoZ1HKaaWNuCYMwf5irSQ_1blBtJ6u'

export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON, {
  auth: { persistSession: true, autoRefreshToken: true },
})

// The existing serverless OAuth proxy (per-brand connect flows live here).
export const API_BASE = '/api'
