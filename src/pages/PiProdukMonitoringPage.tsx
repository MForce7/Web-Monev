import { useMemo, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { BookOpenText, ChevronLeft, ChevronRight, Coins, Pencil, Plus, UsersRound, type LucideIcon } from 'lucide-react'
import { useAuth } from '@lib/AuthContext'
import { useYear } from '@lib/YearContext'
import { supabase } from '@lib/supabase'
import { fetchProfileWithActivities } from '@lib/supabaseLogbookData'
import type { ActivityEntry, MonevMonth } from '@/types/monev'
import ProfileCard from '@components/logbook/userIdentity'
import ActivityHeader from '@components/logbook/ActivityHeader'
import LogbookEmptyState from '@components/logbook/LogbookEmptyState'
import { AttachmentList } from '@components/logbook/logbookTable/Attachments'
import PiProductEditorModal from '@components/monitoring/PiProductEditorModal'
import DataLoading from '@components/DataLoading'
import { LogbookDataProvider } from '@lib/LogbookDataContext'
import { LogbookDropdownSettingsProvider } from '@lib/LogbookDropdownSettingsContext'
import { GRAD_CARD } from '@config/Warna'

type Product = { id: string; title: string; period_year: number; initial_budget: number }
type ProductActivity = { id: string; title: string; researcherId: string; researcherName: string; unitKerja: string; allocationAmount: number }
type Researcher = { id: string; fullName: string; unitKerja: string; activityIds: string[] }
type MonitoringMenu = 'allocation' | 'members' | 'product-logbook'
type ProductMonthEntry = { activityId: string; activityTitle: string; researcherName: string; month: MonevMonth }

const MONTHS = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember']
const MENU_ITEMS: { id: MonitoringMenu; label: string; Icon: LucideIcon }[] = [
  { id: 'allocation', label: 'Alokasi Dana', Icon: Coins },
  { id: 'members', label: 'Logbook Anggota', Icon: UsersRound },
  { id: 'product-logbook', label: 'Logbook Produk', Icon: BookOpenText },
]

export default function PiProdukMonitoringPage() {
  return <LogbookDataProvider><LogbookDropdownSettingsProvider><PiProdukMonitoringContent /></LogbookDropdownSettingsProvider></LogbookDataProvider>
}

function PiProdukMonitoringContent() {
  const { role, session } = useAuth()
  const canManageProduct = role?.toLowerCase() === 'kepala_pusat_riset'
  const { year } = useYear()
  const queryClient = useQueryClient()
  const [menu, setMenu] = useState<MonitoringMenu>('allocation')
  const [sidebarExpanded, setSidebarExpanded] = useState(false)
  const [selectedProductId, setSelectedProductId] = useState<string | null>(null)
  const [productEditorMode, setProductEditorMode] = useState<'create' | 'edit' | null>(null)
  const [selectedMemberId, setSelectedMemberId] = useState<string | null>(null)
  const [editingActivityId, setEditingActivityId] = useState<string | null>(null)
  const [allocationDraft, setAllocationDraft] = useState('0')
  const [allocationError, setAllocationError] = useState('')
  const [savingAllocation, setSavingAllocation] = useState(false)

  const productQuery = useQuery({
    queryKey: ['pi-products', session?.user.id, selectedProductId],
    enabled: canManageProduct && Boolean(session?.user.id),
    queryFn: async () => {
      const { data: products, error } = await supabase.from('pi_products').select('id,title,period_year,initial_budget').eq('owner_id', session!.user.id).order('period_year', { ascending: false }).order('created_at', { ascending: false })
      if (error) throw new Error(error.message)
      const product = (products ?? []).find((item) => item.id === selectedProductId) ?? products?.[0] ?? null
      if (!product) return { products: [] as Product[], product: null, activities: [] as ProductActivity[], members: [] as Researcher[] }
      const { data: links, error: linkError } = await supabase.from('pi_product_activities').select('activity_id,researcher_id').eq('product_id', product.id)
      if (linkError) throw new Error(linkError.message)
      const activityIds = (links ?? []).map((link) => link.activity_id)
      const researcherIds = [...new Set((links ?? []).map((link) => link.researcher_id))]
      if (!activityIds.length) return { products: (products ?? []) as Product[], product: product as Product, activities: [] as ProductActivity[], members: [] as Researcher[] }
      const [{ data: activities, error: activitiesError }, { data: profiles, error: memberError }, { data: activityLinks, error: allocationError }] = await Promise.all([
        supabase.from('activities').select('id,owner_id,judul_aktivitas').in('id', activityIds).order('judul_aktivitas'),
        supabase.from('profiles').select('id,full_name,unit_kerja').in('id', researcherIds).order('full_name'),
        supabase.from('pi_product_activities').select('activity_id,allocation_amount').eq('product_id', product.id),
      ])
      if (activitiesError) throw new Error(activitiesError.message)
      if (memberError) throw new Error(memberError.message)
      if (allocationError) throw new Error(allocationError.message)
      const profileById = new Map((profiles ?? []).map((profile) => [profile.id, profile]))
      const allocationByActivityId = new Map<string, number>((activityLinks ?? []).map((link): [string, number] => [link.activity_id, Number(link.allocation_amount ?? 0)]))
      const productActivities: ProductActivity[] = (activities ?? []).map((activity) => {
        const profile = profileById.get(activity.owner_id)
        return { id: activity.id, title: activity.judul_aktivitas ?? '(Aktivitas tanpa judul)', researcherId: activity.owner_id, researcherName: profile?.full_name ?? '', unitKerja: profile?.unit_kerja ?? '', allocationAmount: allocationByActivityId.get(activity.id) ?? 0 }
      })
      const members: Researcher[] = researcherIds.map((id) => {
        const profile = profileById.get(id)
        return { id, fullName: profile?.full_name ?? '', unitKerja: profile?.unit_kerja ?? '', activityIds: productActivities.filter((activity) => activity.researcherId === id).map((activity) => activity.id) }
      }).sort((a, b) => a.fullName.localeCompare(b.fullName, 'id'))
      return { products: (products ?? []) as Product[], product: product as Product, activities: productActivities, members }
    },
  })

  const products = productQuery.data?.products ?? []
  const product = productQuery.data?.product ?? null
  const members = productQuery.data?.members ?? []
  const activities = productQuery.data?.activities ?? []
  const selectedMember = members.find((member) => member.id === selectedMemberId) ?? null
  const allocatedTotal = activities.reduce((sum, activity) => sum + activity.allocationAmount, 0)
  const initialBudget = Number(productQuery.data?.product.initial_budget ?? 0)
  const remainingBudget = Math.max(0, initialBudget - allocatedTotal)

  const memberLogbookQuery = useQuery({
    queryKey: ['pi-member-logbook', productQuery.data?.product.id, selectedMemberId, year],
    enabled: menu === 'members' && Boolean(selectedMember),
    queryFn: async () => {
      if (!selectedMember) return [] as ActivityEntry[]
      const result = await fetchProfileWithActivities(selectedMember.id, year)
      const allowedIds = new Set(selectedMember.activityIds)
      return result.activities.filter((activity) => allowedIds.has(activity.id))
    },
  })

  const productLogbookQuery = useQuery({
    queryKey: ['pi-product-logbook', productQuery.data?.product.id, year],
    enabled: menu === 'product-logbook' && Boolean(productQuery.data?.product.id),
    queryFn: async () => {
      const results = await Promise.all(members.map(async (member) => {
        const result = await fetchProfileWithActivities(member.id, year)
        const allowedIds = new Set(member.activityIds)
        return result.activities
          .filter((activity) => allowedIds.has(activity.id))
          .flatMap((activity) => activity.bulanan
            .filter((month) => (month.tahun ?? activity.header.tahunPelaksanaan) === year)
            .map((month) => ({
              activityId: activity.id,
              activityTitle: activity.header.judulAktivitas,
              researcherName: result.profile.fullName || member.fullName,
              month,
            })))
      }))
      return results.flat()
    },
  })

  const productMonths = useMemo(() => {
    const allEntries = productLogbookQuery.data ?? []
    return MONTHS.map((monthName) => ({
      monthName,
      entries: allEntries.filter((entry) => entry.month.bulan === monthName),
    }))
  }, [productLogbookQuery.data])

  const simpanAlokasi = async (activityId: string) => {
    const allocationAmount = Number(allocationDraft)
    if (!Number.isFinite(allocationAmount) || allocationAmount < 0) {
      setAllocationError('Masukkan nominal alokasi yang valid.')
      return
    }
    setSavingAllocation(true)
    setAllocationError('')
    try {
      const { error } = await supabase.rpc('update_pi_product_activity_allocation', {
        p_product_id: product!.id,
        p_activity_id: activityId,
        p_allocation_amount: allocationAmount,
      })
      if (error) throw new Error(error.message)
      await queryClient.invalidateQueries({ queryKey: ['pi-products', session?.user.id] })
      setEditingActivityId(null)
    } catch (error) {
      setAllocationError(error instanceof Error ? error.message : 'Gagal menyimpan alokasi.')
    } finally {
      setSavingAllocation(false)
    }
  }

  if (!canManageProduct) return <div className="mx-auto mt-24 max-w-4xl p-5 text-red-700">Halaman ini khusus untuk akun Kepala Pusat Riset.</div>
  if (productQuery.isPending) return <DataLoading label="Memuat monitoring produk..." />
  if (productQuery.error instanceof Error) return <div className="mx-auto mt-24 max-w-4xl p-5 text-red-700">Gagal memuat data produk: {productQuery.error.message}</div>
  return <main className="mx-auto mt-20 w-full max-w-[1500px] space-y-5 px-3 pb-8 sm:px-6 sm:mt-24">
    <ProfileCard />
    <section className="overflow-hidden rounded-2xl border border-[#dbe6f7] bg-white shadow-sm">
      <div className="flex flex-col gap-3 px-4 py-3 text-white sm:flex-row sm:items-center sm:justify-between sm:px-6" style={{ background: GRAD_CARD }}>
        <h1 className="text-lg font-extrabold sm:text-xl">Monitoring Produk</h1>
        <div className="flex flex-wrap items-center gap-2">
          <label className="sr-only" htmlFor="pi-product-selector">Pilih produk riset</label>
          <select id="pi-product-selector" value={product?.id ?? ''} onChange={(event) => { setSelectedProductId(event.target.value || null); setSelectedMemberId(null); setEditingActivityId(null) }} className="min-w-48 flex-1 rounded-lg border border-white/30 bg-white px-3 py-2 text-sm font-semibold text-[#1b3560] sm:flex-none" aria-label="Pilih produk riset">
            {!products.length && <option value="">Belum ada produk</option>}
            {products.map((item) => <option key={item.id} value={item.id}>{item.title} · {item.period_year}</option>)}
          </select>
          <button type="button" onClick={() => setProductEditorMode('create')} className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-white/15 px-3 py-2 text-sm font-bold text-white transition hover:bg-white/25"><Plus size={16} />Tambah produk</button>
          <button type="button" disabled={!product} onClick={() => setProductEditorMode('edit')} className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-white/15 px-3 py-2 text-sm font-bold text-white transition hover:bg-white/25 disabled:cursor-not-allowed disabled:opacity-40"><Pencil size={15} />Edit produk</button>
        </div>
      </div>
      {product ? <dl className="grid gap-3 p-4 sm:grid-cols-3 sm:p-5"><div><dt className="text-xs text-slate-500">Judul</dt><dd className="font-semibold">{product.title}</dd></div><div><dt className="text-xs text-slate-500">Periode (tahun)</dt><dd className="font-semibold">{product.period_year}</dd></div><div><dt className="text-xs text-slate-500">Pagu anggaran awal</dt><dd className="font-semibold">Rp {initialBudget.toLocaleString('id-ID')}</dd></div></dl> : <p className="p-4 text-sm text-slate-500">Belum ada produk. Tekan Tambah produk untuk membuat produk riset pertama.</p>}
    </section>

    <div className="flex min-w-0 flex-col gap-4 md:flex-row md:items-start">
      <aside className={`sticky top-20 z-20 shrink-0 self-start overflow-hidden rounded-2xl border border-[#dbe6f7] bg-white shadow-[0_6px_18px_rgba(27,63,120,0.12)] transition-[width] duration-200 lg:top-24 ${sidebarExpanded ? 'w-fit max-w-full' : 'w-14'}`}>
        <div className={`flex items-center px-1 py-1 ${sidebarExpanded ? 'justify-end' : 'justify-center'}`}>
          <button type="button" onClick={() => setSidebarExpanded((value) => !value)} aria-label={sidebarExpanded ? 'Ciutkan sidebar' : 'Perlebar sidebar'} aria-expanded={sidebarExpanded} className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[#1f4e8c] hover:bg-[#edf3fb] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2a5aa8]/40">
            {sidebarExpanded ? <ChevronLeft size={18} /> : <ChevronRight size={18} />}
          </button>
        </div>
        <nav aria-label="Menu monitoring" className={`grid grid-cols-1 gap-1 ${sidebarExpanded ? 'p-2' : 'p-1'}`}>
          {MENU_ITEMS.map(({ id, label, Icon }) => {
            const active = menu === id
            return <button key={id} type="button" onClick={() => {
              setMenu(id)
              if (id === 'members' && !selectedMemberId) setSelectedMemberId(members[0]?.id ?? null)
            }} title={!sidebarExpanded ? label : undefined} aria-current={active ? 'page' : undefined} className={`flex min-h-11 items-center rounded-xl text-left text-sm font-semibold transition-all duration-300 ease-out ${sidebarExpanded ? 'justify-start gap-3 px-3 py-2.5' : 'justify-center px-0 py-2.5'} ${active ? 'bg-[#1f4e8c] text-white shadow-md shadow-blue-950/15' : 'text-slate-600 hover:bg-[#edf3fb] hover:text-[#1f4e8c]'}`}>
              <Icon size={19} className={`shrink-0 transition-transform duration-300 ${active ? 'scale-110' : 'scale-100'}`} />
              {sidebarExpanded && <span className="truncate">{label}</span>}
            </button>
          })}
        </nav>
      </aside>

      <div className="min-w-0 flex-1">
        {menu === 'allocation' && <section className="monitoring-menu-panel rounded-2xl border border-[#dbe6f7] bg-white p-4 shadow-sm sm:p-6">
          <SectionHeading title="Alokasi Dana" description="Atur alokasi dana untuk setiap aktivitas riset anggota." />
          <div className="mb-4 grid gap-2 rounded-xl bg-[#f5f8fd] p-3 text-sm sm:grid-cols-3">
            <p>Pagu awal: <b>Rp {initialBudget.toLocaleString('id-ID')}</b></p>
            <p>Sudah dialokasikan: <b>Rp {allocatedTotal.toLocaleString('id-ID')}</b></p>
            <p>Sisa pagu: <b>Rp {remainingBudget.toLocaleString('id-ID')}</b></p>
          </div>
          {activities.length ? <div className="grid gap-3 sm:grid-cols-2">{activities.map((activity) => <article key={activity.id} className="rounded-2xl border border-[#cbd9ee] bg-white p-4 shadow-[0_6px_18px_rgba(27,63,120,0.14)] transition-all duration-200 hover:-translate-y-0.5 hover:border-[#1f4e8c] hover:shadow-[0_10px_24px_rgba(27,63,120,0.22)]">
            <p className="text-xs text-slate-500">{activity.researcherName || '(Nama periset belum diisi)'}</p><h3 className="mt-0.5 font-semibold text-[#1b3560]">{activity.title}</h3><p className="text-xs text-slate-500">{activity.unitKerja || 'Unit kerja belum diisi'}</p>
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-2 text-sm"><span>Alokasi: <b>Rp {activity.allocationAmount.toLocaleString('id-ID')}</b></span><button type="button" onClick={() => { setEditingActivityId(activity.id); setAllocationDraft(String(activity.allocationAmount)); setAllocationError('') }} className="rounded-full border border-[#9db8e0] px-3 py-1 text-xs font-bold text-[#1f4e8c] hover:bg-[#f2f6fc]">Edit alokasi</button></div>
            {editingActivityId === activity.id && <div className="mt-3 space-y-2 rounded-lg bg-[#f7f9fd] p-3">
              <label className="block text-xs font-semibold text-[#1b3560]">Nominal alokasi (Rp)<input autoFocus type="number" min="0" step="any" value={allocationDraft} onChange={(event) => setAllocationDraft(event.target.value)} className="mt-1 w-full rounded-lg border border-[#9db8e0] bg-white px-3 py-2 text-sm" /></label>
              <p className="text-xs text-slate-500">Sisa pagu sebelum perubahan: Rp {(remainingBudget + activity.allocationAmount).toLocaleString('id-ID')}</p>
              {allocationError && <p role="alert" className="text-xs text-red-700">{allocationError}</p>}
              <div className="flex justify-end gap-2"><button type="button" onClick={() => setEditingActivityId(null)} disabled={savingAllocation} className="rounded-full px-3 py-1.5 text-xs font-bold text-slate-600">Batal</button><button type="button" onClick={() => void simpanAlokasi(activity.id)} disabled={savingAllocation} className="rounded-full bg-[#1f4e8c] px-3 py-1.5 text-xs font-bold text-white disabled:opacity-50">{savingAllocation ? 'Menyimpan...' : 'Simpan'}</button></div>
            </div>}
          </article>)}</div> : <LogbookEmptyState title="Belum ada kegiatan anggota" description="Aktivitas yang dipilih untuk produk ini akan muncul di sini." />}
        </section>}

        {menu === 'members' && <section className="monitoring-menu-panel rounded-2xl border border-[#dbe6f7] bg-white p-4 shadow-sm sm:p-6">
          <SectionHeading title="Logbook Anggota" description={`Pilih periset anggota untuk melihat logbook aktivitasnya pada tahun ${year}.`} />
          {!members.length ? <LogbookEmptyState title="Belum ada anggota produk" description="Daftar periset anggota produk akan muncul di sini." /> : <div className="grid gap-4 xl:grid-cols-[minmax(220px,0.75fr)_minmax(0,2fr)]">
            <div className="max-h-[70vh] space-y-2 overflow-y-auto rounded-xl border border-[#dbe6f7] bg-[#f5f8fd] p-2">
              {members.map((member) => <button key={member.id} type="button" onClick={() => setSelectedMemberId(member.id)} className={`w-full rounded-xl border p-3 text-left transition ${selectedMemberId === member.id ? 'border-[#1f4e8c] bg-white shadow-md ring-1 ring-[#1f4e8c]/15' : 'border-transparent bg-white/65 hover:border-[#cbd9ee] hover:bg-white'}`}>
                <span className="block break-words text-sm font-bold text-[#1b3560]">{member.fullName || '(Nama belum diisi)'}</span><span className="mt-1 block text-xs text-slate-500">{member.unitKerja || 'Unit kerja belum diisi'}</span><span className="mt-2 inline-flex rounded-full bg-[#edf3fb] px-2 py-0.5 text-[11px] font-semibold text-[#1f4e8c]">{member.activityIds.length} aktivitas</span>
              </button>)}
            </div>
            <div className="min-w-0 space-y-4">
              {selectedMember && <div className="rounded-xl border border-[#dbe6f7] bg-[#f7f9fd] p-3"><h3 className="font-bold text-[#1b3560]">{selectedMember.fullName || '(Nama belum diisi)'}</h3><p className="mt-1 text-xs text-slate-500">{selectedMember.unitKerja || 'Unit kerja belum diisi'} · {year}</p></div>}
              {memberLogbookQuery.isPending && selectedMember && <DataLoading label="Memuat logbook anggota..." variant="inline" rows={3} />}
              {memberLogbookQuery.error instanceof Error && <p role="alert" className="text-sm text-red-700">Gagal memuat logbook: {memberLogbookQuery.error.message}</p>}
              {!memberLogbookQuery.isPending && !memberLogbookQuery.error && memberLogbookQuery.data?.length === 0 && <LogbookEmptyState title="Belum ada aktivitas logbook" description="Aktivitas anggota ini pada tahun yang dipilih belum tersedia." />}
              {memberLogbookQuery.data?.map((activity) => <ActivityHeader key={activity.id} activityId={activity.id} initialData={activity.header} initialMonthlyData={activity.bulanan} readOnly />)}
            </div>
          </div>}
        </section>}

        {menu === 'product-logbook' && <section className="monitoring-menu-panel rounded-2xl border border-[#dbe6f7] bg-white p-4 shadow-sm sm:p-6">
          <SectionHeading title="Logbook Produk" description={`Rekap logbook bulanan seluruh anggota dan aktivitas produk pada tahun ${year}.`} />
          {productLogbookQuery.isPending && <DataLoading label="Memuat logbook seluruh anggota..." variant="inline" rows={4} />}
          {productLogbookQuery.error instanceof Error && <p role="alert" className="text-sm text-red-700">Gagal memuat logbook produk: {productLogbookQuery.error.message}</p>}
          {!productLogbookQuery.isPending && !productLogbookQuery.error && !members.length && <LogbookEmptyState title="Belum ada anggota produk" description="Logbook produk akan tersedia setelah periset menjadi anggota." />}
          {!productLogbookQuery.isPending && !productLogbookQuery.error && members.length > 0 && <div className="space-y-4">{productMonths.map(({ monthName, entries }, monthIndex) => <section key={monthName} className="overflow-hidden rounded-2xl border border-[#d6e1f0] bg-white shadow-[0_4px_14px_rgba(27,63,120,0.09)]">
            <header className="flex items-center justify-between gap-3 px-4 py-3 text-white" style={{ background: GRAD_CARD }}><h3 className="font-extrabold">{monthName} {year}</h3><span className="rounded-full bg-white/15 px-2.5 py-1 text-xs font-semibold">{entries.length} catatan kegiatan</span></header>
            {entries.length ? <div className="space-y-3 p-3 sm:p-4">{entries.map((entry, index) => <MonthlyEntryCard key={`${entry.activityId}-${monthIndex}-${index}`} entry={entry} year={year} />)}</div> : <p className="p-4 text-sm text-slate-500">Belum ada logbook anggota yang tercatat pada bulan ini.</p>}
          </section>)}</div>}
        </section>}
      </div>
    </div>
    {productEditorMode && <PiProductEditorModal
      product={productEditorMode === 'edit' ? product : null}
      selectedActivityIds={productEditorMode === 'edit' ? activities.map((activity) => activity.id) : []}
      onClose={() => setProductEditorMode(null)}
      onSaved={(productId) => {
        setSelectedProductId(productId)
        setSelectedMemberId(null)
        setProductEditorMode(null)
        void queryClient.invalidateQueries({ queryKey: ['pi-products', session?.user.id] })
      }}
    />}
  </main>
}

function SectionHeading({ title, description }: { title: string; description: string }) {
  return <div className="mb-4 border-b border-[#e1e9f4] pb-4"><h2 className="text-lg font-extrabold text-[#1b3560]">{title}</h2><p className="mt-1 text-sm text-slate-500">{description}</p></div>
}

function MonthlyEntryCard({ entry, year }: { entry: ProductMonthEntry; year: number }) {
  const { month } = entry
  const outputs = [month.output, ...(month.outputTambahan ?? [])].filter((output) => output.jenis || output.judul || output.status || output.capaian || output.dataDukung.length)
  const hasContent = Boolean(month.aktivitas.uraian || month.aktivitas.kendala || month.aktivitas.mitigasi || month.aktivitas.dataDukung.length || outputs.length)
  return <article className="overflow-hidden rounded-xl border border-[#dce6f3] bg-white">
    <header className="border-b border-[#e4ebf5] bg-[#f5f8fd] px-3 py-2.5"><p className="text-sm font-extrabold text-[#1b3560]">{entry.researcherName || '(Nama periset belum diisi)'}</p><p className="mt-0.5 text-xs text-slate-500">{entry.activityTitle || 'Aktivitas tanpa judul'} · {month.bulan} {month.tahun ?? year}</p></header>
    {hasContent ? <div className="grid gap-4 p-3 md:grid-cols-2">
      <div className="space-y-2.5"><h4 className="text-xs font-bold uppercase tracking-wide text-[#1f4e8c]">Aktivitas</h4><MonthField label="Uraian kemajuan" value={month.aktivitas.uraian} /><MonthField label="Kendala" value={month.aktivitas.kendala} /><MonthField label="Mitigasi / rencana tindak lanjut" value={month.aktivitas.mitigasi} />{month.aktivitas.dataDukung.length > 0 && <div><p className="mb-1 text-xs font-semibold text-slate-500">Data dukung aktivitas</p><AttachmentList items={month.aktivitas.dataDukung} /></div>}</div>
      <div className="space-y-2.5"><h4 className="text-xs font-bold uppercase tracking-wide text-[#1f4e8c]">Output</h4>{outputs.length ? outputs.map((output, index) => <div key={`${output.jenis}-${index}`} className="rounded-lg border border-slate-200 bg-slate-50 p-3"><p className="text-sm font-bold text-slate-800">{output.jenis || 'Output'}{output.judul ? ` · ${output.judul}` : ''}</p><p className="mt-1 text-xs text-slate-600">Status: {output.status || '—'} · Capaian: {Number(output.capaian ?? 0)}%</p>{output.keterangan && <p className="mt-2 whitespace-pre-line text-sm text-slate-700">{output.keterangan}</p>}{output.dataDukung.length > 0 && <div className="mt-2"><AttachmentList items={output.dataDukung} /></div>}</div>) : <p className="text-sm text-slate-500">Belum ada output yang dicatat.</p>}</div>
    </div> : <p className="px-3 py-3 text-sm text-slate-500">Belum ada logbook yang dicatat pada bulan ini.</p>}
  </article>
}

function MonthField({ label, value }: { label: string; value: string }) {
  return <div><p className="text-xs font-semibold text-slate-500">{label}</p><p className="mt-0.5 whitespace-pre-line text-sm text-slate-800">{value || '—'}</p></div>
}
