import type { DropdownOption, LogbookOutputType } from './types'

interface OutputDropdownPreviewProps {
  activeEditor: 'target_output' | 'jenis_output' | null
  targetOutputOptions: DropdownOption[]
  selectedTargetOutputId: string
  onTargetOutputChange: (id: string) => void
  outputTypes: LogbookOutputType[]
  selectedOutputType: LogbookOutputType | undefined
  selectedStatus: DropdownOption | undefined
  onOutputTypeChange: (id: string) => void
  onStatusChange: (id: string) => void
}

const selectClass =
  'w-full min-w-0 rounded border border-slate-300 bg-white px-2 py-1.5 text-xs text-slate-800 outline-none transition focus:border-rose-400 focus:ring-2 focus:ring-rose-100 disabled:bg-slate-100'

export default function OutputDropdownPreview({
  activeEditor,
  targetOutputOptions,
  selectedTargetOutputId,
  onTargetOutputChange,
  outputTypes,
  selectedOutputType,
  selectedStatus,
  onOutputTypeChange,
  onStatusChange,
}: OutputDropdownPreviewProps) {
  const statuses = selectedOutputType?.statuses || []

  return (
    <div className="space-y-4">
      <section className={`overflow-hidden rounded-xl border bg-white ${activeEditor === 'target_output' ? 'border-rose-500 ring-2 ring-rose-200' : 'border-slate-200'}`}>
        <div className="flex items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-3 py-2">
          <h3 className="text-xs font-bold text-slate-700">Target Output Utama</h3>
          {activeEditor === 'target_output' && <span className="shrink-0 rounded-full bg-rose-100 px-2 py-0.5 text-[10px] font-semibold text-rose-700">Sedang diedit</span>}
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[300px] table-fixed border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-100 text-left font-semibold text-slate-600">
                <th className="w-2/3 p-2">Jenis Output</th>
                <th className="p-2 text-center">Jumlah</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td className="p-2">
                  <select
                    aria-label="Target Output Utama"
                    value={selectedTargetOutputId}
                    disabled={targetOutputOptions.length === 0}
                    onChange={(event) => onTargetOutputChange(event.target.value)}
                    className={selectClass}
                  >
                    {targetOutputOptions.length === 0 ? (
                      <option value="">Belum ada opsi target output</option>
                    ) : (
                      targetOutputOptions.map((option) => (
                        <option key={option.id} value={option.id}>{option.name}</option>
                      ))
                    )}
                  </select>
                </td>
                <td className="p-2 text-center font-medium text-slate-700">1 buah</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <section className={`min-w-0 overflow-hidden rounded-xl border bg-slate-100/80 p-2 ${activeEditor === 'jenis_output' ? 'border-rose-500 ring-2 ring-rose-200' : 'border-slate-200'}`}>
        <div className="mb-2 flex items-center justify-between gap-2 px-1">
          <h3 className="text-xs font-bold text-slate-700">Log Progres Bulanan (Januari - Desember)</h3>
          <span className={`shrink-0 rounded px-2 py-1 text-[10px] font-medium ${activeEditor === 'jenis_output' ? 'bg-rose-100 text-rose-700' : 'bg-slate-200 text-slate-600'}`}>
            {activeEditor === 'jenis_output' ? 'Sedang diedit' : 'Pratinjau'}
          </span>
        </div>
        <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
          <table className="w-full min-w-[730px] table-fixed border-collapse text-[10px]">
            <thead className="text-center font-semibold text-white">
              <tr className="bg-[#19354a]">
                <th rowSpan={2} className="w-16 border-r border-white/15 p-2">Bulan</th>
                <th colSpan={4} className="border-r border-white/15 bg-[#a83d46] p-2 uppercase tracking-wide">
                  Progres Aktivitas / Kegiatan
                </th>
                <th colSpan={5} className="bg-slate-800 p-2 uppercase tracking-wide">
                  Progres Capaian Output
                </th>
              </tr>
              <tr className="bg-[#19354a]">
                {[
                  'Uraian Kemajuan',
                  'Kendala',
                  'Mitigasi / Rencana',
                  'Data Dukung Progres',
                  'Jenis Output',
                  'Judul Output',
                  'Status',
                  'Capaian (%)',
                  'Data Dukung Output',
                ].map((label, index) => (
                  <th
                    key={label}
                    className={`min-w-[82px] border-r border-white/10 p-1.5 ${index === 4 ? 'bg-slate-700' : ''}`}
                  >
                    {label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              <tr className="align-top text-slate-500">
                <td className="border-r border-b border-slate-200 p-2 font-semibold text-slate-700">Januari</td>
                <td colSpan={4} className="border-r border-b border-slate-200 p-2 text-center italic">Belum ada data</td>
                <td className={`border-r border-b border-slate-200 p-1.5 ${activeEditor === 'jenis_output' ? 'border-y-2 border-l-2 border-rose-500 bg-rose-50/50' : ''}`}>
                  <select
                    aria-label="Jenis Output"
                    value={selectedOutputType?.id || ''}
                    disabled={outputTypes.length === 0}
                    onChange={(event) => onOutputTypeChange(event.target.value)}
                    className={selectClass}
                  >
                    {outputTypes.length === 0 ? (
                      <option value="">Belum ada jenis output</option>
                    ) : (
                      outputTypes.map((type) => (
                        <option key={type.id} value={type.id}>{type.name}</option>
                      ))
                    )}
                  </select>
                </td>
                <td className="border-r border-b border-slate-200 p-2 text-center">—</td>
                <td className={`border-r border-b border-slate-200 p-1.5 ${activeEditor === 'jenis_output' ? 'border-y-2 border-r-2 border-rose-500 bg-rose-50/50' : ''}`}>
                  <select
                    aria-label="Status Output"
                    value={selectedStatus?.id || ''}
                    disabled={statuses.length === 0}
                    onChange={(event) => onStatusChange(event.target.value)}
                    className={selectClass}
                  >
                    {statuses.length === 0 ? (
                      <option value="">Belum ada status</option>
                    ) : (
                      statuses.map((status) => (
                        <option key={status.id} value={status.id}>{status.name}</option>
                      ))
                    )}
                  </select>
                </td>
                <td className="border-r border-b border-slate-200 p-2 text-center">—</td>
                <td className="border-b border-slate-200 p-2 text-center">—</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>
    </div>
  )
}
