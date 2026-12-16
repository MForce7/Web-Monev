import { useLogbookData } from '@lib/LogbookDataContext'
import { useYear } from '@lib/YearContext'
import ActivityHeader from '@components/logbook/ActivityHeader'
import ProfileCard from '@components/logbook/userIdentity'
import DataLoading from '@components/DataLoading'
import LogbookEmptyState from '@components/logbook/LogbookEmptyState'

export default function LogbookPage() {
  const { profile, activities, globalLogbookYears, loading, error, updateActivityHeader, updateActivityMonthly } = useLogbookData()
  const { year } = useYear()

  const visibleYears = profile?.visibleLogbookYears ?? globalLogbookYears
  const visibleActivities = profile?.role === 'admin'
    ? activities.filter((activity) => {
        const start = activity.header.bulanMulaiPelaksanaan || `${activity.header.tahunPelaksanaan}-01`
        const end = activity.header.bulanSelesaiPelaksanaan || `${activity.header.tahunPelaksanaan}-12`
        return start.slice(0, 4) <= String(year) && end.slice(0, 4) >= String(year)
      })
    : activities.filter((activity) => {
        const start = Number((activity.header.bulanMulaiPelaksanaan || `${activity.header.tahunPelaksanaan}-01`).slice(0, 4))
        const end = Number((activity.header.bulanSelesaiPelaksanaan || `${activity.header.tahunPelaksanaan}-12`).slice(0, 4))
        return visibleYears.some((visibleYear) => visibleYear >= start && visibleYear <= end)
      })

  if (loading) {
    return <DataLoading label="Memuat data logbook..." />
  }

  if (error) {
    return <div className="p-4 sm:p-6 pt-24 text-red-600">Gagal memuat data: {error}</div>
  }

  return (
    <div className="mx-auto w-full max-w-7xl min-w-0 space-y-6 px-3 pb-8 pt-20 sm:space-y-8 sm:px-6 sm:pt-24">
      <ProfileCard />
      <h1 className="text-lg font-bold text-slate-800 sm:text-xl">
        Logbook Aktivitas — {visibleActivities.length} aktivitas
      </h1>

      {visibleActivities.length === 0 ? (
        <LogbookEmptyState
          title={
            activities.length === 0
              ? 'Belum ada aktivitas logbook'
              : profile?.role === 'admin'
                ? `Belum ada aktivitas pada tahun ${year}`
                : 'Tidak ada aktivitas pada periode yang tersedia'
          }
          description={
            activities.length === 0
              ? 'Aktivitas yang Anda catat akan muncul di halaman ini setelah ditambahkan.'
              : profile?.role === 'admin'
                ? `Belum ada aktivitas yang tersedia untuk tahun ${year}.`
                : 'Aktivitas yang tercatat belum termasuk dalam periode logbook yang tersedia untuk akun Anda.'
          }
        />
      ) : (
        visibleActivities.map((activity) => (
          <ActivityHeader
            key={activity.id}
            activityId={activity.id}
            initialData={activity.header}
            onSave={updateActivityHeader(activity.id)}
            initialMonthlyData={activity.bulanan}
            onMonthlySave={updateActivityMonthly(activity.id)}
          />
        ))
      )}
    </div>
  )
}
