import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useAuth } from './AuthContext'
import { supabase } from './supabase'
import { LogbookDropdownSettingsContext } from './useLogbookDropdownSettings'
import {
  DEFAULT_LOGBOOK_DROPDOWN_SETTINGS,
  isGlobalLogbookDropdownSettings,
  type GlobalLogbookDropdownSettings,
} from './logbookDropdownSettings'

const getSettingsErrorMessage = (error: { code?: string; message: string }) => {
  if (error.code === 'PGRST205' || error.code === '42P01') {
    return 'Tabel konfigurasi dropdown belum tersedia di API Supabase. Terapkan migrasi supabase/migrations/20261209110000_global_logbook_dropdown_settings.sql dan muat ulang schema cache PostgREST.'
  }
  return error.message
}

export function LogbookDropdownSettingsProvider({ children }: { children: ReactNode }) {
  const { session, role } = useAuth()
  const queryClient = useQueryClient()
  const [realtimeError, setRealtimeError] = useState<string | null>(null)
  const [isSaving, setIsSaving] = useState(false)
  const userId = session?.user.id ?? null
  const settingsQuery = useQuery({
    queryKey: ['logbook-dropdown-settings'],
    enabled: Boolean(userId),
    staleTime: 5 * 60 * 1000,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('logbook_dropdown_settings')
        .select('settings')
        .eq('id', 'global')
        .maybeSingle<{ settings: unknown }>()
      if (error) throw new Error(getSettingsErrorMessage(error))
      const storedSettings: unknown = data?.settings
      if (storedSettings !== undefined && !isGlobalLogbookDropdownSettings(storedSettings)) {
        throw new Error('Konfigurasi dropdown logbook tersimpan tidak valid.')
      }
      return storedSettings === undefined ? DEFAULT_LOGBOOK_DROPDOWN_SETTINGS : storedSettings
    },
  })
  const settings = settingsQuery.data ?? DEFAULT_LOGBOOK_DROPDOWN_SETTINGS
  const isLoading = Boolean(userId && settingsQuery.isPending)
  const loadError =
    realtimeError ??
    (settingsQuery.error instanceof Error ? settingsQuery.error.message : null)

  useEffect(() => {
    if (!userId) return

    // Strict Mode and Vite HMR can remount this effect before removeChannel()
    // finishes. A unique topic prevents supabase.channel() from returning the
    // still-subscribed channel from the previous effect instance.
    const connectionId = globalThis.crypto?.randomUUID?.() ?? Math.random().toString(36).slice(2)
    const channel = supabase
      .channel(`logbook-dropdown-settings-${userId}-${connectionId}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'logbook_dropdown_settings',
          filter: 'id=eq.global',
        },
        (payload) => {
          if (payload.eventType === 'DELETE') {
            queryClient.setQueryData(['logbook-dropdown-settings'], DEFAULT_LOGBOOK_DROPDOWN_SETTINGS)
            setRealtimeError(null)
            return
          }

          const nextSettings: unknown = payload.new.settings
          if (!isGlobalLogbookDropdownSettings(nextSettings)) {
            setRealtimeError('Konfigurasi dropdown logbook tersimpan tidak valid.')
            return
          }

          queryClient.setQueryData(['logbook-dropdown-settings'], nextSettings)
          setRealtimeError(null)
        },
      )
      .subscribe((status) => {
        if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
          setRealtimeError('Sinkronisasi perubahan dropdown langsung gagal. Muat ulang halaman untuk mengambil konfigurasi terbaru.')
        }
      })

    return () => {
      void supabase.removeChannel(channel)
    }
  }, [queryClient, userId])

  const saveSettings = useCallback(async (nextSettings: GlobalLogbookDropdownSettings) => {
    if (!userId || role !== 'admin') {
      throw new Error('Hanya admin yang dapat menyimpan konfigurasi dropdown logbook.')
    }
    if (!isGlobalLogbookDropdownSettings(nextSettings)) {
      throw new Error('Konfigurasi dropdown logbook tidak valid.')
    }

    setIsSaving(true)
    try {
      const { error } = await supabase
        .from('logbook_dropdown_settings')
        .upsert(
          {
            id: 'global',
            settings: nextSettings,
            updated_at: new Date().toISOString(),
            updated_by: userId,
          },
          { onConflict: 'id' },
        )

      if (error) throw new Error(getSettingsErrorMessage(error))
      queryClient.setQueryData(['logbook-dropdown-settings'], nextSettings)
      setRealtimeError(null)
    } finally {
      setIsSaving(false)
    }
  }, [queryClient, role, userId])

  const value = useMemo(
    () => ({ settings, isLoading, isSaving, loadError, saveSettings }),
    [settings, isLoading, isSaving, loadError, saveSettings],
  )

  return (
    <LogbookDropdownSettingsContext.Provider value={value}>
      {children}
      {loadError && userId && (
        <div
          role="alert"
          className="fixed bottom-4 right-4 z-[100] max-w-md rounded-xl border border-amber-200 bg-white px-4 py-3 text-sm text-amber-900 shadow-lg"
        >
          Gagal memuat konfigurasi dropdown logbook: {loadError}
        </div>
      )}
    </LogbookDropdownSettingsContext.Provider>
  )
}
