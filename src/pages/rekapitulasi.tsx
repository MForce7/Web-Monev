import { useEffect, useMemo, useState } from "react";
import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import Sidebar, { type PaletSidebar } from "@components/rekapitulasi/Sidebar.tsx";
import InstansiBar from "@components/rekapitulasi/InstansiBar.tsx";
import DropdownBulan from "@components/rekapitulasi/DropdownBulan.tsx";
import DropdownPusatRiset from "@components/rekapitulasi/DropdownPusatRiset.tsx";
import { CFC, RIIM, PRIS, Purwarupa, Model, Publikasi, KI, Paten, HakCipta } from "@config/Index.ts";
import {
  fetchOpsiRekapitulasi,
  fetchRekapitulasiBatch,
  type DataRekapitulasi,
  type FilterRekapitulasi,
} from "@lib/supabaseRekapitulasi";
import DataLoading from "@components/DataLoading";
import { bulanOpsi } from "@config/Datacontoh.ts";

const logbook = { CFC, RIIM, PRIS } as const; // menu yang memakai dropdown
const output = { Purwarupa, Model, Publikasi, KI, Paten, "Hak Cipta": HakCipta } as const;

/* ---------- Palet: ganti di sini saja ---------- */
const HEADER = "linear-gradient(90deg, #1b3f78 0%, #2a5aa8 100%)"; // header sidebar

const itemSidebar = {
  bg: "#f5f8fd",       // latar daftar
  hover: "#eaf0fa",    // hover item
  aktif: "#dbe6f7",    // item terpilih
  bar: "transparent",  // garis vertikal dimatikan
  ring: "transparent", // cincin dimatikan
};

const WARNA_SIDEBAR: PaletSidebar = {
  logbook: { grad: HEADER, ...itemSidebar },
  output: { grad: HEADER, ...itemSidebar },
  teks: "#1b3560",
};

const NAVY = "#1b3560";
const KOBALT = "#2a5aa8";
const RENTANG_BULAN: Record<string, string[]> = {
  "Triwulan 1": ["Januari", "Februari", "Maret"],
  "Triwulan 2": ["April", "Mei", "Juni"],
  "Triwulan 3": ["Juli", "Agustus", "September"],
  "Triwulan 4": ["Oktober", "November", "Desember"],
  "Semester 1": ["Januari", "Februari", "Maret", "April", "Mei", "Juni"],
  "Semester 2": ["Juli", "Agustus", "September", "Oktober", "November", "Desember"],
};
const NOMOR_BULAN = new Map(bulanOpsi.map((nama, index) => [nama, index + 1]));

function bulanKeNomor(bulan: string | null): number[] | null {
  if (!bulan || bulan.startsWith("Semua")) return null;
  const daftarBulan = RENTANG_BULAN[bulan] ?? [bulan];
  return daftarBulan
    .map((nama) => NOMOR_BULAN.get(nama))
    .filter((nomor): nomor is number => nomor !== undefined);
}

/* ---------- Jaring pengaman ----------
   Warna tabel 2, tabel 3, dan dropdown sudah diatur di komponennya masing-masing.
   Bagian ini hanya menangkap sisa kelas merah bawaan Tailwind di komponen lain
   (misalnya tabel Rekap Logbook) supaya tidak ada merah yang lolos. */
const CSS_TEMA = `
.tabel-biru [class~="bg-red-50"], .tabel-biru [class~="bg-red-100"], .tabel-biru [class~="bg-red-200"],
.tabel-biru [class~="bg-rose-50"], .tabel-biru [class~="bg-rose-100"], .tabel-biru [class~="bg-rose-200"] {
  background-color: ${itemSidebar.aktif} !important;
}
.tabel-biru [class~="bg-red-300"], .tabel-biru [class~="bg-red-400"], .tabel-biru [class~="bg-red-500"],
.tabel-biru [class~="bg-rose-300"], .tabel-biru [class~="bg-rose-400"], .tabel-biru [class~="bg-rose-500"] {
  background-color: ${KOBALT} !important;
}
.tabel-biru [class~="bg-red-600"], .tabel-biru [class~="bg-red-700"], .tabel-biru [class~="bg-red-800"],
.tabel-biru [class~="bg-rose-600"], .tabel-biru [class~="bg-rose-700"] {
  background-color: #1b3f78 !important;
}
.tabel-biru [class*="text-red-"], .tabel-biru [class*="text-rose-"] { color: ${NAVY} !important; }
.tabel-biru [class*="border-red-"], .tabel-biru [class*="border-rose-"] { border-color: ${itemSidebar.aktif} !important; }
`;
export default function Rekapitulasi() {
  const [menu, setMenu] = useState("CFC");
  const [bulan, setBulan] = useState<string | null>(
    () => bulanOpsi[new Date().getMonth()] ?? bulanOpsi[0],
  );
  const tahunBerjalan = new Date().getFullYear();
  const [tahun, setTahun] = useState(String(tahunBerjalan));
  const [pusatRiset, setPusatRiset] = useState<string | null>(null);
  const isLogbook = menu in logbook;
  const filterRekap = useMemo<FilterRekapitulasi>(() => ({
    tampilan: isLogbook ? "logbook" : "output",
    menu,
    tahun: tahun === "semua" ? null : Number(tahun),
    bulan: bulanKeNomor(bulan),
    pusatRiset: isLogbook && pusatRiset && !pusatRiset.startsWith("Semua")
      ? pusatRiset
      : null,
  }), [isLogbook, menu, tahun, bulan, pusatRiset]);

  const rekapQuery = useInfiniteQuery({
    queryKey: ["rekapitulasi", filterRekap],
    queryFn: ({ pageParam, signal }) =>
      fetchRekapitulasiBatch(filterRekap, pageParam, signal),
    initialPageParam: 0,
    getNextPageParam: (halaman) => halaman.offsetLanjut,
    staleTime: 60 * 1000,
  });
  const {
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
    isFetchNextPageError,
  } = rekapQuery;

  useEffect(() => {
    if (
      hasNextPage &&
      !isFetchingNextPage &&
      !isFetchNextPageError
    ) {
      void fetchNextPage();
    }
  }, [
    fetchNextPage,
    hasNextPage,
    isFetchNextPageError,
    isFetchingNextPage,
  ]);

  const dataRekap = useMemo<DataRekapitulasi>(() => {
    const halamanRekap = rekapQuery.data?.pages ?? [];
    return {
      logbook: halamanRekap.flatMap((halaman) => halaman.data.logbook),
      output: halamanRekap.flatMap((halaman) => halaman.data.output),
    };
  }, [rekapQuery.data]);
  const memuatRekap = rekapQuery.isPending;
  const galatRekap = !rekapQuery.data && rekapQuery.error instanceof Error
    ? rekapQuery.error.message
    : null;

  const opsiQuery = useQuery({
    queryKey: ["rekapitulasi-filter-options"],
    queryFn: ({ signal }) => fetchOpsiRekapitulasi(signal),
    staleTime: 5 * 60 * 1000,
  });
  const opsiPusatRiset = opsiQuery.data?.pusatRiset ?? Array.from(
    new Set(dataRekap.logbook.map((baris) => baris.pusatRiset).filter(Boolean)),
  ).sort((a, b) => a.localeCompare(b, "id"));

  const opsiTahun = useMemo(() => {
    const tahunData = [...dataRekap.logbook, ...dataRekap.output]
      .map((baris) => baris.tahun)
      .filter((nilai): nilai is number => nilai !== null);
    return Array.from(new Set([tahunBerjalan, ...tahunData, ...(opsiQuery.data?.tahun ?? [])]))
      .sort((a, b) => b - a);
  }, [dataRekap, opsiQuery.data?.tahun, tahunBerjalan]);

  const cobaMuatUlang = () => {
    if (rekapQuery.isFetchNextPageError) {
      void rekapQuery.fetchNextPage();
    } else {
      void rekapQuery.refetch();
    }
  };
  const eksporSiap = !memuatRekap &&
    !rekapQuery.hasNextPage &&
    !rekapQuery.isFetchingNextPage;
  const dataDimuat = isLogbook ? dataRekap.logbook.length : dataRekap.output.length;

  // `null` kalau menu yang dipilih bukan milik kelompok itu (memperbaiki error TS 2774)
  const Logbook = menu in logbook ? logbook[menu as keyof typeof logbook] : null;
  const Output = menu in output ? output[menu as keyof typeof output] : null;

  return (
    <div className="mt-20 flex min-h-screen w-full max-w-full flex-col overflow-x-hidden bg-[#f2f5fa]" translate="no">
      <style>{CSS_TEMA}</style>
      {/* HP: sidebar di atas (menumpuk), tablet ke atas: sidebar di kiri */}
      <div className="flex min-w-0 flex-1 flex-col md:flex-row">
        <Sidebar active={menu} onChange={setMenu} warna={WARNA_SIDEBAR} />
        <main className="min-w-0 flex-1">
          {/* Bilah instansi: dipakai apa adanya, sama persis dengan Rekap Pendanaan */}
          <InstansiBar />

          <div className="min-w-0 px-3 pb-4 pt-3 sm:px-4 md:px-6 md:pt-4">
            {(Logbook || Output) && (
              <div className="mx-auto mb-3 grid w-full max-w-4xl grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                <DropdownBulan value={bulan} onChange={setBulan} />
                <label className="sr-only" htmlFor="rekap-tahun">Pilih tahun rekapitulasi</label>
                <select
                  id="rekap-tahun"
                  value={tahun}
                  onChange={(event) => setTahun(event.target.value)}
                  className="h-9 w-full min-w-0 rounded-[1.1rem] border border-[#dbe6f7] bg-white px-4 text-center text-sm font-bold text-[#1b3560] shadow-[0_4px_12px_rgba(27,63,120,0.14)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2a5aa8]/30"
                >
                  <option value="semua">Semua tahun</option>
                  {opsiTahun.map((nilai) => (
                    <option key={nilai} value={nilai}>{nilai}</option>
                  ))}
                </select>
                {Logbook && (
                  <DropdownPusatRiset
                    value={pusatRiset}
                    onChange={setPusatRiset}
                    opsi={[...opsiPusatRiset, "Semua Pusat Riset"]}
                  />
                )}
              </div>
            )}
            {opsiQuery.error instanceof Error && (
              <div className="mx-auto mb-3 flex max-w-4xl items-center justify-between gap-3 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">
                <p role="alert">Gagal memuat opsi filter: {opsiQuery.error.message}</p>
                <button type="button" onClick={() => void opsiQuery.refetch()} className="shrink-0 font-bold underline">
                  Coba lagi
                </button>
              </div>
            )}
            <div className="tabel-biru min-w-0">
              {Logbook ? (
                memuatRekap ? (
                  <DataLoading
                    label="Memuat rekapitulasi dari Supabase..."
                    variant="inline"
                    rows={4}
                  />
                ) : galatRekap ? (
                  <div className="flex flex-col items-center gap-3 rounded-xl bg-white p-6 text-center">
                    <p role="alert" className="text-sm text-red-600">
                      Gagal memuat data: {galatRekap}
                    </p>
                    <button
                      type="button"
                      onClick={cobaMuatUlang}
                      className="rounded-full bg-[#1b3f78] px-4 py-2 text-xs font-bold text-white"
                    >
                      Coba lagi
                    </button>
                  </div>
                ) : (
                  <>
                    <Logbook
                      key={`logbook-${menu}-${tahun}-${bulan}-${pusatRiset ?? ""}`}
                      bulan={bulan}
                      pusatRiset={pusatRiset}
                      data={dataRekap.logbook}
                      exportReady={eksporSiap}
                    />
                    <StatusPemuatanBertahap
                      jumlah={dataDimuat}
                      sedangMemuat={rekapQuery.isFetchingNextPage}
                      adaLagi={!!rekapQuery.hasNextPage}
                      galat={rekapQuery.isFetchNextPageError ? rekapQuery.error : null}
                      onRetry={cobaMuatUlang}
                    />
                  </>
                )
              ) : Output ? (
                memuatRekap ? (
                  <DataLoading
                    label="Memuat rekapitulasi dari Supabase..."
                    variant="inline"
                    rows={4}
                  />
                ) : galatRekap ? (
                  <div className="flex flex-col items-center gap-3 rounded-xl bg-white p-6 text-center">
                    <p role="alert" className="text-sm text-red-600">
                      Gagal memuat data: {galatRekap}
                    </p>
                    <button
                      type="button"
                      onClick={cobaMuatUlang}
                      className="rounded-full bg-[#1b3f78] px-4 py-2 text-xs font-bold text-white"
                    >
                      Coba lagi
                    </button>
                  </div>
                ) : (
                  <>
                    <Output
                      key={`output-${menu}-${tahun}-${bulan}`}
                      data={dataRekap.output}
                      exportReady={eksporSiap}
                    />
                    <StatusPemuatanBertahap
                      jumlah={dataDimuat}
                      sedangMemuat={rekapQuery.isFetchingNextPage}
                      adaLagi={!!rekapQuery.hasNextPage}
                      galat={rekapQuery.isFetchNextPageError ? rekapQuery.error : null}
                      onRetry={cobaMuatUlang}
                    />
                  </>
                )
              ) : null}
            </div>
          </div>
        </main>
      </div>
    </div>
  );
}

function StatusPemuatanBertahap({
  jumlah,
  sedangMemuat,
  adaLagi,
  galat,
  onRetry,
}: {
  jumlah: number;
  sedangMemuat: boolean;
  adaLagi: boolean;
  galat: Error | null;
  onRetry: () => void;
}) {
  if (!adaLagi && !galat) return null;

  return (
    <div className="mt-3 flex flex-wrap items-center justify-center gap-2 rounded-xl bg-white px-4 py-3 text-center text-xs text-slate-600 shadow-sm">
      {sedangMemuat ? (
        <p role="status">Memuat bertahap… {jumlah} baris sudah tersedia.</p>
      ) : galat ? (
        <>
          <p role="alert">Pemuatan lanjutan gagal: {galat.message}</p>
          <button type="button" onClick={onRetry} className="font-bold text-[#2a5aa8] underline">
            Coba lagi
          </button>
        </>
      ) : null}
    </div>
  );
}