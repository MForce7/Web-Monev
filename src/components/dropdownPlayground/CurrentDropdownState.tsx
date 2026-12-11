import { Eye } from 'lucide-react'
import type { DropdownOption, LogbookOutputType } from './types'

type ActiveEditorTab = 'pendanaan' | 'target_output' | 'jenis_output'

interface FundingCategory {
  id: string
  name: string
  units: {
    id: string
    name: string
    programs: { id: string; name: string }[]
  }[]
}

interface CurrentDropdownStateProps {
  activeEditor: ActiveEditorTab
  fundingTree: FundingCategory[]
  targetOutputOptions: DropdownOption[]
  outputTypes: LogbookOutputType[]
}

export default function CurrentDropdownState({
  activeEditor,
  fundingTree,
  targetOutputOptions,
  outputTypes,
}: CurrentDropdownStateProps) {
  return (
    <div className="flex-1 overflow-y-auto rounded-2xl border border-slate-200 bg-slate-50 p-4 sm:p-6">
      <div className="mx-auto max-w-5xl space-y-4">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-rose-50 text-rose-700">
            <Eye aria-hidden="true" size={19} />
          </div>
          <div>
            <h3 className="text-base font-bold text-slate-800">Kondisi dropdown saat ini</h3>
            <p className="mt-1 text-sm leading-relaxed text-slate-600">
              Tinjau konfigurasi yang sedang digunakan. Pilih “Mulai edit” jika ingin mengubahnya.
            </p>
          </div>
        </div>

        {activeEditor === 'pendanaan' && (
          <div className="space-y-3">
            {fundingTree.map((category, categoryIndex) => (
              <section key={category.id} className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
                <h4 className="flex items-center gap-2 text-sm font-semibold text-slate-800">
                  <span className="flex h-6 w-6 items-center justify-center rounded-full bg-rose-50 text-xs font-bold text-rose-700">
                    {categoryIndex + 1}
                  </span>
                  {category.name}
                </h4>
                <div className="mt-3 space-y-2 border-l-2 border-slate-200 pl-4">
                  {category.units.map((unit) => (
                    <div key={unit.id} className="rounded-lg bg-slate-50 px-3 py-2.5">
                      <p className="text-xs font-semibold text-slate-700">{unit.name}</p>
                      {unit.programs.length > 0 && (
                        <ul className="mt-2 flex flex-wrap gap-1.5">
                          {unit.programs.map((program) => (
                            <li
                              key={program.id}
                              className="rounded-full border border-slate-200 bg-white px-2.5 py-1 text-[11px] text-slate-600"
                            >
                              {program.name}
                            </li>
                          ))}
                        </ul>
                      )}
                      {unit.programs.length === 0 && (
                        <p className="mt-1 text-[11px] italic text-slate-400">Belum ada program atau skema.</p>
                      )}
                    </div>
                  ))}
                  {category.units.length === 0 && (
                    <p className="text-xs italic text-slate-400">Belum ada unit pengampu.</p>
                  )}
                </div>
              </section>
            ))}
            {fundingTree.length === 0 && (
              <p className="rounded-xl border border-dashed border-slate-300 bg-white p-6 text-center text-sm text-slate-500">
                Belum ada kategori pendanaan.
              </p>
            )}
          </div>
        )}

        {activeEditor === 'target_output' && (
          <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="mb-3 flex items-center justify-between gap-3">
              <h4 className="text-sm font-semibold text-slate-800">Target Output Utama</h4>
              <span className="rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-medium text-slate-600">
                {targetOutputOptions.length} opsi
              </span>
            </div>
            {targetOutputOptions.length > 0 ? (
              <ol className="divide-y divide-slate-100">
                {targetOutputOptions.map((option, index) => (
                  <li key={option.id} className="flex items-center gap-3 py-2.5 text-sm text-slate-700">
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-slate-100 text-xs font-semibold text-slate-500">
                      {index + 1}
                    </span>
                    {option.name}
                  </li>
                ))}
              </ol>
            ) : (
              <p className="py-4 text-center text-sm text-slate-500">Belum ada opsi target output.</p>
            )}
          </section>
        )}

        {activeEditor === 'jenis_output' && (
          <div className="space-y-3">
            {outputTypes.map((type, index) => (
              <section key={type.id} className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
                <div className="flex items-center justify-between gap-3">
                  <h4 className="flex items-center gap-2 text-sm font-semibold text-slate-800">
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-slate-100 text-xs font-semibold text-slate-500">
                      {index + 1}
                    </span>
                    {type.name}
                  </h4>
                  <span className="text-[11px] text-slate-500">{type.statuses.length} status</span>
                </div>
                {type.statuses.length > 0 ? (
                  <ul className="mt-3 flex flex-wrap gap-1.5 pl-8">
                    {type.statuses.map((status) => (
                      <li
                        key={status.id}
                        className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] text-slate-600"
                      >
                        {status.name}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-2 pl-8 text-[11px] italic text-slate-400">Belum ada status.</p>
                )}
              </section>
            ))}
            {outputTypes.length === 0 && (
              <p className="rounded-xl border border-dashed border-slate-300 bg-white p-6 text-center text-sm text-slate-500">
                Belum ada jenis output.
              </p>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
