import { useEffect, useMemo } from 'react'
import type { HeaderData } from '@/types/monev'
import { STATUS_PELAKSANAAN } from '@/types/monev'
import { useLogbookDropdownSettings } from '@lib/useLogbookDropdownSettings'
import { HEADER_INPUT, Row, WRAP } from './shared'

/* ───────────────────────── Bar judul (dulu HeaderBar.tsx) ───────────────────────── */

export function HeaderBar({ isEditing, onEdit }: { isEditing: boolean; onEdit: () => void }) {
  return (
    <div
      className={`px-6 py-3 font-semibold text-lg flex items-center justify-between gap-3 text-white ${
        isEditing ? 'bg-amber-600' : 'bg-gov-700'
      }`}
    >
      <span className={`min-w-0 ${WRAP}`}>
        <i className={`fa-solid ${isEditing ? 'fa-pen-to-square' : 'fa-folder-open'} mr-2`} />
        {isEditing ? 'Edit Detail Aktivitas' : 'Detail Aktivitas & Progres Kegiatan'}
      </span>

      <div className="flex items-center gap-2 shrink-0 no-print">
        {isEditing ? (
          <span className="text-xs bg-amber-700 px-3 py-1 rounded-full text-amber-100">Mode Edit</span>
        ) : (
          <button
            type="button"
            onClick={onEdit}
            className="px-3 py-1 bg-gov-800 hover:bg-gov-900 border border-gov-500 rounded text-xs text-white transition flex items-center gap-1.5"
          >
            <i className="fa-solid fa-pen-to-square" /> Edit Detail
          </button>
        )}
      </div>
    </div>
  )
}

/* ───────────────── Dropdown sederhana TANPA opsi "Lainnya" ───────────────── */

interface PresetOption {
  readonly value: string
  readonly label: string
}

interface PlainSelectProps {
  label: string
  value: string
  options: readonly PresetOption[]
  isEditing: boolean
  onChange: (value: string) => void
}

function PlainSelect({ label, value, options, isEditing, onChange }: PlainSelectProps) {
  const current = options.find((o) => o.value === value)
  const selectedValue = current?.value ?? (value || options[0]?.value || '')

  return (
    <Row label={label}>
      {isEditing ? (
        <select
          aria-label={label}
          value={selectedValue}
          onChange={(e) => onChange(e.target.value)}
          className={`w-full p-2 text-sm ${HEADER_INPUT}`}
        >
          {!current && value && <option value={value}>{value} (lama)</option>}
          {options.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      ) : (
        <span className={`text-slate-800 ${WRAP}`}>{current?.label ?? value ?? '-'}</span>
      )}
    </Row>
  )
}

/* ───────────────── Teks terkunci (dipakai saat pilihan dipaksa oleh field lain) ───────────────── */

function LockedField({ value }: { value: string }) {
  return (
    <span className="text-slate-800">
      {value}
      <span className="ml-2 text-xs text-slate-400">(terkunci)</span>
    </span>
  )
}

/* ───────────────────────── Baris info (dulu InfoRows.tsx) ───────────────────────── */

interface InfoRowsProps {
  data: HeaderData
  isEditing: boolean
  onChange: <K extends keyof HeaderData>(field: K, value: HeaderData[K]) => void
  /** Hanya admin yang boleh mengubah field tertentu (mis. Tahun Pelaksanaan) */
  isAdmin?: boolean
}

export function InfoRows({ data, isEditing, onChange, isAdmin = false }: InfoRowsProps) {
  const { settings } = useLogbookDropdownSettings()
  const categories = settings.fundingTree
  const category = categories.find((option) => option.value === data.kategoriPendanaan)
  const kategori = data.kategoriPendanaan || 'Rupiah Murni'
  const isPnbp = kategori === 'PNBP'
  const units = useMemo(() => category?.units ?? [], [category])
  const selectedUnit = units.find((unit) => unit.value === data.unitPengampuDifa)
  const unitOptions = units.map((unit) => ({ value: unit.value, label: unit.name }))
  const programOptions = selectedUnit?.programs ?? []
  const lockedDfriProgram = programOptions[0]
  const tampilPeriode = (value: string | undefined, year: number, month: number) => {
    const [y, m] = (value || `${year}-${String(month).padStart(2, '0')}`).split('-').map(Number)
    return new Date(y, m - 1, 1).toLocaleDateString('id-ID', { month: 'long', year: 'numeric' })
  }

  // Pertahankan aturan khusus pendanaan PNBP dan unit DFRI.
  useEffect(() => {
    if (!isEditing) return
    if (isPnbp) {
      const requiredUnit = units.find((unit) => unit.value === 'ORPA') ?? units[0]
      const unitValue = requiredUnit?.value ?? 'ORPA'
      if (data.unitPengampuDifa !== unitValue) onChange('unitPengampuDifa', unitValue)
      if (data.programSkemaPendanaan !== '-') onChange('programSkemaPendanaan', '-')
    }
  }, [isEditing, isPnbp, units, data.unitPengampuDifa, data.programSkemaPendanaan, onChange])

  useEffect(() => {
    if (!isEditing) return
    if (!isPnbp && data.unitPengampuDifa === 'DFRI') {
      const programValue = lockedDfriProgram?.value ?? 'SBKU'
      if (data.programSkemaPendanaan !== programValue) onChange('programSkemaPendanaan', programValue)
    }
  }, [isEditing, isPnbp, data.unitPengampuDifa, data.programSkemaPendanaan, lockedDfriProgram, onChange])

  const handleKategoriChange = (v: string) => {
    onChange('kategoriPendanaan', v)
    if (v === 'PNBP') {
      const pnbpUnits = categories.find((option) => option.value === v)?.units ?? []
      onChange('unitPengampuDifa', (pnbpUnits.find((unit) => unit.value === 'ORPA') ?? pnbpUnits[0])?.value ?? 'ORPA')
      onChange('programSkemaPendanaan', '-')
    } else {
      const nextCategory = categories.find((option) => option.value === v)
      const firstUnit = nextCategory?.units[0]
      onChange('unitPengampuDifa', firstUnit?.value ?? '')
      onChange('programSkemaPendanaan', firstUnit?.programs[0]?.value ?? '')
    }
  }

  const handleUnitChange = (v: string) => {
    onChange('unitPengampuDifa', v)
    const nextUnit = units.find((unit) => unit.value === v)
    if (v === 'DFRI') {
      onChange('programSkemaPendanaan', nextUnit?.programs[0]?.value ?? 'SBKU')
    } else {
      onChange('programSkemaPendanaan', nextUnit?.programs[0]?.value ?? '')
    }
  }

  return (
    <>
      <PlainSelect
        label="Kategori Pendanaan"
        value={kategori}
        options={categories.map((option) => ({ value: option.value, label: option.name }))}
        isEditing={isEditing}
        onChange={handleKategoriChange}
      />

      <Row label="Unit Pengampu DIPA">
        {isEditing ? (
          isPnbp ? (
            <LockedField value={units.find((unit) => unit.value === data.unitPengampuDifa)?.name ?? 'ORPA'} />
          ) : (
            <select
              aria-label="Unit Pengampu DIPA"
              value={data.unitPengampuDifa || ''}
              onChange={(e) => handleUnitChange(e.target.value)}
              className={`w-full p-2 text-sm ${HEADER_INPUT}`}
            >
              {!unitOptions.some((option) => option.value === data.unitPengampuDifa) && data.unitPengampuDifa && (
                <option value={data.unitPengampuDifa}>{data.unitPengampuDifa} (lama)</option>
              )}
              <option value="" disabled>
                Pilih salah satu
              </option>
              {unitOptions.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          )
        ) : (
          <span className={`text-slate-800 ${WRAP}`}>
            {unitOptions.find((o) => o.value === data.unitPengampuDifa)?.label ||
              data.unitPengampuDifa ||
              '-'}
          </span>
        )}
      </Row>

      <Row label="Program / Skema Pendanaan">
        {isEditing ? (
          isPnbp ? (
            <LockedField value="-" />
          ) : data.unitPengampuDifa === 'DFRI' ? (
            <LockedField value={lockedDfriProgram?.name ?? 'SBKU'} />
          ) : (
            <select
              aria-label="Program / Skema Pendanaan"
              value={data.programSkemaPendanaan || ''}
              onChange={(e) => onChange('programSkemaPendanaan', e.target.value)}
              className={`w-full p-2 text-sm ${HEADER_INPUT}`}
            >
              <option value="" disabled>
                Pilih salah satu
              </option>
              {!programOptions.some((option) => option.value === data.programSkemaPendanaan) && data.programSkemaPendanaan && (
                <option value={data.programSkemaPendanaan}>{data.programSkemaPendanaan} (lama)</option>
              )}
              {programOptions.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.name}
                </option>
              ))}
            </select>
          )
        ) : (
          <span className={`text-slate-800 ${WRAP}`}>
            {isPnbp
              ? '-'
              : data.unitPengampuDifa === 'DFRI'
              ? lockedDfriProgram?.name ?? 'SBKU'
              : programOptions.find((o) => o.value === data.programSkemaPendanaan)?.name ||
                data.programSkemaPendanaan ||
                '-'}
          </span>
        )}
      </Row>

      <Row label="Tahun Pelaksanaan">
        {data.programSkemaPendanaan !== 'SBKU' ? (
          isEditing && isAdmin ? (
            <div className="flex flex-wrap items-center gap-2">
              <label className="text-xs text-slate-500">Mulai <input type="month" aria-label="Bulan mulai pelaksanaan" value={data.bulanMulaiPelaksanaan || `${data.tahunPelaksanaan}-01`} onChange={(e) => { onChange('bulanMulaiPelaksanaan', e.target.value); const year = Number(e.target.value.slice(0, 4)); if (year) onChange('tahunPelaksanaan', year) }} className={`p-2 text-sm ${HEADER_INPUT}`} /></label>
              <span className="text-slate-400">s.d.</span>
              <label className="text-xs text-slate-500">Selesai <input type="month" aria-label="Bulan selesai pelaksanaan" min={data.bulanMulaiPelaksanaan || undefined} value={data.bulanSelesaiPelaksanaan || `${data.tahunPelaksanaan}-12`} onChange={(e) => onChange('bulanSelesaiPelaksanaan', e.target.value)} className={`p-2 text-sm ${HEADER_INPUT}`} /></label>
            </div>
          ) : (
            <span className={`text-slate-800 ${WRAP}`}>{tampilPeriode(data.bulanMulaiPelaksanaan, data.tahunPelaksanaan, 1)} – {tampilPeriode(data.bulanSelesaiPelaksanaan, data.tahunPelaksanaan, 12)}</span>
          )
        ) : isEditing && isAdmin ? (
          <input
            type="number"
            min={2000}
            max={2100}
            step={1}
            aria-label="Tahun Pelaksanaan"
            value={data.tahunPelaksanaan}
            onChange={(e) => onChange('tahunPelaksanaan', Number(e.target.value))}
            className={`w-full p-2 text-sm ${HEADER_INPUT}`}
          />
        ) : (
          <span className={`text-slate-800 ${WRAP}`}>
            {data.tahunPelaksanaan || '-'}
            {isEditing && !isAdmin && (
              <span className="ml-2 text-xs text-slate-400">(hanya admin yang dapat mengubah)</span>
            )}
          </span>
        )}
      </Row>

      {isPnbp ? (
        <>
          <Row label="Judul Kontrak">
            {isEditing ? (
              <input
                type="text"
                aria-label="Judul Kontrak"
                value={data.judulKontrak}
                onChange={(e) => onChange('judulKontrak', e.target.value)}
                className={`w-full p-2 text-sm ${HEADER_INPUT}`}
              />
            ) : (
              <span className={`font-medium text-slate-800 ${WRAP}`}>{data.judulKontrak || '-'}</span>
            )}
          </Row>

          <Row label="Target Penerimaan">
            {isEditing ? (
              <input
                type="number"
                min={0}
                aria-label="Target Penerimaan"
                value={data.targetPenerimaan}
                onChange={(e) => onChange('targetPenerimaan', Number(e.target.value))}
                className={`w-full p-2 text-sm ${HEADER_INPUT}`}
              />
            ) : (
              <span className={`text-slate-800 ${WRAP}`}>
                Rp {Number(data.targetPenerimaan || 0).toLocaleString('id-ID')}
              </span>
            )}
          </Row>

          <Row label="Target Penggunaan">
            {isEditing ? (
              <input
                type="number"
                min={0}
                aria-label="Target Penggunaan"
                value={data.targetPenggunaan}
                onChange={(e) => onChange('targetPenggunaan', Number(e.target.value))}
                className={`w-full p-2 text-sm ${HEADER_INPUT}`}
              />
            ) : (
              <span className={`text-slate-800 ${WRAP}`}>
                Rp {Number(data.targetPenggunaan || 0).toLocaleString('id-ID')}
              </span>
            )}
          </Row>

          <Row label="Banyak Termin">
            {isEditing ? (
              <input
                type="number"
                min={0}
                step={1}
                aria-label="Banyak Termin"
                value={data.banyakTermin}
                onChange={(e) => onChange('banyakTermin', Number(e.target.value))}
                className={`w-full p-2 text-sm ${HEADER_INPUT}`}
              />
            ) : (
              <span className={`text-slate-800 ${WRAP}`}>{data.banyakTermin ?? 0} termin</span>
            )}
          </Row>

          <Row label="Status">
            {isEditing ? (
              <select
                aria-label="Status"
                value={data.statusKontrak}
                onChange={(e) => onChange('statusKontrak', e.target.value)}
                className={`w-full p-2 text-sm ${HEADER_INPUT}`}
              >
                <option value="" disabled>
                  Pilih status
                </option>
                {STATUS_PELAKSANAAN.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            ) : (
              <span className={`text-slate-800 ${WRAP}`}>{data.statusKontrak || '-'}</span>
            )}
          </Row>
        </>
      ) : (
        <Row label="Judul">
          {isEditing ? (
            <input
              type="text"
              aria-label="Judul"
              value={data.judulAktivitas}
              onChange={(e) => onChange('judulAktivitas', e.target.value)}
              className={`w-full p-2 text-sm ${HEADER_INPUT}`}
            />
          ) : (
            <span className={`font-medium text-slate-800 ${WRAP}`}>{data.judulAktivitas || '-'}</span>
          )}
        </Row>
      )}
    </>
  )
}
