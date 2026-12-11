import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import { GRAD_CARD } from "@config/Warna.ts";
import { JUMLAH_BARIS_KOSONG } from "@config/Datacontoh.ts";
import BilahEkspor from "./BilahEkspor.tsx";
import Paginasi from "./Paginasi.tsx";
import TombolPanahGulir from "@components/TombolPanahGulir";
import { bersihkanNama, teksLink, unduhExcel, unduhPdfTabel, type Grup } from "@lib/eksporTabel.ts";
import type {
  BarisOutputRekap,
  JenisOutputRekap,
} from "@lib/supabaseRekapitulasi";

/* ---------- Kolom ---------- */
const kolom = [
  "No",
  "Nama Ketua Tim",
  "Uraian Kemajuan Aktivitas",
  "Kendala Ditemui",
  "Mitigasi / Rencana Tindak Lanjut",
  "Data Dukung Progres",
  "Jenis Output",
  "Judul Output",
  "Status",
  "Presentase Progress (%)",
  "Output Data Dukung",
];
const grid = {
  gridTemplateColumns:
    "56px minmax(0,1.2fr) minmax(0,1.6fr) minmax(0,1.2fr) minmax(0,1.4fr) minmax(0,1fr) minmax(0,1fr) minmax(0,1.6fr) minmax(0,1fr) minmax(0,0.8fr) minmax(0,1.2fr)",
};

/* ---------- Ekspor (PDF dan Excel) ---------- */
const GRUP_EKSPOR: Grup = {
  tetap: 2,
  items: [
    { label: "Kemajuan Aktivitas / Kegiatan", span: 4 },
    { label: "Output Presentase Progres", span: 5 },
  ],
};
const RATA_TENGAH = [0, 5, 6, 8, 9, 10];
const LEBAR_PDF = [8, 28, 40, 30, 36, 22, 18, 34, 16, 16, 26]; // mm
const LEBAR_XLSX = [6, 28, 40, 30, 36, 28, 20, 36, 16, 14, 30]; // karakter
const UKURAN_HALAMAN = 50;

const barisEkspor = (data: BarisOutputRekap[], denganUrl: boolean) =>
  data.map((d, i) => [
    i + 1,
    d.ketua,
    d.aktivitas.uraian,
    d.aktivitas.kendala,
    d.aktivitas.mitigasi,
    teksLink(d.aktivitas.dataDukung, denganUrl),
    d.output.jenis,
    d.output.judul,
    d.output.status,
    `${d.output.progres}%`,
    teksLink(d.output.dataDukung, denganUrl),
  ]);

function ambilData(
  semua: BarisOutputRekap[],
  jenis: JenisOutputRekap,
): BarisOutputRekap[] {
  return semua.filter((baris) => baris.output.jenis === jenis);
}

/* ---------- Komponen kecil ---------- */
function DaftarLink({ links }: { links?: BarisOutputRekap["output"]["dataDukung"] }) {
  if (!links || links.length === 0) return <span className="text-slate-400">–</span>;
  return (
    <ul className="space-y-1">
      {links.map((l, i) => (
        <li key={i}>
          <a href={l.url} target="_blank" rel="noreferrer" className="text-[#2a5aa8] hover:underline">
            {l.label}
          </a>
        </li>
      ))}
    </ul>
  );
}

function Sel({ children, kiri }: { children?: ReactNode; kiri?: boolean }) {
  return (
    <span
      className={`flex items-center border-r border-[#dbe6f7] px-3 py-2 text-xs leading-snug text-[#1b3560] last:border-r-0 [overflow-wrap:break-word] ${
        kiri ? "justify-start text-left" : "justify-center text-center"
      }`}
    >
      {children}
    </span>
  );
}

/* ---------- Tabel ---------- */
export default function Tabel2({
  jenis,
  data: semua,
  exportReady = true,
}: {
  jenis: JenisOutputRekap;
  data: BarisOutputRekap[];
  exportReady?: boolean;
}) {
  const data = useMemo(() => ambilData(semua, jenis), [semua, jenis]);
  const [halaman, setHalaman] = useState(1);
  const jumlahHalaman = Math.max(1, Math.ceil(data.length / UKURAN_HALAMAN));
  const halamanAktif = Math.min(halaman, jumlahHalaman);
  const awalHalaman = (halamanAktif - 1) * UKURAN_HALAMAN;
  const dataHalaman = data.slice(awalHalaman, awalHalaman + UKURAN_HALAMAN);
  const jumlahBaris = Math.max(dataHalaman.length, JUMLAH_BARIS_KOSONG);

  const ref = useRef<HTMLDivElement>(null);
  const [bisaKiri, setBisaKiri] = useState(false);
  const [bisaKanan, setBisaKanan] = useState(false);

  const cek = useCallback(() => {
    const el = ref.current;
    if (!el) return;
    setBisaKiri(el.scrollLeft > 4);
    setBisaKanan(el.scrollLeft + el.clientWidth < el.scrollWidth - 4);
  }, []);

  useEffect(() => {
    cek();
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(cek);
    ro.observe(el);
    return () => ro.disconnect();
  }, [cek]);

  const geser = (arah: 1 | -1) => ref.current?.scrollBy({ left: arah * 320, behavior: "smooth" });

  /* ----- unduh PDF / Excel ----- */
  const subjudul = `Jenis output: ${jenis}`;
  const namaFile = `Rekap-Output-${bersihkanNama(jenis)}`;
  const JUDUL = "Rekap Output";

  const unduhPdf = () =>
    unduhPdfTabel({
      judul: JUDUL,
      subjudul,
      ringkasan: `Jumlah data: ${data.length}`,
      namaFile,
      kolom,
      grup: GRUP_EKSPOR,
      baris: barisEkspor(data, false),
      rataTengah: RATA_TENGAH,
      lebarKolom: LEBAR_PDF,
    });

  const unduhXlsx = () =>
    unduhExcel(namaFile, [
      {
        nama: "Rekap Output",
        judul: JUDUL,
        subjudul,
        ringkasan: `Jumlah data: ${data.length}`,
        kolom,
        grup: GRUP_EKSPOR,
        baris: barisEkspor(data, true),
        rataTengah: RATA_TENGAH,
        lebarKolom: LEBAR_XLSX,
      },
    ]);

  return (
    <section className="w-full min-w-0 overflow-hidden rounded-2xl bg-white shadow-[0_6px_18px_rgba(27,63,120,0.14)]">
      {/* Bilah atas: judul + tombol unduh PDF dan Excel */}
      <BilahEkspor
        judul={`Rekap output ${jenis}`}
        subjudul={subjudul}
        onPdf={unduhPdf}
        onExcel={unduhXlsx}
        disabled={!exportReady}
      />

      {/* Petunjuk: hanya muncul kalau tabel memang bisa digeser */}
      {(bisaKiri || bisaKanan) && (
        <p className="flex items-center justify-center gap-2 border-b border-[#dbe6f7] bg-[#f5f8fd] px-3 py-1.5 text-center text-[11px] font-semibold text-[#2a5aa8] sm:text-xs">
          {bisaKiri && <span aria-hidden>←</span>}
          Geser tabel ke samping untuk melihat kolom lainnya
          {bisaKanan && (
            <span aria-hidden className="animate-pulse">
              →
            </span>
          )}
        </p>
      )}

      <div className="relative">
        <div
          ref={ref}
          onScroll={cek}
          className="overflow-x-auto overscroll-x-contain [scrollbar-color:#2a5aa8_#eaf0fa] [&::-webkit-scrollbar]:h-2.5 [&::-webkit-scrollbar-track]:bg-[#eaf0fa] [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-[#2a5aa8]"
        >
          <div className="min-w-[1200px]">
            <div
              className="grid items-stretch text-center text-xs font-bold text-white"
              style={{ ...grid, background: GRAD_CARD }}
            >
              {kolom.map((k) => (
                <span key={k} className="flex items-center justify-center border-r border-white/25 px-3 py-3 last:border-r-0">
                  {k}
                </span>
              ))}
            </div>

            <ul>
              {Array.from({ length: jumlahBaris }).map((_, i) => {
                const d = dataHalaman[i];
                return (
                  <li
                    key={d?.id ?? `${jenis}-kosong-${i}`}
                    className={`grid min-h-[52px] border-b border-[#dbe6f7] transition-colors last:border-b-0 hover:bg-[#eaf0fa] ${
                      i % 2 === 1 ? "bg-[#f5f8fd]" : "bg-white"
                    }`}
                    style={grid}
                  >
                    <Sel>{d ? awalHalaman + i + 1 : null}</Sel>
                    <Sel kiri>
                      <span className="font-medium">{d?.ketua}</span>
                    </Sel>
                    <Sel kiri>{d?.aktivitas.uraian}</Sel>
                    <Sel kiri>{d?.aktivitas.kendala}</Sel>
                    <Sel kiri>{d?.aktivitas.mitigasi}</Sel>
                    <Sel>{d && <DaftarLink links={d.aktivitas.dataDukung} />}</Sel>
                    <Sel>{d?.output.jenis}</Sel>
                    <Sel kiri>{d?.output.judul}</Sel>
                    <Sel>{d?.output.status}</Sel>
                    <Sel>{d ? `${d.output.progres}%` : null}</Sel>
                    <Sel>{d && <DaftarLink links={d.output.dataDukung} />}</Sel>
                  </li>
                );
              })}
            </ul>
          </div>
        </div>

        {/* bayangan tepi + tombol panah */}
        {bisaKanan && (
          <>
            <div className="pointer-events-none absolute inset-y-0 right-0 z-20 w-6 bg-gradient-to-l from-[#1b3f78]/15 to-transparent" />
            <TombolPanahGulir
              arah="kanan"
              onClick={() => geser(1)}
              positionClassName="top-16 right-2 z-30 -translate-y-1/2"
            />
          </>
        )}
        {bisaKiri && (
          <>
            <div className="pointer-events-none absolute inset-y-0 left-0 z-20 w-6 bg-gradient-to-r from-[#1b3f78]/15 to-transparent" />
            <TombolPanahGulir
              arah="kiri"
              onClick={() => geser(-1)}
              positionClassName="top-16 left-2 z-30 -translate-y-1/2"
            />
          </>
        )}
      </div>
      <Paginasi
        halaman={halamanAktif}
        ukuranHalaman={UKURAN_HALAMAN}
        jumlahData={data.length}
        selesai={exportReady}
        onChange={setHalaman}
      />
    </section>
  );
}