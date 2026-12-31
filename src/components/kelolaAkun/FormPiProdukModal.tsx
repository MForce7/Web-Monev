import { useMemo, useState, type FormEvent } from 'react'
import ModalPortal from '@components/ModalPortal'
import { panggilManageResearcher } from './shared'
import type { PerisetRingkas } from '@lib/supabaseLogbookData'
import { GRAD_CARD } from '@config/Warna'

export function FormPiProdukModal({ researchers, onClose, onSaved }: {
  researchers: PerisetRingkas[]
  onClose: () => void
  onSaved: () => void
}) {
  const [nama, setNama] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [unitKerja, setUnitKerja] = useState('')
  const [satuanKerja, setSatuanKerja] = useState('Organisasi Riset Penerbangan dan Antariksa')
  const [judul, setJudul] = useState('')
  const [periode, setPeriode] = useState(new Date().getFullYear())
  const [pagu, setPagu] = useState('')
  const [activities, setActivities] = useState<string[]>([])
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const [search, setSearch] = useState('')
  const filtered = useMemo(() => researchers.filter((p) =>
    p.aktivitas.length > 0 && (!search.trim() || p.nama.toLowerCase().includes(search.toLowerCase()) || p.aktivitas.some((activity) => activity.judul.toLowerCase().includes(search.toLowerCase()))),
  ), [researchers, search])
  const toggle = (id: string) => setActivities((current) => current.includes(id) ? current.filter((x) => x !== id) : [...current, id])

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    setError('')
    if (!nama.trim() || !email.trim() || password.length < 8 || !unitKerja.trim() || !judul.trim() || !Number.isFinite(Number(pagu)) || Number(pagu) < 0 || activities.length === 0) {
      setError('Lengkapi identitas akun dan data produk, lalu pilih setidaknya satu kegiatan periset.')
      return
    }
    setSaving(true)
    try {
      await panggilManageResearcher({
        action: 'create_product_pi',
        identitas: { nama: nama.trim(), email: email.trim().toLowerCase(), password, unitKerja: unitKerja.trim(), satuanKerja: satuanKerja.trim() },
        produk: { judul: judul.trim(), periode: Number(periode), paguAnggaranAwal: Number(pagu) },
        activityIds: activities,
      })
      onSaved()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal membuat akun Kepala Pusat Riset.')
    } finally {
      setSaving(false)
    }
  }

  return <ModalPortal><div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-900/50 p-3 sm:p-5">
    <form onSubmit={(event) => void submit(event)} className="flex max-h-[94dvh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl bg-[#f2f5fa] shadow-2xl" role="dialog" aria-modal="true" aria-labelledby="pi-produk-title">
      <header className="flex items-start justify-between border-b border-white/15 px-5 py-4 text-white" style={{ background: GRAD_CARD }}><div><h2 id="pi-produk-title" className="font-extrabold text-lg">Buat akun Kepala Pusat Riset</h2><p className="text-sm text-blue-100">Isi data produk dan pilih kegiatan periset.</p></div><button type="button" onClick={onClose} disabled={saving} className="rounded-full px-2 text-xl text-white hover:bg-white/15">×</button></header>
      <div className="overflow-y-auto p-4 sm:p-6">
        <section className="grid gap-3 rounded-xl bg-white p-4 sm:grid-cols-2"><h3 className="sm:col-span-2 font-bold">Identitas akun</h3>
          <label className="text-sm">Nama Kepala<input required value={nama} onChange={(e) => setNama(e.target.value)} className="mt-1 w-full rounded-lg border p-2" /></label>
          <label className="text-sm">Unit kerja<input required value={unitKerja} onChange={(e) => setUnitKerja(e.target.value)} className="mt-1 w-full rounded-lg border p-2" /></label>
          <label className="text-sm sm:col-span-2">Satuan kerja<input required value={satuanKerja} onChange={(e) => setSatuanKerja(e.target.value)} className="mt-1 w-full rounded-lg border p-2" /></label>
          <label className="text-sm">Email<input required type="email" value={email} onChange={(e) => setEmail(e.target.value)} className="mt-1 w-full rounded-lg border p-2" /></label>
          <label className="text-sm">Password (min. 8 karakter)<input required type="password" minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} className="mt-1 w-full rounded-lg border p-2" /></label>
        </section>
        <section className="mt-3 grid gap-3 rounded-xl bg-white p-4 sm:grid-cols-3"><h3 className="sm:col-span-3 font-bold">Aktivitas produk</h3>
          <label className="text-sm sm:col-span-3">Judul<input required value={judul} onChange={(e) => setJudul(e.target.value)} className="mt-1 w-full rounded-lg border p-2" /></label>
          <label className="text-sm">Periode (tahun)<input required type="number" min={2000} max={2100} value={periode} onChange={(e) => setPeriode(Number(e.target.value))} className="mt-1 w-full rounded-lg border p-2" /></label>
          <label className="text-sm sm:col-span-2">Pagu Anggaran Awal (Rp)<input required type="number" min={0} step="any" value={pagu} onChange={(e) => setPagu(e.target.value)} className="mt-1 w-full rounded-lg border p-2" /></label>
        </section>
        <section className="mt-3 rounded-xl bg-white p-4"><h3 className="font-bold">Kegiatan periset anggota</h3><p className="mb-3 text-xs text-slate-500">Pilih kegiatan yang akan ditampilkan di Monitoring. Centang judul kegiatan, bukan nama periset.</p>
          <input placeholder="Cari nama periset atau judul kegiatan..." value={search} onChange={(e) => setSearch(e.target.value)} className="mb-2 w-full rounded-lg border p-2 text-sm" />
          <div className="max-h-64 overflow-y-auto divide-y rounded-lg border">{filtered.map((p) => <div key={p.id} className="px-3 py-2"><p className="mb-1 text-sm font-bold text-[#1b3560]">{p.nama}<span className="ml-2 text-xs font-normal text-slate-500">{p.unitKerja}</span></p><div className="space-y-1">{p.aktivitas.map((activity) => <label key={activity.id} className="flex cursor-pointer items-start gap-2 rounded-md px-2 py-1.5 text-sm hover:bg-slate-50"><input type="checkbox" checked={activities.includes(activity.id)} onChange={() => toggle(activity.id)} className="mt-0.5" /><span className="min-w-0"><span className="block">{activity.judul || '(Aktivitas tanpa judul)'}</span><span className="text-xs text-slate-500">{activity.tahunPelaksanaan ?? 'Tahun belum diisi'}</span></span></label>)}</div></div>)}{filtered.length === 0 && <p className="p-3 text-sm text-slate-500">Tidak ada kegiatan yang cocok.</p>}</div>
          <p className="mt-2 text-xs text-slate-500">{activities.length} kegiatan dipilih</p>
        </section>
        {error && <p role="alert" className="mt-3 rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
      </div>
      <footer className="flex justify-end gap-2 border-t bg-white p-4"><button type="button" onClick={onClose} disabled={saving} className="rounded-full px-4 py-2 text-sm font-bold">Batal</button><button disabled={saving} className="rounded-full bg-[#1f4e8c] px-5 py-2 text-sm font-bold text-white disabled:opacity-50">{saving ? 'Menyimpan…' : 'Buat akun Kepala Pusat Riset'}</button></footer>
    </form>
  </div></ModalPortal>
}
