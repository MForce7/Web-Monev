import { useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useAuth } from '@lib/AuthContext'
import { useYear } from '@lib/YearContext'
import { supabase } from '@lib/supabase'
import { fetchProfileWithActivities } from '@lib/supabaseLogbookData'
import ProfileCard from '@components/logbook/userIdentity'
import ActivityHeader from '@components/logbook/ActivityHeader'
import LogbookEmptyState from '@components/logbook/LogbookEmptyState'
import DataLoading from '@components/DataLoading'
import { LogbookDataProvider } from '@lib/LogbookDataContext'
import { LogbookDropdownSettingsProvider } from '@lib/LogbookDropdownSettingsContext'
import { panggilManageResearcher } from '@components/kelolaAkun/shared'
import { GRAD_CARD } from '@config/Warna'

type Product = { id: string; title: string; period_year: number; initial_budget: number }
type Member = { id: string; full_name: string; unit_kerja: string | null; allocation_amount: number }
type ProductActivity = { id: string; title: string; researcherId: string; researcherName: string; unitKerja: string; allocationAmount: number }

export default function PiProdukMonitoringPage() {
  return <LogbookDataProvider><LogbookDropdownSettingsProvider><PiProdukMonitoringContent /></LogbookDropdownSettingsProvider></LogbookDataProvider>
}

function PiProdukMonitoringContent() {
  const { role, session } = useAuth()
  const { year } = useYear()
  const queryClient = useQueryClient()
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [editingMemberId, setEditingMemberId] = useState<string | null>(null)
  const [allocationDraft, setAllocationDraft] = useState('0')
  const [allocationError, setAllocationError] = useState('')
  const [savingAllocation, setSavingAllocation] = useState(false)
  const productQuery = useQuery({
    queryKey: ['pi-product', session?.user.id],
    enabled: role === 'Kepala_Pusat_Riset' && Boolean(session?.user.id),
    queryFn: async () => {
      const { data: product, error } = await supabase.from('pi_products').select('id,title,period_year,initial_budget').eq('owner_id', session!.user.id).single<Product>()
      if (error) throw new Error(error.message)
      const { data: links, error: linkError } = await supabase.from('pi_product_activities').select('activity_id,researcher_id').eq('product_id', product.id)
      if (linkError) throw new Error(linkError.message)
      const activityIds = (links ?? []).map((link) => link.activity_id)
      const researcherIds = [...new Set((links ?? []).map((link) => link.researcher_id))]
      if (!activityIds.length) return { product, activities: [] as ProductActivity[], members: [] as Member[] }
      const [{ data: activities, error: activitiesError }, { data: profiles, error: memberError }, { data: memberLinks, error: allocationError }] = await Promise.all([
        supabase.from('activities').select('id,owner_id,judul_aktivitas').in('id', activityIds).order('judul_aktivitas'),
        supabase.from('profiles').select('id,full_name,unit_kerja').in('id', researcherIds).order('full_name'),
        supabase.from('pi_product_members').select('researcher_id,allocation_amount').eq('product_id', product.id),
      ])
      if (activitiesError) throw new Error(activitiesError.message)
      if (memberError) throw new Error(memberError.message)
      if (allocationError) throw new Error(allocationError.message)
      const profileById = new Map((profiles ?? []).map((profile) => [profile.id, profile]))
      const allocationById = new Map<string, number>((memberLinks ?? []).map((member): [string, number] => [member.researcher_id, Number(member.allocation_amount ?? 0)]))
      const members = (profiles ?? []).map((profile) => ({ id: profile.id, full_name: profile.full_name ?? '', unit_kerja: profile.unit_kerja, allocation_amount: allocationById.get(profile.id) ?? 0 }))
      const productActivities = (activities ?? []).map((activity) => {
        const profile = profileById.get(activity.owner_id)
        return { id: activity.id, title: activity.judul_aktivitas ?? '(Aktivitas tanpa judul)', researcherId: activity.owner_id, researcherName: profile?.full_name ?? '', unitKerja: profile?.unit_kerja ?? '', allocationAmount: allocationById.get(activity.owner_id) ?? 0 }
      })
      return { product, activities: productActivities, members }
    },
  })
  const selectedActivity = productQuery.data?.activities.find((activity) => activity.id === selectedId)
  const allocatedTotal = productQuery.data?.members.reduce((sum, member) => sum + member.allocation_amount, 0) ?? 0
  const remainingBudget = Math.max(0, Number(productQuery.data?.product.initial_budget ?? 0) - allocatedTotal)
  const simpanAlokasi = async (memberId: string) => {
    const allocationAmount = Number(allocationDraft)
    if (!Number.isFinite(allocationAmount) || allocationAmount < 0) {
      setAllocationError('Masukkan nominal alokasi yang valid.')
      return
    }
    setSavingAllocation(true)
    setAllocationError('')
    try {
      await panggilManageResearcher({ action: 'update_product_member_allocation', productId: productQuery.data?.product.id, researcherId: memberId, allocationAmount })
      await queryClient.invalidateQueries({ queryKey: ['pi-product', session?.user.id] })
      setEditingMemberId(null)
    } catch (error) {
      setAllocationError(error instanceof Error ? error.message : 'Gagal menyimpan alokasi.')
    } finally {
      setSavingAllocation(false)
    }
  }
  const logbookQuery = useQuery({
    queryKey: ['pi-member-logbook', selectedId, year],
    enabled: Boolean(selectedActivity),
    queryFn: async () => {
      if (!selectedActivity) return null
      const result = await fetchProfileWithActivities(selectedActivity.researcherId, year)
      return { ...result, activities: result.activities.filter((activity) => activity.id === selectedActivity.id) }
    },
  })

  if (role !== 'Kepala_Pusat_Riset') return <div className="mx-auto mt-24 max-w-4xl p-5 text-red-700">Halaman ini khusus untuk akun Kepala Pusat Riset.</div>
  if (productQuery.isPending) return <DataLoading label="Memuat monitoring produk..." />
  if (productQuery.error instanceof Error) return <div className="mx-auto mt-24 max-w-4xl p-5 text-red-700">Gagal memuat data produk: {productQuery.error.message}</div>
  const product = productQuery.data?.product

  return <main className="mx-auto mt-20 w-full max-w-7xl space-y-5 px-3 pb-8 sm:px-6 sm:mt-24">
    <ProfileCard />
    <section className="rounded-2xl border border-[#dbe6f7] bg-white p-4 shadow-sm sm:p-6">
      <div className="-mx-4 -mt-4 mb-4 rounded-t-2xl px-4 py-3 text-white sm:-mx-6 sm:-mt-6 sm:px-6" style={{ background: GRAD_CARD }}>
        <h1 className="text-lg font-extrabold sm:text-xl">Monitoring Produk</h1>
      </div>
      {product && <dl className="mt-4 grid gap-3 sm:grid-cols-3"><div><dt className="text-xs text-slate-500">Judul</dt><dd className="font-semibold">{product.title}</dd></div><div><dt className="text-xs text-slate-500">Periode (tahun)</dt><dd className="font-semibold">{product.period_year}</dd></div><div><dt className="text-xs text-slate-500">Pagu Anggaran Awal</dt><dd className="font-semibold">Rp {Number(product.initial_budget).toLocaleString('id-ID')}</dd></div></dl>}
    </section>
    <section className="rounded-2xl border border-[#dbe6f7] bg-white p-4 shadow-sm sm:p-6">
      <div className="-mx-4 -mt-4 mb-4 rounded-t-2xl px-4 py-3 text-white sm:-mx-6 sm:-mt-6 sm:px-6" style={{ background: GRAD_CARD }}>
        <h2 className="font-bold">Kegiatan periset anggota</h2>
      </div>
      <p className="mb-3 mt-1 text-sm text-slate-500">Pilih nama untuk melihat aktivitas dan logbook periset pada tahun {year}.</p>
      {product && <div className="mb-3 grid gap-2 rounded-xl bg-[#f5f8fd] p-3 text-sm sm:grid-cols-2">
        <p>Pagu awal: <b>Rp {Number(product.initial_budget).toLocaleString('id-ID')}</b></p>
        <p>Sudah dialokasikan: <b>Rp {allocatedTotal.toLocaleString('id-ID')}</b></p>
        <p className="sm:col-span-2">Sisa pagu: <b>Rp {remainingBudget.toLocaleString('id-ID')}</b></p>
      </div>}
      {productQuery.data?.activities.length ? <div className="grid gap-2 sm:grid-cols-2">{productQuery.data.activities.map((activity) => <article key={activity.id} className={`rounded-xl border p-3 ${selectedId === activity.id ? 'border-[#1f4e8c] bg-[#f2f6fc]' : 'border-[#dbe6f7]'}`}>
        <button type="button" onClick={() => setSelectedId(activity.id)} className="w-full text-left"><span className="block text-xs text-slate-500">{activity.researcherName || '(Nama periset belum diisi)'}</span><span className="mt-0.5 block font-semibold">{activity.title}</span><span className="text-xs text-slate-500">{activity.unitKerja || 'Unit kerja belum diisi'} · Lihat logbook kegiatan</span></button>
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-2 text-sm">
          <span>Alokasi periset: <b>Rp {activity.allocationAmount.toLocaleString('id-ID')}</b></span>
          <button type="button" onClick={() => { setEditingMemberId(activity.id); setAllocationDraft(String(activity.allocationAmount)); setAllocationError('') }} className="rounded-full border border-[#9db8e0] px-3 py-1 text-xs font-bold text-[#1f4e8c] hover:bg-white">Edit alokasi</button>
        </div>
        {editingMemberId === activity.id && <div className="mt-3 space-y-2 rounded-lg bg-white p-3">
          <label className="block text-xs font-semibold text-[#1b3560]">Nominal alokasi (Rp)<input autoFocus type="number" min="0" step="any" value={allocationDraft} onChange={(event) => setAllocationDraft(event.target.value)} className="mt-1 w-full rounded-lg border border-[#9db8e0] px-3 py-2 text-sm" /></label>
          <p className="text-xs text-slate-500">Sisa pagu sebelum perubahan: Rp {(remainingBudget + activity.allocationAmount).toLocaleString('id-ID')}</p>
          {allocationError && <p role="alert" className="text-xs text-red-700">{allocationError}</p>}
          <div className="flex justify-end gap-2"><button type="button" onClick={() => setEditingMemberId(null)} disabled={savingAllocation} className="rounded-full px-3 py-1.5 text-xs font-bold text-slate-600">Batal</button><button type="button" onClick={() => void simpanAlokasi(activity.researcherId)} disabled={savingAllocation} className="rounded-full bg-[#1f4e8c] px-3 py-1.5 text-xs font-bold text-white disabled:opacity-50">{savingAllocation ? 'Menyimpan…' : 'Simpan'}</button></div>
        </div>}
      </article>)}</div> : <p className="rounded-lg bg-slate-50 p-4 text-sm text-slate-500">Belum ada kegiatan periset yang dipilih.</p>}
    </section>
    {selectedActivity && <section className="space-y-4" aria-live="polite"><h2 className="font-bold text-[#1b3560]">Logbook — {selectedActivity.researcherName} · {selectedActivity.title} ({year})</h2>
      {logbookQuery.isPending && <DataLoading label="Memuat logbook periset..." variant="inline" rows={3} />}
      {logbookQuery.error instanceof Error && <p className="text-sm text-red-700">Gagal memuat logbook: {logbookQuery.error.message}</p>}
      {logbookQuery.data && (logbookQuery.data.activities.length ? logbookQuery.data.activities.map((activity) => <ActivityHeader key={activity.id} activityId={activity.id} initialData={activity.header} initialMonthlyData={activity.bulanan} readOnly />) : <LogbookEmptyState title="Belum ada logbook pada kegiatan ini" description="Logbook kegiatan ini akan muncul di sini setelah dicatat oleh periset." />)}
    </section>}
  </main>
}
