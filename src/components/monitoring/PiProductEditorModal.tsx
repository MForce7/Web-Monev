import { useMemo, useState, type FormEvent } from 'react'
import { useQuery } from '@tanstack/react-query'
import ModalPortal from '@components/ModalPortal'
import DataLoading from '@components/DataLoading'
import { supabase } from '@lib/supabase'
import { GRAD_CARD } from '@config/Warna'

export interface EditableProduct {
  id: string
  title: string
  period_year: number
  initial_budget: number
}

interface EligibleActivity {
  researcher_id: string
  full_name: string
  unit_kerja: string
  activity_id: string
  activity_title: string
  activity_year: number | null
}

interface Props {
  product: EditableProduct | null
  selectedActivityIds: string[]
  onClose: () => void
  onSaved: (productId: string) => void
}

export default function PiProductEditorModal({ product, selectedActivityIds, onClose, onSaved }: Props) {
  const [title, setTitle] = useState(product?.title ?? '')
  const [periodYear, setPeriodYear] = useState(product?.period_year ?? new Date().getFullYear())
  const [budget, setBudget] = useState(String(product?.initial_budget ?? ''))
  const [activityIds, setActivityIds] = useState(selectedActivityIds)
  const [search, setSearch] = useState('')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const candidatesQuery = useQuery({
    queryKey: ['pi-product-eligible-activities'],
    queryFn: async () => {
      const { data, error: queryError } = await supabase.rpc('get_pi_researcher_activities')
      if (queryError) throw new Error(queryError.message)
      return (data ?? []) as EligibleActivity[]
    },
  })
  const groups = useMemo(() => {
    const keyword = search.trim().toLocaleLowerCase()
    const filtered = (candidatesQuery.data ?? []).filter((item) =>
      !keyword || item.full_name.toLocaleLowerCase().includes(keyword) || item.activity_title.toLocaleLowerCase().includes(keyword) || item.unit_kerja.toLocaleLowerCase().includes(keyword),
    )
    const byResearcher = new Map<string, { id: string; name: string; unit: string; activities: EligibleActivity[] }>()
    for (const item of filtered) {
      const group = byResearcher.get(item.researcher_id) ?? { id: item.researcher_id, name: item.full_name, unit: item.unit_kerja, activities: [] }
      group.activities.push(item)
      byResearcher.set(item.researcher_id, group)
    }
    return [...byResearcher.values()]
  }, [candidatesQuery.data, search])

  const toggleActivity = (id: string) => setActivityIds((current) => current.includes(id) ? current.filter((item) => item !== id) : [...current, id])
  const submit = async (event: FormEvent) => {
    event.preventDefault()
    setError('')
    const initialBudget = Number(budget)
    if (!title.trim() || !Number.isInteger(periodYear) || periodYear < 2000 || periodYear > 2100 || !Number.isFinite(initialBudget) || initialBudget < 0 || !activityIds.length) {
      setError('Lengkapi judul, periode, pagu, dan pilih setidaknya satu aktivitas.')
      return
    }
    setSaving(true)
    try {
      const { data, error: saveError } = await supabase.rpc('save_pi_product', {
        p_product_id: product?.id ?? null,
        p_title: title.trim(),
        p_period_year: periodYear,
        p_initial_budget: initialBudget,
        p_activity_ids: activityIds,
      })
      if (saveError) throw new Error(saveError.message)
      if (typeof data !== 'string') throw new Error('Server tidak mengembalikan ID produk.')
      onSaved(data)
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Gagal menyimpan produk.')
    } finally {
      setSaving(false)
    }
  }

  return <ModalPortal><div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/55 p-3 sm:p-5">
    <form onSubmit={(event) => void submit(event)} role="dialog" aria-modal="true" aria-labelledby="pi-product-editor-title" className="flex max-h-[94dvh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl bg-[#f2f5fa] shadow-2xl">
      <header className="flex items-start justify-between gap-4 px-5 py-4 text-white" style={{ background: GRAD_CARD }}><div><h2 id="pi-product-editor-title" className="text-lg font-extrabold">{product ? 'Edit produk riset' : 'Tambah produk riset'}</h2><p className="mt-1 text-sm text-blue-100">Atur data produk dan aktivitas yang menjadi anggotanya.</p></div><button type="button" onClick={onClose} disabled={saving} aria-label="Tutup" className="rounded-full px-2 text-xl text-white hover:bg-white/15">×</button></header>
      <div className="min-h-0 space-y-3 overflow-y-auto p-4 sm:p-5">
        <section className="grid gap-3 rounded-xl bg-white p-4 sm:grid-cols-3">
          <label className="text-sm sm:col-span-3">Judul produk<input required value={title} onChange={(event) => setTitle(event.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2" /></label>
          <label className="text-sm">Periode (tahun)<input required type="number" min="2000" max="2100" value={periodYear} onChange={(event) => setPeriodYear(Number(event.target.value))} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2" /></label>
          <label className="text-sm sm:col-span-2">Pagu anggaran awal (Rp)<input required type="number" min="0" step="any" value={budget} onChange={(event) => setBudget(event.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2" /></label>
        </section>
        <section className="rounded-xl bg-white p-4">
          <div className="flex flex-wrap items-end justify-between gap-3"><div><h3 className="font-bold text-[#1b3560]">Anggota dan aktivitas</h3><p className="mt-1 text-xs text-slate-500">Hapus centang aktivitas untuk melepasnya dari produk. Alokasi pada aktivitas yang dilepas akan dihapus.</p></div><span className="rounded-full bg-[#edf3fb] px-3 py-1 text-xs font-bold text-[#1f4e8c]">{activityIds.length} dipilih</span></div>
          <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Cari nama, unit kerja, atau aktivitas..." className="mt-3 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
          {candidatesQuery.isPending && <DataLoading label="Memuat daftar aktivitas periset..." variant="inline" rows={3} />}
          {candidatesQuery.error instanceof Error && <p role="alert" className="mt-3 text-sm text-red-700">Gagal memuat aktivitas: {candidatesQuery.error.message}</p>}
          {candidatesQuery.data && <div className="mt-3 max-h-[42vh] divide-y overflow-y-auto rounded-xl border border-slate-200">{groups.map((group) => <div key={group.id} className="p-3"><p className="mb-1 text-sm font-bold text-[#1b3560]">{group.name || '(Nama periset belum diisi)'} <span className="font-normal text-slate-500">· {group.unit || 'Unit kerja belum diisi'}</span></p><div className="space-y-1">{group.activities.map((activity) => <label key={activity.activity_id} className="flex cursor-pointer items-start gap-2 rounded-lg px-2 py-2 text-sm hover:bg-slate-50"><input type="checkbox" checked={activityIds.includes(activity.activity_id)} onChange={() => toggleActivity(activity.activity_id)} className="mt-0.5" /><span className="min-w-0"><span className="block">{activity.activity_title || '(Aktivitas tanpa judul)'}</span><span className="text-xs text-slate-500">{activity.activity_year ?? 'Tahun belum diisi'}</span></span></label>)}</div></div>)}{groups.length === 0 && <p className="p-4 text-sm text-slate-500">Tidak ada aktivitas yang cocok.</p>}</div>}
        </section>
        {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
      </div>
      <footer className="flex justify-end gap-2 border-t border-slate-200 bg-white p-4"><button type="button" onClick={onClose} disabled={saving} className="rounded-full px-4 py-2 text-sm font-bold text-slate-600">Batal</button><button type="submit" disabled={saving || candidatesQuery.isPending} className="rounded-full bg-[#1f4e8c] px-5 py-2 text-sm font-bold text-white disabled:opacity-50">{saving ? 'Menyimpan...' : 'Simpan produk'}</button></footer>
    </form>
  </div></ModalPortal>
}
