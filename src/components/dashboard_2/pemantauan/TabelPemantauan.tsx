// import { useCallback, useEffect, useRef, useState } from "react";
// import { GRAD_CARD } from "../../../config/Warna.ts";
// import { JUMLAH_BARIS_KOSONG } from "../../../config/Datacontoh.ts";
// import rekapOutput from "../../../data/rekapOutput.json";
import DropdownPusatRiset from "@components/rekapitulasi/DropdownPusatRiset.tsx";
import { memo, useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent } from "react";
import { useQuery } from "@tanstack/react-query";
import { useVirtualizer } from "@tanstack/react-virtual";
import { GRAD_CARD } from "@config/Warna.ts";
import { JUMLAH_BARIS_KOSONG } from "@config/Datacontoh.ts";
// import DropdownPusatRiset from "../DropdownPusatRiset.tsx";
import { fetchPemantauanData } from "@lib/supabasePemantauanData.ts";
import type { BarisPantau } from "./types";
import { BULAN } from "./types";
import { cetakPdfPemantauan } from "@lib/pemantauan";
import DataLoading from "@components/DataLoading";
import {
  th,
  td,
  stickyBody1,
  stickyBody2,
  responsiveStickyBody3,
  stickyBody4,
  stickyHead1,
  stickyHead2,
  responsiveStickyHead3,
  stickyHead4,
} from "./styles";
import { FragmentHead, FragmentSel, ResizeHandle } from "./SelTabel";
import { TombolPanah } from "./TombolPanah";

const COLUMN_COUNT = 4 + BULAN.length * 2;
const MIN_COLUMN_WIDTHS = [
  40, 90, 100, 100,
  ...Array.from({ length: BULAN.length }, () => [88, 100]).flat(),
];
const MAX_COLUMN_WIDTH = 720;
const EMPTY_ROWS: BarisPantau[] = [];

const BarisPemantauan = memo(function BarisPemantauan({
  row,
  index,
  measureElement,
}: {
  row?: BarisPantau;
  index: number;
  measureElement: (node: HTMLTableRowElement | null) => void;
}) {
  return (
    <tr
      ref={measureElement}
      data-index={index}
      className={`min-h-[52px] transition-colors hover:bg-[#eaf0fa] [&:last-child>td]:border-b-0 ${
        index % 2 === 1 ? "bg-[#f5f8fd]" : "bg-white"
      }`}
    >
      <td className={`${td} ${stickyBody1} h-[52px] bg-inherit`}>{row ? index + 1 : null}</td>
      <td className={`${td} ${stickyBody2} bg-inherit text-left font-medium`}>
        {row?.nama}
        {row && <span className="mt-1 block text-[10px] font-normal text-slate-500 md:hidden">{row.pusatRiset || "-"}</span>}
      </td>
      <td className={`${td} ${responsiveStickyBody3} bg-inherit text-left`} title={row?.judul}>
        {row?.judul || "-"}
      </td>
      <td className={`${td} ${stickyBody4} hidden bg-inherit text-left md:table-cell`} title={row?.pusatRiset}>
        {row?.pusatRiset || "-"}
      </td>
      {BULAN.map((bulan) => {
        const status = row?.bulan?.[bulan];
        return (
          <FragmentSel
            key={bulan}
            ada={!!row}
            status={status?.status}
            belum={status?.belumSesuai}
          />
        );
      })}
    </tr>
  );
});

// bulan tetap ada di tipe props supaya cocok dengan komponen lain, tapi tidak dipakai di sini
type Props = {
  tahun: number;
  pusatRiset: string | null;
  /** Kalau diisi, dropdown pusat riset tampil di samping tombol Cetak */
  onChangePusatRiset?: (v: string | null) => void;
};

export default function TabelPemantauan({ tahun, pusatRiset, onChangePusatRiset }: Props) {
  const [isMobile, setIsMobile] = useState(() => typeof window !== "undefined" && window.innerWidth < 768);
  const [lebarKolom, setLebarKolom] = useState<number[]>(() => {
    const mobile = typeof window !== "undefined" && window.innerWidth < 768;
    return [
      mobile ? 44 : 56,
      mobile ? 120 : 200,
      mobile ? 140 : 220,
      mobile ? 120 : 180,
      ...Array.from({ length: BULAN.length }, () => [120, 140]).flat(),
    ];
  });
  const resizeCleanup = useRef<(() => void) | null>(null);

  useEffect(() => {
    const updateBreakpoint = () => setIsMobile(window.innerWidth < 768);
    window.addEventListener("resize", updateBreakpoint);
    return () => window.removeEventListener("resize", updateBreakpoint);
  }, []);

  const mulaiUbahLebar = useCallback((index: number, event: PointerEvent<HTMLButtonElement>) => {
    event.preventDefault();
    resizeCleanup.current?.();

    const startX = event.clientX;
    const startWidth = lebarKolom[index];
    const onMove = (moveEvent: globalThis.PointerEvent) => {
      const minWidth = MIN_COLUMN_WIDTHS[index] ?? 80;
      const nextWidth = Math.max(minWidth, Math.min(MAX_COLUMN_WIDTH, startWidth + moveEvent.clientX - startX));
      setLebarKolom((current) => current.map((width, column) => column === index ? nextWidth : width));
    };
    const cleanup = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", cleanup);
      window.removeEventListener("pointercancel", cleanup);
      document.body.style.removeProperty("cursor");
      document.body.style.removeProperty("user-select");
      resizeCleanup.current = null;
    };

    resizeCleanup.current = cleanup;
    document.body.style.cursor = "col-resize";
    document.body.style.userSelect = "none";
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", cleanup);
    window.addEventListener("pointercancel", cleanup);
  }, [lebarKolom]);

  useEffect(() => () => resizeCleanup.current?.(), []);

  const totalLebarTabel = lebarKolom.reduce(
    (total, width, column) => total + (isMobile && column === 3 ? 0 : width),
    0,
  );
  const gayaSticky = {
    "--no-w": `${lebarKolom[0]}px`,
    "--nama-w": `${lebarKolom[1]}px`,
    "--judul-w": `${lebarKolom[2]}px`,
    "--unit-w": `${lebarKolom[3]}px`,
    "--sticky-w": `${lebarKolom.slice(0, 4).reduce((total, width) => total + width, 0)}px`,
  } as CSSProperties;

  /* ---------- Data ----------
     Diambil langsung dari Supabase (tabel activities + monthly_reports), lalu status
     tiap bulan dihitung lewat periksaIsi() berdasarkan isian asli logbook-nya. */
  const pemantauanQuery = useQuery({
    queryKey: ["pemantauan-status", tahun],
    queryFn: () => fetchPemantauanData(tahun),
    staleTime: 30 * 1000,
  });
  const semua = pemantauanQuery.data ?? EMPTY_ROWS;
  const memuat = pemantauanQuery.isPending;
  const galat = pemantauanQuery.error instanceof Error
    ? pemantauanQuery.error.message
    : null;

  // Daftar unit kerja / pusat riset dibentuk dari data asli (bukan daftar statis),
  // supaya pilihan filter selalu cocok dengan nilai yang benar-benar ada di database.
  const opsiPusatRiset = useMemo(() => {
    const set = new Set(semua.map((d) => d.pusatRiset).filter((v): v is string => !!v));
    const unit = Array.from(set).sort((a, b) => a.localeCompare(b));
    return ["Semua Pusat Riset", ...unit];
  }, [semua]);

  const [cari, setCari] = useState("");
  const [cariTertunda, setCariTertunda] = useState(cari);

  useEffect(() => {
    const timer = window.setTimeout(() => setCariTertunda(cari), 350);
    return () => window.clearTimeout(timer);
  }, [cari]);

  // "Semua Pusat Riset" (atau belum memilih) = tampilkan semua ketua tim
  const data = useMemo(() => {
    const kataKunci = cariTertunda.trim().toLowerCase();
    return semua.filter((d) => {
      const cocokUnit = !pusatRiset || pusatRiset === "Semua Pusat Riset" || d.pusatRiset === pusatRiset;
      const cocokNama = !kataKunci || d.nama.toLowerCase().includes(kataKunci);
      return cocokUnit && cocokNama;
    });
  }, [semua, pusatRiset, cariTertunda]);

  const jumlahBaris = Math.max(data.length, JUMLAH_BARIS_KOSONG);
  const ref = useRef<HTMLDivElement>(null);
  const tbodyRef = useRef<HTMLTableSectionElement>(null);
  const rowVirtualizer = useVirtualizer<HTMLDivElement, HTMLTableRowElement>({
    count: jumlahBaris,
    estimateSize: () => 52,
    getItemKey: (index) => data[index]?.id ?? `kosong-${index}`,
    overscan: 8,
    getScrollElement: () => ref.current,
    useFlushSync: false,
  });
  const barisVirtual = rowVirtualizer.getVirtualItems();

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
  const bisaScroll = bisaKiri || bisaKanan;

  // Belum memilih pusat riset = unduh semua pusat riset
  const namaPusat = pusatRiset ?? "Semua Pusat Riset";

  const [mencetak, setMencetak] = useState(false);

  async function handleCetak() {
    if (mencetak) return;

    try {
      setMencetak(true);
      await cetakPdfPemantauan(namaPusat, data);
    } catch (error) {
      console.error("Gagal membuat PDF:", error);
      alert("PDF gagal dibuat. Silakan coba kembali.");
    } finally {
      setMencetak(false);
    }
  }

  return (
    // Pembungkus luar membawa bayangan + sudut bulat; bagian dalam dipotong dengan clip-path
    <div className="w-full min-w-0 rounded-2xl shadow-[0_6px_18px_rgba(27,63,120,0.14)]">
      <section style={gayaSticky} className="isolate w-full overflow-hidden rounded-2xl bg-white [clip-path:inset(0_round_1rem)]">
        {/* Bilah atas: judul di kiri; dropdown pusat riset + tombol Cetak di kanan.
            z-40 supaya daftar dropdown tampil di atas tabel (kolom sticky memakai z-10 sampai z-30). */}
        <div className="relative z-40 flex flex-wrap items-center justify-between gap-x-3 gap-y-2 border-b border-[#dbe6f7] bg-white px-3 py-2 sm:px-4">
          <div className="min-w-0">
            <p className="truncate text-sm font-bold text-[#1b3560]">
              Pemantauan pengisian logbook <span className="font-semibold text-slate-500">— {tahun}</span>
            </p>
            <p className="truncate text-xs text-slate-500">{pusatRiset ?? "Semua pusat riset"}</p>
          </div>
          <div className="ml-auto flex min-w-0 flex-wrap items-center gap-2">
            <div className="w-40 min-w-0 sm:w-56">
              <input
                type="text"
                value={cari}
                onChange={(e) => setCari(e.target.value)}
                placeholder="Cari nama ketua tim..."
                aria-label="Cari nama ketua tim"
                className="w-full rounded-lg border border-[#c7d7ef] bg-white px-3 py-1.5 text-xs text-[#1b3560] placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#2a5aa8]/40"
              />
            </div>

            {onChangePusatRiset && (
              <div className="w-44 min-w-0 sm:w-60">
                <DropdownPusatRiset value={pusatRiset} onChange={onChangePusatRiset} opsi={opsiPusatRiset} />
              </div>
            )}
            <button
              type="button"
              onClick={handleCetak}
              disabled={mencetak}
              title="Unduh rekap sebagai PDF"
              style={{ background: GRAD_CARD }}
              className="flex shrink-0 items-center gap-1.5 rounded-full px-3 py-2 text-xs font-bold text-white shadow-[0_2px_8px_rgba(27,63,120,0.25)] transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:brightness-100 sm:gap-2 sm:px-4"
            >
              <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M6 9V3h12v6" />
                <path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2" />
                <rect x="6" y="14" width="12" height="7" rx="1" />
              </svg>
              {mencetak ? "Membuat PDF…" : "Cetak"}
            </button>
          </div>
        </div>

        {/* status memuat / gagal ambil data dari Supabase */}
        {memuat && (
          <DataLoading
            label="Memuat data pemantauan..."
            variant="inline"
            rows={2}
          />
        )}
        {galat && (
          <p className="border-b border-[#dbe6f7] bg-red-50 px-3 py-2 text-center text-xs text-red-600 sm:px-4">
            Gagal memuat data pemantauan: {galat}
          </p>
        )}

        {!memuat && !galat && (
          <>
            {/* petunjuk: hanya muncul kalau tabel memang bisa di-scroll */}
            {bisaScroll && (
              <p className="flex items-center justify-center gap-2 border-b border-[#dbe6f7] bg-[#f5f8fd] px-3 py-1 text-center text-[11px] font-semibold text-[#2a5aa8] sm:text-xs">
                {bisaKiri && <span aria-hidden>←</span>}
                Geser tabel ke samping untuk melihat bulan lainnya
                {bisaKanan && <span aria-hidden className="animate-pulse">→</span>}
              </p>
            )}

            <div className="relative">
              <div
                ref={ref}
                onScroll={cek}
                className="max-h-[70vh] overflow-auto overscroll-y-auto overscroll-x-contain [scrollbar-color:#2a5aa8_#eaf0fa] [&::-webkit-scrollbar]:h-2.5 [&::-webkit-scrollbar-track]:bg-[#eaf0fa] [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-[#2a5aa8]"
              >
                <table className="table-fixed border-separate border-spacing-0" style={{ width: totalLebarTabel }}>
                  <colgroup>
                    {Array.from({ length: COLUMN_COUNT }, (_, column) => (
                      <col key={column} className={column === 3 ? "hidden md:table-column" : undefined} style={{ width: lebarKolom[column] }} />
                    ))}
                  </colgroup>
                  <thead className="sticky top-0 z-30" style={{ background: GRAD_CARD }}>
                    <tr>
                      <th rowSpan={2} className={`${th} ${stickyHead1} bg-[#1b3f78] border-b pr-4 whitespace-normal break-words [overflow-wrap:anywhere]`}>
                        No <ResizeHandle column={0} label="No" onResize={mulaiUbahLebar} />
                      </th>
                      <th rowSpan={2} className={`${th} ${stickyHead2} bg-[#1b3f78] border-b text-left pr-4 whitespace-normal break-words [overflow-wrap:anywhere]`}>
                        <span className="md:hidden">Nama / Unit Kerja</span>
                        <span className="hidden md:inline">Nama Ketua Tim</span>
                        <ResizeHandle column={1} label="Nama Ketua Tim" onResize={mulaiUbahLebar} />
                      </th>
                      <th rowSpan={2} className={`${th} ${responsiveStickyHead3} bg-[#1b3f78] border-b text-left pr-4 whitespace-normal break-words [overflow-wrap:anywhere]`}>
                        Judul <ResizeHandle column={2} label="Judul" onResize={mulaiUbahLebar} />
                      </th>
                      <th rowSpan={2} className={`${th} ${stickyHead4} hidden bg-[#1b3f78] border-b text-left pr-4 whitespace-normal break-words [overflow-wrap:anywhere] md:table-cell`}>
                        Unit Kerja <ResizeHandle column={3} label="Unit Kerja" onResize={mulaiUbahLebar} />
                      </th>
                      {BULAN.map((b) => (
                        <th key={b} colSpan={2} className={`${th} border-b text-xs`}>{b}</th>
                      ))}
                    </tr>
                    <tr>
                      {BULAN.map((b, monthIndex) => (
                        <FragmentHead
                          key={b}
                          startColumn={4 + monthIndex * 2}
                          onResize={mulaiUbahLebar}
                        />
                      ))}
                    </tr>
                  </thead>

                  <tbody ref={tbodyRef}>
                    {barisVirtual.length > 0 && barisVirtual[0].start > 0 && (
                      <tr aria-hidden="true">
                        <td
                          colSpan={COLUMN_COUNT}
                          style={{ height: barisVirtual[0].start, padding: 0, border: 0 }}
                        />
                      </tr>
                    )}
                    {barisVirtual.map((baris) => (
                      <BarisPemantauan
                        key={baris.key}
                        row={data[baris.index]}
                        index={baris.index}
                        measureElement={rowVirtualizer.measureElement}
                      />
                    ))}
                    {barisVirtual.length > 0 && (
                      <tr aria-hidden="true">
                        <td
                          colSpan={COLUMN_COUNT}
                          style={{
                            height: rowVirtualizer.getTotalSize() - barisVirtual[barisVirtual.length - 1].end,
                            padding: 0,
                            border: 0,
                          }}
                        />
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>

              {/* bayangan tepi + tombol panah */}
              {bisaKanan && (
                <>
                  <div className="pointer-events-none absolute inset-y-0 right-0 z-20 w-6 bg-gradient-to-l from-[#1b3f78]/10 to-transparent" />
                  <TombolPanah arah="kanan" onClick={() => geser(1)} />
                </>
              )}
              {bisaKiri && (
                <>
                  <div
                    className="pointer-events-none absolute inset-y-0 z-20 w-6 bg-gradient-to-r from-[#1b3f78]/10 to-transparent"
                    style={{ left: "var(--sticky-w)" }}
                  />
                  <TombolPanah arah="kiri" onClick={() => geser(-1)} style={{ left: "calc(var(--sticky-w) + 8px)" }} />
                </>
              )}
            </div>
          </>
        )}
      </section>
    </div>
  );
}
