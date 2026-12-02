import { useState } from "react";

type PengaturanTahunGlobalProps = {
  availableYears: number[];
  globalYears: number[];
  loading: boolean;
  saving: boolean;
  error: string;
  success: string;
  onSave: (years: number[]) => void;
};

export function PengaturanTahunGlobal({
  availableYears,
  globalYears,
  loading,
  saving,
  error,
  success,
  onSave,
}: PengaturanTahunGlobalProps) {
  const [selectedYears, setSelectedYears] = useState<number[]>(globalYears);

  const toggleYear = (year: number) => {
    setSelectedYears((current) =>
      current.includes(year)
        ? current.filter((value) => value !== year)
        : [...current, year].sort((a, b) => a - b),
    );
  };

  return (
    <section className="rounded-[18px] border border-[#d8e3f2] bg-white p-4 shadow-[0_6px_18px_rgba(27,63,120,0.08)] sm:p-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h3 className="text-sm font-extrabold text-[#1b3560]">Tampilan tahun logbook seluruh periset</h3>
          <p className="mt-1 max-w-3xl text-xs leading-relaxed text-slate-500">
            Tahun yang dipilih akan diterapkan ke semua akun periset dan menghapus pengaturan khusus per akun.
            Setelah itu, tahun periset tertentu tetap dapat diatur secara parsial di daftar akun.
          </p>
        </div>
        <button
          type="button"
          onClick={() => onSave(selectedYears)}
          disabled={loading || saving || selectedYears.length === 0 || availableYears.length === 0}
          className="shrink-0 rounded-full bg-[#1f4e8c] px-4 py-2 text-xs font-bold text-white hover:bg-[#173c70] disabled:cursor-not-allowed disabled:opacity-50"
        >
          {saving ? "Menerapkan…" : "Terapkan ke seluruh periset"}
        </button>
      </div>

      {loading ? (
        <div role="status" aria-label="Memuat pilihan tahun" className="mt-4 flex animate-pulse gap-3 motion-reduce:animate-none">
          {[0, 1, 2].map((item) => (
            <span key={item} className="h-4 w-16 rounded-full bg-slate-200" />
          ))}
        </div>
      ) : availableYears.length === 0 ? (
        <p className="mt-4 text-xs text-slate-500">Belum ada aktivitas logbook bertahun valid.</p>
      ) : (
        <fieldset className="mt-4 flex flex-wrap gap-x-5 gap-y-2" disabled={saving}>
          <legend className="sr-only">Pilih tahun logbook global</legend>
          {availableYears.map((year) => (
            <label key={year} className="inline-flex items-center gap-2 text-sm text-[#1b3560]">
              <input
                type="checkbox"
                checked={selectedYears.includes(year)}
                onChange={() => toggleYear(year)}
                className="h-4 w-4 accent-[#1f4e8c]"
              />
              {year}
            </label>
          ))}
        </fieldset>
      )}

      {error && <p role="alert" className="mt-3 text-xs font-semibold text-red-700">{error}</p>}
      {success && <p role="status" className="mt-3 text-xs font-semibold text-green-700">{success}</p>}
    </section>
  );
}
