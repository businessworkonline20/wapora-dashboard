import { createContext, useContext, useEffect, useState, useCallback } from 'react'
import { supabase } from './supabase'

const AuthCtx = createContext(null)

// Loads the signed-in user + their profile (role, workspace_id) and keeps
// a `last_active` stamp fresh so the superadmin can see who is active.
export function AuthProvider({ children }) {
  const [session, setSession] = useState(undefined) // undefined = still loading
  const [profile, setProfile] = useState(undefined) // undefined = not loaded yet, null = none

  const loadProfile = useCallback(async (uid) => {
    if (!uid) { setProfile(null); return }
    const { data } = await supabase
      .from('profiles')
      .select('id,email,full_name,role,workspace_id')
      .eq('id', uid)
      .maybeSingle()
    setProfile(data || null)
  }, [])

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session || null)
      loadProfile(data.session?.user?.id)
    })
    const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => {
      setSession(s || null)
      loadProfile(s?.user?.id)
    })
    return () => sub.subscription.unsubscribe()
  }, [loadProfile])

  // heartbeat: stamp last_active every 2 min while signed in (presence)
  useEffect(() => {
    if (!session?.user?.id) return
    const beat = () => supabase.from('profiles')
      .update({ last_active: new Date().toISOString() })
      .eq('id', session.user.id)
      .then(() => {}, () => {})
    beat()
    const t = setInterval(beat, 120000)
    return () => clearInterval(t)
  }, [session])

  const value = {
    session,
    profile,
    loading: session === undefined,
    profileLoading: !!session && profile === undefined,
    isSuperadmin: profile?.role === 'superadmin',
    signIn: (email, password) => supabase.auth.signInWithPassword({ email, password }),
    signOut: () => supabase.auth.signOut(),
    reloadProfile: () => loadProfile(session?.user?.id),
  }
  return <AuthCtx.Provider value={value}>{children}</AuthCtx.Provider>
}

export const useAuth = () => useContext(AuthCtx)
