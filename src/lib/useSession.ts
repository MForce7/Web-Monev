import { useEffect, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import type { Session } from '@supabase/supabase-js'
import { supabase } from './supabase'

export function useSession() {
  const queryClient = useQueryClient()
  const [session, setSession] = useState<Session | null>(null)
  const [loading, setLoading] = useState(true)
  const [passwordRecovery, setPasswordRecovery] = useState(false)

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session)
      setLoading(false)
    })
    const { data: sub } = supabase.auth.onAuthStateChange((event, newSession) => {
      // A SIGNED_IN event can be emitted again when another tab refreshes the
      // same session. Clearing here evicts the active logbook queries and makes
      // the page appear to reload on focus. User-scoped query keys isolate
      // accounts; clear cached data when the session ends.
      if (event === 'SIGNED_OUT') {
        queryClient.clear()
      }
      setSession(newSession)
      if (event === 'PASSWORD_RECOVERY') setPasswordRecovery(true)
      if (event === 'SIGNED_IN' || event === 'SIGNED_OUT') setPasswordRecovery(false)
    })
    return () => sub.subscription.unsubscribe()
  }, [queryClient])

  return {
    session,
    loading,
    passwordRecovery,
    clearPasswordRecovery: () => setPasswordRecovery(false),
  }
}
