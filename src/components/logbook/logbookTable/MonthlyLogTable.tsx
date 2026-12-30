import { useEffect, useState } from 'react'
import { emptyMonth } from '@/types/monev'
import { updateMonthlyReport } from '@lib/supabaseLogbookData'
import MonthRow, { type MonthData } from './MonthRow'
import { PrintStyles, WRAP } from '@components/logbook/shared'
import { GRAD_CARD } from '@config/Warna'
import { uploadMonthlyReportAttachment } from '@lib/supabaseLogbookData'

export type { MonthData }

const WIDTHS_PERCENT = ['7%', '13%', '10%', '10%', '8%', '8%', '12%', '9%', '6%', '8%', '9%']

const AKTIVITAS = ['Uraian Kemajuan Aktivitas', 'Kendala Ditemui', 'Mitigasi / Rencana Tindak Lanjut', 'Data Dukung Progres']
const OUTPUT = ['Jenis Output', 'Judul Output', 'Status', 'Capaian (%)', 'Data Dukung Output']

interface Props {
  /**
   * ID aktivitas pemilik log bulanan ini, dipakai untuk menyimpan ke Supabase.
   * Kosongkan untuk mode lokal (mis. pratinjau import): perubahan hanya ke tampilan, tidak dikirim ke server.
   */
  activityId?: string
  initialData: MonthData[]
  onSave?(updatedData: MonthData[]): void
  isAdmin?: boolean
  readOnly?: boolean
}

export default function MonthlyLogTable({ activityId, initialData, onSave, isAdmin = false, readOnly = false }: Props) {
  const [rows, setRows] = useState(initialData)
  useEffect(() => setRows(initialData), [initialData])
  const [savingIndex, setSavingIndex] = useState<number | null>(null)
  const [saveError, setSaveError] = useState<string | null>(null)

  const commit = async (i: number, next: MonthData) => {
    setSaveError(null)

    if (activityId) {
      setSavingIndex(i)
      try {
        await updateMonthlyReport(activityId, next)
      } catch (err) {
        setSaveError((err as Error).message)
        setSavingIndex(null)
        throw err // keep the row editor open so the user can retry without losing the draft
      }
      setSavingIndex(null)
    }

    const updated = rows.map((r, idx) => (idx === i ? next : r))
    setRows(updated)
    onSave?.(updated)
  }

  return (
    <div className="w-full max-w-full min-w-0 overflow-hidden border border-slate-300 bg-white">
      <PrintStyles />

      <div className="p-3 bg-slate-50 border-b border-slate-200 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between sm:gap-3 no-print">
        <h3 className="font-bold text-slate-700 text-sm sm:text-base min-w-0">
          <i className="fa-solid fa-calendar-days mr-2 text-gov-600" /> Log Progres Bulanan
        </h3>

        <button
          type="button"
          onClick={() => window.print()}
          className="w-full sm:w-auto justify-center px-3 py-2 sm:py-1.5 bg-slate-600 hover:bg-slate-700 text-white rounded text-xs font-medium transition flex items-center gap-1.5 shrink-0"
        >
          <i className="fa-solid fa-print" /> Cetak Laporan
        </button>
      </div>

      {saveError && (
        <div className="px-3 py-2 bg-red-50 border-b border-red-200 text-xs text-red-700 break-words no-print">
          <i className="fa-solid fa-triangle-exclamation mr-1.5" />
          Gagal menyimpan: {saveError}
        </div>
      )}

      <p className="px-3 py-2 text-xs text-slate-500 lg:hidden no-print">
        Geser tabel ke samping untuk melihat semua kolom.
      </p>
      <div
        className="w-full min-w-0 overflow-x-auto overscroll-x-contain touch-auto"
        role="region"
        aria-label="Tabel log progres bulanan"
        tabIndex={0}
      >
        <table
          id="mainTable"
          className="w-full min-w-[1100px] table-fixed border-collapse text-left text-[9px] leading-tight sm:text-[11px] lg:min-w-0"
        >
          <colgroup>
            {WIDTHS_PERCENT.map((width, i) => (
              <col
                key={i}
                style={{ width }}
                className={i === WIDTHS_PERCENT.length - 1 ? 'no-print' : undefined}
              />
            ))}
          </colgroup>

          <thead style={{ background: GRAD_CARD }}>
            <tr className="border-b border-white/25 text-center font-semibold text-white">
              <th rowSpan={2} className={`border-r border-white/25 bg-[#1b3f78] p-1 sm:p-2 ${WRAP}`}>Bulan</th>
              <th colSpan={AKTIVITAS.length} className="border-r border-white/25 p-1 uppercase tracking-wider sm:p-2">Progres Aktivitas / Kegiatan</th>
              <th colSpan={OUTPUT.length} className="border-r border-white/25 p-1 uppercase tracking-wider sm:p-2">Progres Capaian Output</th>
              <th rowSpan={2} className="bg-[#1b3f78] p-1 sm:p-2 no-print">Tindakan</th>
            </tr>
            <tr className="bg-white/10 text-center font-medium text-white">
              {AKTIVITAS.map((label) => <th key={label} className={`border-r border-white/25 p-1 sm:p-1.5 ${WRAP}`}>{label}</th>)}
              {OUTPUT.map((label) => <th key={label} className={`border-r border-white/25 p-1 sm:p-1.5 ${WRAP}`}>{label}</th>)}
            </tr>
          </thead>

          <tbody id="tableBody">
            {rows.map((m, i) => (
              <MonthRow
                key={`${m.tahun ?? ''}-${m.bulan}`}
                month={m}
                onSave={(next) => commit(i, next)}
                onClear={() => commit(i, { ...emptyMonth(m.bulan), tahun: m.tahun })}
                isAdmin={isAdmin}
                readOnly={readOnly}
                uploadActivityAttachment={
                  activityId
                    ? (file) => uploadMonthlyReportAttachment(activityId, m, file, 'aktivitas')
                    : undefined
                }
                uploadOutputAttachment={
                  activityId
                    ? (file) => uploadMonthlyReportAttachment(activityId, m, file, 'output')
                    : undefined
                }
              />
            ))}
          </tbody>
        </table>
      </div>

      {savingIndex !== null && (
        <div className="px-3 py-2 bg-amber-50 border-t border-amber-200 text-xs text-amber-700 no-print">
          <i className="fa-solid fa-spinner fa-spin mr-1.5" />
          Menyimpan {rows[savingIndex]?.bulan}...
        </div>
      )}
    </div>
  )
}
