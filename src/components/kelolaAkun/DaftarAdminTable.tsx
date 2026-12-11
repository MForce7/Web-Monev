import { useState } from "react";
import { kecil, kelasInput, PER_HALAMAN, type AdminRingkas } from "./shared";
import DataLoading from "@components/DataLoading";

type DaftarAdminTableProps = {
  adminList: AdminRingkas[];
  adminMemuat: boolean;
  adminGalat: string;
  onRetry: () => void;
};

export function DaftarAdminTable({ adminList, adminMemuat, adminGalat, onRetry }: DaftarAdminTableProps) {
  const [cariAdmin, setCariAdmin] = useState("");
  const [halaman, setHalaman] = useState(1);

  const q = kecil(cariAdmin);
  const adminTampil = q ? adminList.filter((a) => kecil(a.nama).includes(q)) : adminList;
  const totalHalaman = Math.max(1, Math.ceil(adminTampil.length / PER_HALAMAN));
  const halamanAktif = Math.min(halaman, totalHalaman);
  const awalHalaman = (halamanAktif - 1) * PER_HALAMAN;
  const adminHalaman = adminTampil.slice(awalHalaman, awalHalaman + PER_HALAMAN);

  return (
    <section className="overflow-hidden rounded-[18px] bg-white shadow-[0_6px_18px_rgba(27,63,120,0.14)]">
      <div className="border-b border-[#e5edf8] px-4 py-3 sm:px-5">
        <input
          type="search"
          value={cariAdmin}
          onChange={(e) => {
            setCariAdmin(e.target.value);
            setHalaman(1);
          }}
          placeholder="Cari nama admin…"
          aria-label="Cari admin"
          className={`${kelasInput()} sm:max-w-md`}
        />
      </div>

      {adminGalat && (
        <div role="alert" className="border-b border-[#fecaca] bg-[#fee2e2] px-5 py-2 text-xs font-semibold text-[#991b1b]">
          <p className="[overflow-wrap:anywhere]">Gagal memuat daftar: {adminGalat}</p>
          <button type="button" onClick={onRetry} className="mt-1 underline">
            Coba lagi
          </button>
        </div>
      )}

      {adminMemuat ? (
        <DataLoading label="Memuat daftar admin..." variant="inline" rows={2} />
      ) : adminTampil.length === 0 ? (
        <p className="px-5 py-6 text-sm text-slate-500">
          {adminList.length === 0 ? "Belum ada akun admin." : "Tidak ada yang cocok dengan pencarian."}
        </p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[360px] border-collapse text-left text-sm">
            <thead>
              <tr className="bg-[#eaf0fa] text-xs font-extrabold uppercase tracking-wide text-[#1f4e8c]">
                <th scope="col" className="w-12 px-4 py-3 text-center">No</th>
                <th scope="col" className="px-4 py-3">Nama</th>
                <th scope="col" className="px-4 py-3">Unit kerja</th>
              </tr>
            </thead>
            <tbody>
              {adminHalaman.map((a, i) => (
                <tr key={a.id} className="border-t border-[#e5edf8] hover:bg-[#f9fbfe]">
                  <td className="px-4 py-3 text-center text-xs text-slate-500">{awalHalaman + i + 1}</td>
                  <td className="px-4 py-3 font-extrabold [overflow-wrap:anywhere]">{a.nama || "(tanpa nama)"}</td>
                  <td className="px-4 py-3 text-xs text-slate-600 [overflow-wrap:anywhere]">
                    {a.unitKerja || "–"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {!adminMemuat && !adminGalat && adminTampil.length > 0 && totalHalaman > 1 && (
        <div className="flex items-center justify-between border-t border-[#e5edf8] px-4 py-3 text-xs text-slate-500 sm:px-5">
          <span>
            Menampilkan {awalHalaman + 1}–{Math.min(awalHalaman + PER_HALAMAN, adminTampil.length)} dari {adminTampil.length} admin
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setHalaman((page) => Math.max(1, page - 1))}
              disabled={halamanAktif <= 1}
              className="rounded-full border border-[#9db8e0] px-3 py-1 font-bold text-[#1f4e8c] disabled:opacity-40"
            >
              Sebelumnya
            </button>
            <span className="font-semibold text-[#1b3560]">{halamanAktif} / {totalHalaman}</span>
            <button
              type="button"
              onClick={() => setHalaman((page) => Math.min(totalHalaman, page + 1))}
              disabled={halamanAktif >= totalHalaman}
              className="rounded-full border border-[#9db8e0] px-3 py-1 font-bold text-[#1f4e8c] disabled:opacity-40"
            >
              Berikutnya
            </button>
          </div>
        </div>
      )}
    </section>
  );
}