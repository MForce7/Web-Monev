import { useEffect, useMemo, useState } from 'react'
import ActivityHeader from '@components/logbook/ActivityHeader'
import { fetchAllResearcherProfiles, type AdminProfileSummary } from '@lib/supabaseAdminData'
import { fetchProfileWithActivities, updateActivityHeaderInDb } from '@lib/supabaseLogbookData'
import type { ActivityEntry } from '@/types/monev'
import type { MonthData } from '@components/logbook/logbookTable/MonthlyLogTable'
import { useYear } from '@lib/YearContext'
import DataLoading from '@components/DataLoading'

export default function AdminLogbookPage() {
  const { year } = useYear()
  const [profiles, setProfiles] = useState<AdminProfileSummary[]>([])
  const [profilesLoading, setProfilesLoading] = useState(true)
  const [profilesError, setProfilesError] = useState<string | null>(null)

  const [search, setSearch] = useState('')
  const [unitKerjaFilter, setUnitKerjaFilter] = useState('')

  const [selectedUserId, setSelectedUserId] = useState<string | null>(null)
  const [activities, setActivities] = useState<ActivityEntry[]>([])
  const [activitiesLoading, setActivitiesLoading] = useState(false)
  const [activitiesError, setActivitiesError] = useState<string | null>(null)

  useEffect(() => {
    fetchAllResearcherProfiles()
      .then(setProfiles)
      .catch((err: Error) => setProfilesError(err.message))
      .finally(() => setProfilesLoading(false))
  }, [])

  const unitKerjaOptions = useMemo(() => {
    const set = new Set(profiles.map((p) => p.unitKerja).filter(Boolean))
    return Array.from(set).sort()
  }, [profiles])

  const filteredProfiles = useMemo(() => {
    const keyword = search.trim().toLowerCase()
    return profiles.filter((p) => {
      const matchSearch = !keyword || p.fullName.toLowerCase().includes(keyword)
      const matchUnit = !unitKerjaFilter || p.unitKerja === unitKerjaFilter
      return matchSearch && matchUnit
    })
  }, [profiles, search, unitKerjaFilter])

  const selectedProfile = profiles.find((p) => p.id === selectedUserId) ?? null
  const activitiesForYear = activities.filter((activity) => activity.header.tahunPelaksanaan === year)

  useEffect(() => {
    if (!selectedUserId) {
      setActivities([])
      return
    }

    let cancelled = false
    setActivitiesLoading(true)
    setActivitiesError(null)

    fetchProfileWithActivities(selectedUserId)
      .then(({ activities }) => {
        if (!cancelled) setActivities(activities)
      })
      .catch((err: Error) => {
        if (!cancelled) setActivitiesError(err.message)
      })
      .finally(() => {
        if (!cancelled) setActivitiesLoading(false)
      })

    return () => {
      cancelled = true
    }
  }, [selectedUserId])

  const updateHeader = (activityId: string) => async (updatedHeader: ActivityEntry['header']) => {
    await updateActivityHeaderInDb(activityId, updatedHeader)
    setActivities((prev) => prev.map((a) => (a.id === activityId ? { ...a, header: updatedHeader } : a)))
  }

  const updateMonthly = (activityId: string) => (updatedMonthly: MonthData[]) => {
    setActivities((prev) => prev.map((a) => (a.id === activityId ? { ...a, bulanan: updatedMonthly } : a)))
  }

  return (
    <div className="mx-auto mt-16 w-full max-w-6xl min-w-0 space-y-5 overflow-x-hidden p-3 sm:mt-20 sm:space-y-6 sm:p-5 lg:p-6">
      <div>
        <h1 className="text-lg font-bold tracking-tight text-brand-navy sm:text-xl">
          Logbook Seluruh User
        </h1>
        <p className="mt-1 text-sm text-brand-muted">
          Pilih periset untuk melihat logbook aktivitasnya.
        </p>
      </div>

      <div className="flex flex-col gap-3 sm:flex-row">
        <input
          type="text"
          placeholder="Cari nama peneliti..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="w-full min-w-0 rounded-lg border border-brand-border bg-white px-3 py-2.5 text-sm text-brand-navy placeholder:text-brand-muted/70 focus:border-brand-red focus:outline-none focus:ring-2 focus:ring-brand-red/15 sm:flex-1 sm:py-2"
        />
        <select
          value={unitKerjaFilter}
          onChange={(e) => setUnitKerjaFilter(e.target.value)}
          className="w-full min-w-0 rounded-lg border border-brand-border bg-white px-3 py-2.5 text-sm text-brand-navy focus:border-brand-red focus:outline-none focus:ring-2 focus:ring-brand-red/15 sm:w-56 sm:py-2 lg:w-64"
        >
          <option value="">Semua Unit Kerja</option>
          {unitKerjaOptions.map((u) => (
            <option key={u} value={u}>{u}</option>
          ))}
        </select>
      </div>

      {profilesLoading && (
        <DataLoading label="Memuat daftar user..." variant="inline" rows={3} />
      )}
      {profilesError && (
        <p className="break-words text-sm text-red-600">Gagal memuat daftar user: {profilesError}</p>
      )}

      {!profilesLoading && !profilesError && (
        <>
          {/* Tampilan kartu untuk HP */}
          <div className="max-h-[60vh] space-y-2 overflow-y-auto rounded-2xl border border-brand-border bg-brand-canvas p-2 md:hidden">
            {filteredProfiles.length === 0 && (
              <div className="rounded-xl border border-brand-border bg-white px-4 py-6 text-center text-sm text-brand-muted">
                Tidak ada user yang cocok.
              </div>
            )}
            {filteredProfiles.map((p) => (
              <div
                key={p.id}
                className={`rounded-xl border border-l-4 p-3 transition-colors ${
                  selectedUserId === p.id
                    ? 'border-brand-red/30 border-l-brand-red bg-brand-red-soft shadow-sm'
                    : 'border-brand-border border-l-transparent bg-white hover:border-brand-navy/20'
                }`}
              >
                <p className="break-words text-sm font-semibold text-brand-navy">
                  {p.fullName || '(Belum diisi)'}
                </p>
                <dl className="mt-2 space-y-1 text-xs text-brand-muted">
                  <div className="flex gap-2">
                    <dt className="w-24 shrink-0 text-brand-muted/75">Unit Kerja</dt>
                    <dd className="min-w-0 break-words text-brand-navy">{p.unitKerja || '-'}</dd>
                  </div>
                  <div className="flex gap-2">
                    <dt className="w-24 shrink-0 text-brand-muted/75">Satuan Kerja</dt>
                    <dd className="min-w-0 break-words text-brand-navy">{p.satuanKerja || '-'}</dd>
                  </div>
                </dl>
                <button
                  type="button"
                  onClick={() => setSelectedUserId(p.id)}
                  className="mt-3 w-full rounded-lg bg-brand-navy px-3 py-2 text-xs font-semibold text-white transition hover:bg-brand-navy-deep focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-red focus-visible:ring-offset-2"
                >
                  Lihat Logbook
                </button>
              </div>
            ))}
          </div>

          {/* Tampilan tabel untuk tablet dan desktop */}
          <div className="hidden max-h-[60vh] overflow-auto rounded-2xl border border-brand-border bg-white shadow-sm md:block">
            <table className="w-full min-w-[560px] border-collapse text-sm">
              <thead className="sticky top-0 z-10 bg-brand-navy text-white">
                <tr>
                  <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide">Nama</th>
                  <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide">Unit Kerja</th>
                  <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide">Satuan Kerja</th>
                  <th className="px-4 py-3"></th>
                </tr>
              </thead>
              <tbody>
                {filteredProfiles.length === 0 && (
                  <tr>
                    <td colSpan={4} className="px-4 py-8 text-center text-sm text-brand-muted">
                      Tidak ada user yang cocok.
                    </td>
                  </tr>
                )}
                {filteredProfiles.map((p) => (
                  <tr
                    key={p.id}
                    className={`border-t border-brand-border transition-colors hover:bg-brand-canvas ${
                      selectedUserId === p.id ? 'bg-brand-red-soft' : 'bg-white'
                    }`}
                  >
                    <td className={`px-4 py-3 font-medium text-brand-navy ${selectedUserId === p.id ? 'border-l-2 border-brand-red' : ''}`}>
                      {p.fullName || '(Belum diisi)'}
                    </td>
                    <td className="px-4 py-3 text-brand-muted">{p.unitKerja || '-'}</td>
                    <td className="px-4 py-3 text-brand-muted">{p.satuanKerja || '-'}</td>
                    <td className="whitespace-nowrap px-4 py-2 text-right">
                      <button
                        type="button"
                        onClick={() => setSelectedUserId(p.id)}
                        className="rounded-md border border-brand-border px-3 py-1.5 text-xs font-semibold text-brand-navy transition hover:border-brand-red/30 hover:bg-brand-red-soft hover:text-brand-red-dark focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-red"
                      >
                        Lihat Logbook
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      {selectedUserId && (
        <div className="min-w-0 space-y-5 sm:space-y-6">
          <div className="flex items-start justify-between gap-3">
            <h2 className="min-w-0 break-words text-base font-bold text-slate-800 sm:text-lg">
              Logbook — {selectedProfile?.fullName || selectedUserId} ({year})
            </h2>
            <button
              type="button"
              onClick={() => setSelectedUserId(null)}
              className="shrink-0 rounded-lg px-2 py-1 text-xs font-semibold text-slate-500 hover:underline"
            >
              Tutup
            </button>
          </div>

          {activitiesLoading && (
            <DataLoading label="Memuat logbook..." variant="inline" rows={3} />
          )}
          {activitiesError && (
            <p className="break-words text-sm text-red-600">Gagal memuat logbook: {activitiesError}</p>
          )}

          {!activitiesLoading && !activitiesError && activities.length === 0 && (
            <p className="text-sm text-slate-500">User ini belum punya aktivitas.</p>
          )}

          {!activitiesLoading && !activitiesError && activities.length > 0 && activitiesForYear.length === 0 && (
            <p className="text-sm text-slate-500">User ini belum punya aktivitas pada tahun {year}.</p>
          )}

          {activitiesForYear.map((activity) => (
            <ActivityHeader
              key={activity.id}
              activityId={activity.id}
              initialData={activity.header}
              onSave={updateHeader(activity.id)}
              initialMonthlyData={activity.bulanan}
              onMonthlySave={updateMonthly(activity.id)}
              isAdmin
            />
          ))}
        </div>
      )}
    </div>
  )
}