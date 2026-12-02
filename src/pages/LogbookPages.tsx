import { useLogbookData } from '@lib/LogbookDataContext'
import { useYear } from '@lib/YearContext'
import ActivityHeader from '@components/logbook/ActivityHeader'
import ProfileCard from '@components/logbook/userIdentity'
import DataLoading from '@components/DataLoading'

export default function LogbookPage() {
  const { profile, activities, globalLogbookYears, loading, error, updateActivityHeader, updateActivityMonthly } = useLogbookData()
  const { year } = useYear()

  const visibleYears = profile?.visibleLogbookYears ?? globalLogbookYears
  const visibleActivities = profile?.role === 'admin'
    ? activities.filter((activity) => activity.header.tahunPelaksanaan === year)
    : activities.filter((activity) => visibleYears.includes(activity.header.tahunPelaksanaan))

  if (loading) {
    return <DataLoading label="Memuat data logbook..." />
  }

  if (error) {
    return <div className="p-4 sm:p-6 pt-24 text-red-600">Gagal memuat data: {error}</div>
  }

  if (activities.length === 0) {
    return <div className="p-4 sm:p-6 pt-24 text-slate-500">Belum ada aktivitas.</div>
  }

  if (visibleActivities.length === 0) {
    return <div className="p-4 sm:p-6 pt-24 text-slate-500">Tidak ada aktivitas pada tahun yang diizinkan untuk ditampilkan.</div>
  }

  return (
    <div className="mx-auto w-full max-w-7xl min-w-0 space-y-6 px-3 pb-8 pt-20 sm:space-y-8 sm:px-6 sm:pt-24">
      <ProfileCard />
      <h1 className="text-lg font-bold text-slate-800 sm:text-xl">
        Logbook Aktivitas — {visibleActivities.length} aktivitas
      </h1>

      {visibleActivities.map((activity) => (
        <ActivityHeader
          key={activity.id}
          activityId={activity.id}
          initialData={activity.header}
          onSave={updateActivityHeader(activity.id)}
          initialMonthlyData={activity.bulanan}
          onMonthlySave={updateActivityMonthly(activity.id)}
        />
      ))}
    </div>
  )
}