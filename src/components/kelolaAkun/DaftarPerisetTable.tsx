import { Fragment, useState } from "react";
import type { PerisetRingkas } from "@lib/supabaseLogbookData";
import { kecil, kelasInput, PER_HALAMAN, type TargetHapus } from "./shared";
import DataLoading from "@components/DataLoading";

type DaftarPerisetTableProps = {
  dbList: PerisetRingkas[];
  dbMemuat: boolean;
  dbGalat: string;
  availableYears: number[];
  globalYears: number[];
  onRetry: () => void;
  onTambahAktivitas: (p: PerisetRingkas) => void;
  onRequestDelete: (target: TargetHapus) => void;
  onSaveYears: (id: string, years: number[] | null) => Promise<void>;
};

export function DaftarPerisetTable({
  dbList,
  dbMemuat,
  dbGalat,
  availableYears,
  globalYears,
  onRetry,
  onTambahAktivitas,
  onRequestDelete,
  onSaveYears,
}: DaftarPerisetTableProps) {
  const [cari, setCari] = useState("");
  const [halaman, setHalaman] = useState(1);
  const [terbuka, setTerbuka] = useState<Set<PerisetRingkas["id"]>>(() => new Set());
  const [draftYearsById, setDraftYearsById] = useState<Record<string, number[]>>({});
  const [savingYearsFor, setSavingYearsFor] = useState<string | null>(null);
  const [yearSaveError, setYearSaveError] = useState<{ id: string; message: string } | null>(null);
  const [yearSavedFor, setYearSavedFor] = useState<string | null>(null);

  const q = kecil(cari);
  const dbTampil = q
    ? dbList.filter(
        (p) =>
          kecil(p.nama).includes(q) ||
          kecil(p.unitKerja).includes(q) ||
          p.aktivitas.some((a) => kecil(a.judul).includes(q))
      )
    : dbList;

  const totalHalaman = Math.max(1, Math.ceil(dbTampil.length / PER_HALAMAN));
  const halamanAktif = Math.min(halaman, totalHalaman);
  const awalHalaman = (halamanAktif - 1) * PER_HALAMAN;
  const dbHalaman = dbTampil.slice(awalHalaman, awalHalaman + PER_HALAMAN);

  const ubahTerbuka = (id: PerisetRingkas["id"]) =>
    setTerbuka((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const toggleDetail = (p: PerisetRingkas) => {
    if (!terbuka.has(p.id)) {
      setDraftYearsById((prev) => ({
        ...prev,
        [p.id]: [...(p.visibleLogbookYears ?? globalYears)],
      }));
      setYearSaveError(null);
      setYearSavedFor(null);
    }
    ubahTerbuka(p.id);
  };

  const saveYears = async (id: string, years: number[] | null) => {
    setSavingYearsFor(id);
    setYearSaveError(null);
    setYearSavedFor(null);
    try {
      await onSaveYears(id, years);
      setDraftYearsById((prev) => ({ ...prev, [id]: [...(years ?? globalYears)] }));
      setYearSavedFor(id);
    } catch (err) {
      setYearSaveError({ id, message: (err as Error).message });
    } finally {
      setSavingYearsFor(null);
    }
  };

  return (
    <section className="overflow-hidden rounded-[18px] bg-white shadow-[0_6px_18px_rgba(27,63,120,0.14)]">
      <div className="border-b border-[#e5edf8] px-4 py-3 sm:px-5">
        <input
          type="search"
          value={cari}
          onChange={(e) => {
            setCari(e.target.value);
            setHalaman(1);
          }}
          placeholder="Cari nama, unit, atau judul aktivitas…"
          aria-label="Cari periset"
          className={`${kelasInput()} sm:max-w-md`}
        />
      </div>

      {dbGalat && (
        <div role="alert" className="border-b border-[#fecaca] bg-[#fee2e2] px-5 py-2 text-xs font-semibold text-[#991b1b]">
          <p className="[overflow-wrap:anywhere]">Gagal memuat daftar: {dbGalat}</p>
          <button type="button" onClick={onRetry} className="mt-1 underline">
            Coba lagi
          </button>
        </div>
      )}

      {dbMemuat ? (
        <DataLoading label="Memuat daftar periset..." variant="inline" rows={3} />
      ) : dbTampil.length === 0 ? (
        <p className="px-5 py-6 text-sm text-slate-500">
          {dbList.length === 0
            ? "Belum ada periset di database. Klik “+ Periset baru” untuk menambahkan."
            : "Tidak ada yang cocok dengan pencarian."}
        </p>
      ) : (
        <>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[620px] border-collapse text-left text-sm">
              <thead>
                <tr className="bg-[#eaf0fa] text-xs font-extrabold uppercase tracking-wide text-[#1f4e8c]">
                  <th scope="col" className="w-12 px-4 py-3 text-center">No</th>
                  <th scope="col" className="px-4 py-3">Periset</th>
                  <th scope="col" className="hidden px-4 py-3 md:table-cell">Unit kerja</th>
                  <th scope="col" className="w-24 px-4 py-3 text-center">Aktivitas</th>
                  <th scope="col" className="px-4 py-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody>
                {dbHalaman.map((p, idx) => {
                  const buka = terbuka.has(p.id);
                  return (
                    <Fragment key={p.id}>
                      <tr className="border-t border-[#e5edf8] align-top hover:bg-[#f9fbfe]">
                        <td className="px-4 py-3 text-center text-xs text-slate-500">{awalHalaman + idx + 1}</td>
                        <td className="px-4 py-3">
                          <button
                            type="button"
                            onClick={() => toggleDetail(p)}
                            aria-expanded={buka}
                            aria-label={`${buka ? "Sembunyikan" : "Lihat"} detail ${p.nama}`}
                            className="flex items-start gap-2 text-left"
                          >
                            <span
                              aria-hidden="true"
                              className={`mt-0.5 inline-block text-[10px] text-[#1f4e8c] transition-transform ${buka ? "rotate-90" : ""}`}
                            >
                              ▶
                            </span>
                            <span className="font-extrabold [overflow-wrap:anywhere]">{p.nama || "(tanpa nama)"}</span>
                          </button>
                          <p className="ml-[18px] text-xs text-slate-500 md:hidden [overflow-wrap:anywhere]">
                            {p.unitKerja || "Tanpa unit kerja"}
                          </p>
                        </td>
                        <td className="hidden px-4 py-3 text-xs text-slate-600 md:table-cell [overflow-wrap:anywhere]">
                          {p.unitKerja || "–"}
                        </td>
                        <td className="px-4 py-3 text-center font-bold">{p.aktivitas.length}</td>
                        <td className="px-4 py-3">
                          <div className="flex flex-wrap justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => onTambahAktivitas(p)}
                              aria-label={`Tambah aktivitas untuk ${p.nama}`}
                              className="rounded-full border border-[#9db8e0] px-3 py-1 text-xs font-bold text-[#1f4e8c] hover:bg-[#f5f8fd]"
                            >
                              + Aktivitas
                            </button>
                            {p.aktivitas.length > 0 && (
                              <button
                                type="button"
                                onClick={() =>
                                  onRequestDelete({
                                    sumber: "db",
                                    tipe: "periset",
                                    nama: p.nama,
                                    aktivitas: p.aktivitas.map((a) => ({ id: a.id, judul: a.judul })),
                                  })
                                }
                                aria-label={`Hapus semua aktivitas ${p.nama}`}
                                className="rounded-full border border-[#fecaca] px-3 py-1 text-xs font-bold text-[#991b1b] hover:bg-[#fee2e2]"
                              >
                                Hapus aktivitas
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() =>
                                onRequestDelete({
                                  sumber: "db",
                                  tipe: "akun",
                                  id: p.id,
                                  nama: p.nama,
                                  jumlahAktivitas: p.aktivitas.length,
                                })
                              }
                              aria-label={`Hapus akun ${p.nama}`}
                              className="rounded-full bg-[#991b1b] px-3 py-1 text-xs font-bold text-white hover:bg-[#7f1d1d]"
                            >
                              Hapus akun
                            </button>
                          </div>
                        </td>
                      </tr>

                      {buka && (
                        <tr className="bg-[#f5f8fd]">
                          <td colSpan={5} className="px-4 pb-4 pt-1 sm:pl-16">
                            <div className="rounded-xl border border-[#d8e3f2] bg-white p-3 sm:p-4">
                              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                                <div>
                                  <p className="text-xs font-extrabold text-[#1b3560]">Tahun yang tampil di logbook</p>
                                  <p className="mt-1 text-[11px] text-slate-500">
                                    {p.visibleLogbookYears === null
                                      ? "Akun ini mengikuti pengaturan global."
                                      : "Akun ini menggunakan pilihan tahun khusus."}
                                  </p>
                                </div>
                                <div className="flex flex-wrap gap-2">
                                  <button
                                    type="button"
                                    onClick={() => void saveYears(p.id, draftYearsById[p.id] ?? p.visibleLogbookYears ?? globalYears)}
                                    disabled={savingYearsFor !== null}
                                    className="rounded-full bg-[#1f4e8c] px-3 py-1.5 text-[11px] font-bold text-white hover:bg-[#173c70] disabled:opacity-50"
                                  >
                                    {savingYearsFor === p.id ? "Menyimpan…" : "Simpan pilihan"}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => void saveYears(p.id, null)}
                                    disabled={savingYearsFor !== null || p.visibleLogbookYears === null}
                                    className="rounded-full border border-[#9db8e0] px-3 py-1.5 text-[11px] font-bold text-[#1f4e8c] hover:bg-[#f5f8fd] disabled:opacity-50"
                                  >
                                    Gunakan global
                                  </button>
                                </div>
                              </div>

                              {availableYears.length === 0 ? (
                                <p className="mt-3 text-xs text-slate-500">Belum ada tahun aktivitas.</p>
                              ) : (
                                <fieldset className="mt-3 flex flex-wrap gap-x-5 gap-y-2" disabled={savingYearsFor !== null}>
                                  <legend className="sr-only">Pilih tahun logbook {p.nama}</legend>
                                  {availableYears.map((year) => {
                                    const selectedYears = draftYearsById[p.id] ?? p.visibleLogbookYears ?? globalYears;
                                    return (
                                      <label key={year} className="inline-flex items-center gap-2 text-xs text-[#1b3560]">
                                        <input
                                          type="checkbox"
                                          checked={selectedYears.includes(year)}
                                          onChange={() =>
                                            setDraftYearsById((prev) => ({
                                              ...prev,
                                              [p.id]: selectedYears.includes(year)
                                                ? selectedYears.filter((value) => value !== year)
                                                : [...selectedYears, year].sort((a, b) => a - b),
                                            }))
                                          }
                                          className="h-4 w-4 accent-[#1f4e8c]"
                                        />
                                        {year}
                                      </label>
                                    );
                                  })}
                                </fieldset>
                              )}
                              {yearSaveError?.id === p.id && (
                                <p role="alert" className="mt-3 text-xs font-semibold text-red-700">{yearSaveError.message}</p>
                              )}
                              {yearSavedFor === p.id && (
                                <p role="status" className="mt-3 text-xs font-semibold text-green-700">Pengaturan tahun tersimpan.</p>
                              )}
                            </div>

                            <div className="mt-4">
                              {p.aktivitas.length === 0 ? (
                                <p className="text-xs italic text-slate-400">Belum ada aktivitas.</p>
                              ) : (
                                <ul className="space-y-1.5">
                                  {p.aktivitas.map((a) => (
                                    <li key={a.id} className="flex items-start gap-2 rounded-lg border border-[#e5edf8] bg-white px-3 py-2">
                                      <div className="min-w-0 flex-1">
                                        <p className="text-[13px] font-semibold [overflow-wrap:anywhere]">
                                          {a.judul || "(tanpa judul)"}
                                        </p>
                                        <p className="text-[11px] text-slate-500">
                                          {a.status || "Status belum diisi"} · {a.progres}%
                                        </p>
                                      </div>
                                      <button
                                        type="button"
                                        onClick={() =>
                                          onRequestDelete({ sumber: "db", tipe: "aktivitas", id: a.id, judul: a.judul, nama: p.nama })
                                        }
                                        aria-label={`Hapus aktivitas ${a.judul}`}
                                        className="shrink-0 rounded-full px-3 py-1 text-xs font-bold text-[#991b1b] hover:bg-[#fee2e2]"
                                      >
                                        Hapus
                                      </button>
                                    </li>
                                  ))}
                                </ul>
                              )}
                            </div>
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="flex flex-col gap-2 border-t border-[#e5edf8] px-4 py-3 text-xs text-slate-500 sm:flex-row sm:items-center sm:justify-between sm:px-5">
            <span>
              Menampilkan {awalHalaman + 1}–{awalHalaman + dbHalaman.length} dari {dbTampil.length} periset
            </span>
            {totalHalaman > 1 && (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setHalaman(halamanAktif - 1)}
                  disabled={halamanAktif <= 1}
                  className="rounded-full border border-[#9db8e0] px-3 py-1 font-bold text-[#1f4e8c] hover:bg-[#f5f8fd] disabled:opacity-40"
                >
                  Sebelumnya
                </button>
                <span className="font-semibold text-[#1b3560]">{halamanAktif} / {totalHalaman}</span>
                <button
                  type="button"
                  onClick={() => setHalaman(halamanAktif + 1)}
                  disabled={halamanAktif >= totalHalaman}
                  className="rounded-full border border-[#9db8e0] px-3 py-1 font-bold text-[#1f4e8c] hover:bg-[#f5f8fd] disabled:opacity-40"
                >
                  Berikutnya
                </button>
              </div>
            )}
          </div>
        </>
      )}
    </section>
  );
}