import { createContext, useContext, useState, type ReactNode } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useAuth } from './AuthContext'
import { useYear } from './YearContext'
import type { ActivityEntry } from '@/types/monev'
import type { MonthData } from '@components/logbook/logbookTable/MonthlyLogTable'

import {
  fetchProfileWithActivities,
  updateActivityHeaderInDb,
  type ProfileInfo,
  type ProfileWithActivities,
} from './supabaseLogbookData'
import { fetchGlobalLogbookYears } from './supabaseYearSettings'


interface LogbookDataValue {
  profile: ProfileInfo | null
  activities: ActivityEntry[]
  globalLogbookYears: number[]
  loading: boolean
  error: string | null
  headerSaveError: string | null 
  refetch: () => void
  updateActivityHeader: (activityId: string) => (header: ActivityEntry['header']) => void
  updateActivityMonthly: (activityId: string) => (bulanan: MonthData[]) => void
}

const LogbookDataContext = createContext<LogbookDataValue | undefined>(undefined)

export function LogbookDataProvider({ children }: { children: ReactNode }) {
  const { session, sessionLoading, role } = useAuth()
  const { year } = useYear()
  const userId = session?.user.id

  const queryClient = useQueryClient()
  const [headerSaveError, setHeaderSaveError] = useState<string | null>(null)
  const logbookQueryKey = ['logbook-data', userId, role === 'admin' ? year : null] as const
  const enabled = Boolean(userId) && !sessionLoading
  const logbookQuery = useQuery({
    queryKey: logbookQueryKey,
    enabled,
    staleTime: 30 * 1000,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    queryFn: () => {
      if (!userId) throw new Error('Sesi pengguna tidak tersedia.')
      return fetchProfileWithActivities(userId, role === 'admin' ? year : undefined)
    },
  })
  const yearsQuery = useQuery({
    queryKey: ['global-logbook-years'],
    enabled,
    staleTime: 5 * 60 * 1000,
    queryFn: fetchGlobalLogbookYears,
  })
  const profile = logbookQuery.data?.profile ?? null
  const activities = logbookQuery.data?.activities ?? []
  const globalLogbookYears = yearsQuery.data ?? []
  const loading =
    sessionLoading ||
    Boolean(userId && (logbookQuery.isPending || yearsQuery.isPending))
  const error =
    logbookQuery.error instanceof Error
      ? logbookQuery.error.message
      : yearsQuery.error instanceof Error
        ? yearsQuery.error.message
        : null

  const refetch = () => {
    void Promise.all([logbookQuery.refetch(), yearsQuery.refetch()])
  }

  const updateActivityHeader = (activityId: string) => async (updatedHeader: ActivityEntry['header']) => {
    setHeaderSaveError(null)
    try {
      await updateActivityHeaderInDb(activityId, updatedHeader)
    } catch (err) {
      setHeaderSaveError((err as Error).message)
      throw err // lempar lagi supaya ActivityHeader tahu save gagal
    }
    queryClient.setQueryData<ProfileWithActivities>(logbookQueryKey, (current) =>
      current
        ? {
            ...current,
            activities: current.activities.map((activity) =>
              activity.id === activityId
                ? { ...activity, header: updatedHeader }
                : activity,
            ),
          }
        : current,
    )
  }

  const updateActivityMonthly = (activityId: string) => (updatedMonthly: MonthData[]) => {
    queryClient.setQueryData<ProfileWithActivities>(logbookQueryKey, (current) =>
      current
        ? {
            ...current,
            activities: current.activities.map((activity) =>
              activity.id === activityId
                ? { ...activity, bulanan: updatedMonthly }
                : activity,
            ),
          }
        : current,
    )
    // TODO: tulis balik ke Supabase (upsert monthly_reports per bulan)
  }

  return (
    <LogbookDataContext.Provider
      value={{
        profile,
        activities,
        globalLogbookYears,
        loading,
        error,
        headerSaveError,
        refetch,
        updateActivityHeader,
        updateActivityMonthly,
      }}
    >
      {children}
    </LogbookDataContext.Provider>
  )
}

export function useLogbookData() {
  const ctx = useContext(LogbookDataContext)
  if (!ctx) throw new Error('useLogbookData harus dipakai di dalam <LogbookDataProvider>')
  return ctx
}