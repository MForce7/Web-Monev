import {
  Fragment,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ComponentProps,
  type DragEvent,
} from "react";

import InstansiBar from "@components/rekapitulasi/InstansiBar.tsx";
import ModalPortal from "@components/ModalPortal";
import Badge, { WARNA_BADGE } from "@components/importjson/Badge";
import Langkah from "@components/importjson/Langkah";
import TombolGradasi from "@components/importjson/TombolGradasi";
import { GRAD } from "@components/importjson/konstanta";

import DaftarMasalah, { useSelesai } from "@components/importjson/Daftarmasalah";
import MonthlyLogTable from "@components/logbook/logbookTable/MonthlyLogTable";
import type { MonthData } from "@components/logbook/logbookTable/MonthlyLogTable";

import {
  buatPrompt,
  bulanAdaIsi,
  gabungEntri,
  idMasalah,
  parseBerkas,
  type EntriLogbook,
  type HasilEntri,
} from "@lib/validasiLogbook";
import { BULAN } from "@lib/LogbookData";
import { JENIS_OUTPUT, PROGRAM_SKEMA_PENDANAAN, UNIT_PENGAMPU_DIFA } from "@lib/config";
import { nextFreeJenis } from "@lib/outputOptions";
import {
  fetchAllResearchers,
  fetchProfileWithActivities,
  simpanImportLogbookDiDb,
  updateActivityHeaderInDb,
  updateMonthlyReport,
} from "@lib/supabaseLogbookData";
import {
  emptyHeaderData,
  KATEGORI_PENDANAAN,
  STATUS_PELAKSANAAN,
  type HeaderData,
  type TargetOutput,
  type ActivityEntry,
} from "@/types/monev";
import { InfoRows } from "@components/logbook/headerInfo";
import TargetProgressRows from "@components/logbook/TargetProgressRows";

/* ───────── Konstanta & helper ───────── */

const WARNA_GALAT = "bg-[#fee2e2] text-[#991b1b]";

const th =
  "border-b border-r border-white/25 px-3 py-2 text-center text-xs font-bold text-white last:border-r-0";
const td =
  "border-b border-r border-[#dbe6f7] px-3 py-2 align-top text-sm text-[#1b3560] last:border-r-0";
const teks = "whitespace-pre-line [overflow-wrap:anywhere]";

const KOLOM = [
  ["No", "w-[48px]"],
  ["Nama Ketua Tim", "min-w-[200px] !text-left"],
  ["Judul Aktivitas", "min-w-[260px]"],
  ["Target Output", "min-w-[160px]"],
  ["Status Pelaksanaan", "min-w-[130px]"],
  ["Progres", "w-[90px]"],
  ["Bulan Terisi", "w-[90px]"],
  ["Validasi", "min-w-[140px]"],
] as const;

const IKON = {
  unduh: "M12 3v12M7 11l5 5 5-5M4 20h16",
  salin: "M11 9h7a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2h-7a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2zM5 15V6a2 2 0 0 1 2-2h9",
  centang: "M5 12l5 5 9-10",
};

function Ikon({ d, lebar = 2.2 }: { d: string; lebar?: number }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className="h-4 w-4 shrink-0"
      fill="none"
      stroke="currentColor"
      strokeWidth={lebar}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={d} />
    </svg>
  );
}

const kosong = <span className="text-slate-400">–</span>;

const jmlGalat = (h: HasilEntri) =>
  h.masalah.filter((x) => x.level === "galat").length;

/** Peringatan yang belum ditandai selesai */
const peringatanBelum = (h: HasilEntri, selesai: Set<string>) =>
  h.masalah.filter(
    (x) => x.level === "peringatan" && !selesai.has(idMasalah(h.nama, x))
  ).length;

const teksTarget = (e: EntriLogbook) =>
  e.header.targetOutputs
    .filter((t) => t.jenis)
    .map((t) => `${t.jumlah} ${t.jenis}`)
    .join(", ");

/** Gabung hasil import baru ke daftar yang sudah ada (ketua yang sama digabung per bulan) */
function gabungHasil(lama: HasilEntri[], baru: HasilEntri[]) {
  const kunci = (h: HasilEntri) =>
    `${h.nama.trim().toLocaleLowerCase()}|${h.entri.header.unitKerja.trim().toLocaleLowerCase()}`;
  const peta = new Map(lama.map((h) => [kunci(h), h]));
  let diperbarui = 0;

  for (const h of baru) {
    const id = kunci(h);
    const ada = peta.get(id);
    if (!ada) {
      peta.set(id, h);
      continue;
    }
    diperbarui++;
    const pesanLama = new Set(ada.masalah.map((x) => x.pesan));
    peta.set(id, {
      nama: h.nama,
      entri: gabungEntri(ada.entri, h.entri),
      masalah: [...ada.masalah, ...h.masalah.filter((x) => !pesanLama.has(x.pesan))],
    });
  }

  return { daftar: [...peta.values()], diperbarui };
}

type ConflictChoice = "incoming" | "current";
type ConflictField = { key: keyof HeaderData; label: string };
type ImportConflict = {
  id: string;
  index: number;
  incoming: HasilEntri;
  current: ActivityEntry;
};

const CONFLICT_FIELDS: ConflictField[] = [
  { key: "namaKetua", label: "Nama ketua" },
  { key: "unitKerja", label: "Unit kerja" },
  { key: "satuanKerja", label: "Satuan kerja" },
  { key: "judulAktivitas", label: "Judul aktivitas" },
  { key: "tahunPelaksanaan", label: "Tahun pelaksanaan" },
  { key: "targetOutputs", label: "Target output" },
  { key: "progresTotal", label: "Progres total" },
  { key: "progresKeterangan", label: "Keterangan progres" },
  { key: "statusPelaksanaan", label: "Status aktivitas" },
  { key: "kategoriPendanaan", label: "Kategori pendanaan" },
  { key: "unitPengampuDifa", label: "Unit Pengampu DIPA" },
  { key: "programSkemaPendanaan", label: "Program / skema pendanaan" },
  { key: "judulKontrak", label: "Judul kontrak" },
  { key: "targetPenerimaan", label: "Target penerimaan" },
  { key: "targetPenggunaan", label: "Target penggunaan" },
  { key: "banyakTermin", label: "Banyak termin" },
  { key: "statusKontrak", label: "Status kontrak" },
];

const hasHeaderField = (header: HeaderData, field: keyof HeaderData) =>
  Object.prototype.hasOwnProperty.call(header, field);

const sameValue = (left: unknown, right: unknown) =>
  JSON.stringify(left ?? null) === JSON.stringify(right ?? null);

function formatHeaderValue(field: keyof HeaderData, value: unknown): string {
  if (field === "targetOutputs" && Array.isArray(value)) {
    return value.map((target) => `${target.jumlah} × ${target.jenis || "Jenis belum dipilih"}`).join(", ") || "—";
  }
  if (field === "targetPenerimaan" || field === "targetPenggunaan") {
    return `Rp ${Number(value ?? 0).toLocaleString("id-ID")}`;
  }
  if (field === "banyakTermin") return `${value ?? 0} termin`;
  if (value == null || value === "") return "—";
  return String(value);
}

function monthSignature(month: MonthData): string {
  return JSON.stringify({
    aktivitas: month.aktivitas,
    output: [month.output, ...(month.outputTambahan ?? [])],
  });
}

function monthSummary(month: MonthData | undefined): string {
  if (!month || !bulanAdaIsi(month)) return "Belum ada data";
  const parts = [
    month.aktivitas.uraian && `Uraian: ${month.aktivitas.uraian}`,
    month.aktivitas.kendala && `Kendala: ${month.aktivitas.kendala}`,
    month.aktivitas.mitigasi && `Mitigasi: ${month.aktivitas.mitigasi}`,
    ...[month.output, ...(month.outputTambahan ?? [])]
      .filter((output) => output.jenis || output.judul || output.status || output.capaian > 0)
      .map((output) => {
        const detail = [output.jenis, output.judul, output.status, `${output.capaian}%`]
          .filter(Boolean)
          .join(" · ");
        return `Output: ${detail}`;
      }),
  ].filter(Boolean);
  return parts.join("\n") || "Data pendukung";
}

function headerDifferences(conflict: ImportConflict): ConflictField[] {
  return CONFLICT_FIELDS.filter(({ key }) =>
    hasHeaderField(conflict.incoming.entri.header, key) &&
    !sameValue(conflict.incoming.entri.header[key], conflict.current.header[key])
  );
}

function monthDifferences(conflict: ImportConflict) {
  const currentByMonth = new Map(conflict.current.bulanan.map((month) => [month.bulan, month]));
  return conflict.incoming.entri.bulanan.flatMap((incoming) => {
    if (!bulanAdaIsi(incoming)) return [];
    const current = currentByMonth.get(incoming.bulan);
    if (current && monthSignature(incoming) === monthSignature(current)) return [];
    return [{ bulan: incoming.bulan, incoming, current }];
  });
}

async function cariKonflikImport(entries: HasilEntri[]): Promise<ImportConflict[]> {
  const researchers = await fetchAllResearchers();
  const profileCache = new Map<string, Promise<{ activities: ActivityEntry[] }>>();
  const conflicts: ImportConflict[] = [];

  for (const [index, incoming] of entries.entries()) {
    const header = incoming.entri.header;
    const normalize = (value: string) => value.trim().toLocaleLowerCase().replace(/\s+/g, " ");
    const profileMatches = researchers.filter((profile) =>
      normalize(profile.nama) === normalize(header.namaKetua) &&
      (!header.unitKerja || normalize(profile.unitKerja) === normalize(header.unitKerja))
    );
    if (profileMatches.length !== 1) continue;

    const profile = profileMatches[0];
    if (!profile.aktivitas.some((activity) => activity.judul === header.judulAktivitas)) continue;

    let profileData = profileCache.get(profile.id);
    if (!profileData) {
      profileData = fetchProfileWithActivities(profile.id);
      profileCache.set(profile.id, profileData);
    }

    const { activities } = await profileData;
    const matches = activities.filter((activity) =>
      activity.header.judulAktivitas === header.judulAktivitas &&
      activity.header.tahunPelaksanaan === header.tahunPelaksanaan
    );

    if (matches.length > 1) {
      throw new Error(
        `Aktivitas "${header.judulAktivitas}" tahun ${header.tahunPelaksanaan} ditemukan lebih dari satu di database.`,
      );
    }
    if (matches.length === 1) {
      const current = matches[0];
      conflicts.push({
        id: `${index}:${current.id}`,
        index,
        incoming,
        current,
      });
    }
  }

  return conflicts;
}

function unduhTemplateJson() {
  const template = {
    versi: 1,
    tahun: new Date().getFullYear(),
    logbook: [
      {
        header: {
          namaKetua: "",
          unitKerja: "",
          satuanKerja: "",
          judulAktivitas: "",
          targetOutputs: [{ jenis: "", jumlah: 1 }],
          progresTotal: 0,
          progresKeterangan: "",
          statusPelaksanaan: "",
        },
        bulanan: BULAN.map((bulan) => ({
          bulan,
          aktivitas: { uraian: "", kendala: "", mitigasi: "", dataDukung: [] },
          output: { jenis: "", judul: "", status: "", capaian: 0, dataDukung: [] },
        })),
        catatanImport: [],
      },
    ],
  };

  const url = URL.createObjectURL(
    new Blob([JSON.stringify(template, null, 2)], { type: "application/json" })
  );
  const a = document.createElement("a");
  a.href = url;
  a.download = "template-logbook.json";
  a.click();
  URL.revokeObjectURL(url);
}

/** true kalau lebar layar >= minPx. Dipakai supaya hanya satu tampilan (kartu / tabel) yang dirender. */
function useLayarLebar(minPx = 768) {
  const [lebar, setLebar] = useState(
    () => typeof window !== "undefined" && window.matchMedia(`(min-width:${minPx}px)`).matches
  );

  useEffect(() => {
    const mq = window.matchMedia(`(min-width:${minPx}px)`);
    const ubah = () => setLebar(mq.matches);
    ubah();
    mq.addEventListener("change", ubah);
    return () => mq.removeEventListener("change", ubah);
  }, [minPx]);

  return lebar;
}

/* ───────── Detail aktivitas ───────── */

function siapkanHeaderEdit(header: HeaderData): HeaderData {
  return {
    ...emptyHeaderData(),
    ...header,
    kategoriPendanaan: header.kategoriPendanaan || "Rupiah Murni",
    targetPenerimaan: header.targetPenerimaan ?? 0,
    targetPenggunaan: header.targetPenggunaan ?? 0,
    banyakTermin: header.banyakTermin ?? 0,
  };
}

function DetailAktivitasImport({
  entri,
  onSave,
}: {
  entri: EntriLogbook;
  onSave: (header: HeaderData) => void;
}) {
  const [isEditing, setIsEditing] = useState(false);
  const [draft, setDraft] = useState(() => siapkanHeaderEdit(entri.header));
  const { header } = entri;

  const informasi = [
    ["Kategori Pendanaan", KATEGORI_PENDANAAN.find((item) => item.value === header.kategoriPendanaan)?.label || header.kategoriPendanaan || "Rupiah Murni"],
    ["Unit Pengampu DIPA", UNIT_PENGAMPU_DIFA.find((item) => item.value === header.unitPengampuDifa)?.label || header.unitPengampuDifa || "-"],
    ["Program / Skema Pendanaan", PROGRAM_SKEMA_PENDANAAN.find((item) => item.value === header.programSkemaPendanaan)?.label || header.programSkemaPendanaan || "-"],
    ["Judul", header.judulAktivitas || "-"],
    ["Tahun Pelaksanaan", String(header.tahunPelaksanaan || "-")],
    ["Target Output Utama", teksTarget(entri) || "-"],
    ["Progres Total Aktivitas", `${header.progresTotal ?? 0}%`],
    ["Status", header.statusPelaksanaan || "-"],
    ...(header.kategoriPendanaan === "PNBP"
      ? [
          ["Judul Kontrak", header.judulKontrak || "-"],
          ["Target Penerimaan", `Rp ${Number(header.targetPenerimaan || 0).toLocaleString("id-ID")}`],
          ["Target Penggunaan", `Rp ${Number(header.targetPenggunaan || 0).toLocaleString("id-ID")}`],
          ["Banyak Termin", `${header.banyakTermin || 0} termin`],
          ["Status Kontrak", header.statusKontrak || "-"],
        ]
      : []),
  ];

  const setField = <K extends keyof HeaderData>(field: K, value: HeaderData[K]) =>
    setDraft((current) => ({ ...current, [field]: value }));

  const setOutput = (index: number, patch: Partial<TargetOutput>) =>
    setDraft((current) => ({
      ...current,
      targetOutputs: current.targetOutputs.map((output, i) =>
        i === index ? { ...output, ...patch } : output
      ),
    }));

  const addOutput = () =>
    setDraft((current) => {
      const jenis = nextFreeJenis(JENIS_OUTPUT, current.targetOutputs);
      return jenis
        ? { ...current, targetOutputs: [...current.targetOutputs, { jenis, jumlah: 1 }] }
        : current;
    });

  const removeOutput = (index: number) =>
    setDraft((current) => ({
      ...current,
      targetOutputs: current.targetOutputs.filter((_, i) => i !== index),
    }));

  const startEdit = () => {
    setDraft(siapkanHeaderEdit(entri.header));
    setIsEditing(true);
  };

  const cancelEdit = () => {
    setDraft(siapkanHeaderEdit(entri.header));
    setIsEditing(false);
  };

  const save = () => {
    onSave(draft);
    setIsEditing(false);
  };

  return (
    <section className="mb-4 overflow-hidden rounded-xl border border-[#dbe6f7] bg-white shadow-sm">
      <div className="flex flex-col gap-3 bg-[#1f4e8c] px-4 py-3 text-white sm:flex-row sm:items-center sm:justify-between sm:px-6 sm:py-4">
        <div>
          <h2 className="text-base font-bold sm:text-lg">
            {isEditing ? "Edit Detail Aktivitas" : "Detail Aktivitas & Progres Kegiatan"}
          </h2>
          <p className="mt-1 text-xs text-blue-100">
            Informasi aktivitas dan capaian program mitra
          </p>
        </div>
        {!isEditing && (
          <button
            type="button"
            onClick={startEdit}
            className="inline-flex items-center justify-center gap-2 self-start rounded-lg border border-white/30 bg-white/10 px-3 py-2 text-xs font-semibold text-white transition hover:bg-white/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white sm:self-auto"
          >
            <i className="fa-solid fa-pen-to-square" aria-hidden="true" />
            Edit Detail
          </button>
        )}
      </div>

      {isEditing ? (
        <div className="space-y-4 p-3 sm:p-5">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[320px] table-fixed border-collapse text-xs sm:text-sm">
              <tbody>
                <InfoRows data={draft} isEditing onChange={setField} isAdmin />
                <TargetProgressRows
                  data={draft}
                  isEditing
                  onChange={setField}
                  onOutputChange={setOutput}
                  onOutputAdd={addOutput}
                  onOutputRemove={removeOutput}
                />
              </tbody>
            </table>
          </div>
          <div className="flex flex-col-reverse justify-end gap-2 border-t border-[#dbe6f7] pt-4 sm:flex-row">
            <button
              type="button"
              onClick={cancelEdit}
              className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-600 transition hover:bg-slate-50"
            >
              Batal
            </button>
            <button
              type="button"
              onClick={save}
              className="rounded-lg bg-[#1f4e8c] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#183d70]"
            >
              Simpan Detail
            </button>
          </div>
        </div>
      ) : (
        <>
          <div className="border-b border-[#dbe6f7] bg-[#f5f8fd] px-4 py-3 sm:px-6">
            <h3 className="text-sm font-bold text-[#1b3560]">Informasi</h3>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2">
            {informasi.map(([label, nilai]) => (
              <div
                key={label}
                className="grid grid-cols-1 gap-0.5 border-b border-[#e5edf8] px-4 py-3 sm:grid-cols-[minmax(130px,0.8fr)_minmax(0,1.5fr)] sm:gap-3 sm:px-6 sm:py-4 md:border-r"
              >
                <span className="text-xs font-medium text-slate-500 sm:text-sm">{label}</span>
                <span className="whitespace-pre-wrap break-words text-sm font-semibold text-[#1b3560]">
                  {nilai}
                </span>
              </div>
            ))}
          </div>
        </>
      )}
    </section>
  );
}

/** Isi detail satu ketua: detail aktivitas, daftar masalah, tabel bulanan */
function PanelDetail({
  h,
  kunci,
  selesai,
  onToggle,
  onUbahHeader,
  onUbahBulanan,
}: {
  h: HasilEntri;
  kunci: string;
  selesai: Set<string>;
  onToggle: ComponentProps<typeof DaftarMasalah>["onToggle"];
  onUbahHeader: (header: HeaderData) => void;
  onUbahBulanan: (bulanan: EntriLogbook["bulanan"]) => void;
}) {
  return (
    <>
      <DetailAktivitasImport entri={h.entri} onSave={onUbahHeader} />

      <div className="mb-3">
        <DaftarMasalah nama={h.nama} masalah={h.masalah} selesai={selesai} onToggle={onToggle} />
      </div>

      {/* MonthlyLogTable sudah punya area geser + petunjuk sendiri */}
      <div className="min-w-0">
        <MonthlyLogTable key={kunci} initialData={h.entri.bulanan} onSave={onUbahBulanan} isAdmin />
      </div>
    </>
  );
}

function BadgeValidasi({ g, p }: { g: number; p: number }) {
  if (g > 0) return <Badge warna={WARNA_GALAT}>{g} galat</Badge>;
  if (p > 0) return <Badge warna={WARNA_BADGE.Cek}>{p} catatan</Badge>;
  return <Badge warna={WARNA_BADGE.Siap}>Bersih</Badge>;
}

/* ───────── Halaman ───────── */

export default function ImportJson() {
  const inputRef = useRef<HTMLInputElement>(null);
  const { selesai, toggle } = useSelesai();
  const layarLebar = useLayarLebar(768);

  const [files, setFiles] = useState<{ nama: string; ukuran: number }[]>([]);
  const [hasil, setHasil] = useState<HasilEntri[] | null>(null);
  const [buka, setBuka] = useState<number | null>(null);
  const [memuat, setMemuat] = useState(false);
  const [seret, setSeret] = useState(false);
  const [error, setError] = useState("");
  const [info, setInfo] = useState("");
  const [tersimpan, setTersimpan] = useState<number | null>(null);
  const [menyimpanDb, setMenyimpanDb] = useState(false);
  const [gabung, setGabung] = useState(true);
  const [konflik, setKonflik] = useState<ImportConflict[] | null>(null);
  const [pilihanKonflik, setPilihanKonflik] = useState<Record<string, ConflictChoice>>({});
  const [bulanPilih, setBulanPilih] = useState<string>(BULAN[new Date().getMonth()]);
  const [tahunImport, setTahunImport] = useState(String(new Date().getFullYear()));

  const kosongkanInput = () => {
    if (inputRef.current) inputRef.current.value = "";
  };

  const reset = () => {
    setFiles([]);
    setHasil(null);
    setBuka(null);
    setError("");
    setInfo("");
    setTersimpan(null);
    setKonflik(null);
    setPilihanKonflik({});
    kosongkanInput();
  };

  /* ----- baca file JSON ----- */

  const proses = async (fs: File[]) => {
    if (!fs.length) return;

    setError("");
    setInfo("");
    setTersimpan(null);
    setBuka(null);

    const tahunFallback = Number(tahunImport);
    if (!Number.isInteger(tahunFallback) || tahunFallback < 2000 || tahunFallback > 2100) {
      setError("Tahun pelaksanaan harus berupa tahun antara 2000 dan 2100.");
      return;
    }

    const salah = fs.filter((f) => !/\.json$/i.test(f.name));
    if (salah.length) {
      setError(`Format file harus .json: ${salah.map((f) => f.name).join(", ")}`);
      return;
    }

    setMemuat(true);
    try {
      let semua = hasil ?? [];
      let diperbarui = 0;
      const baru: { nama: string; ukuran: number }[] = [];
      const gagal: string[] = [];

      for (const f of fs) {
        const r = parseBerkas(await f.text(), tahunFallback);
        if ("galat" in r) {
          gagal.push(`${f.name}: ${r.galat}`);
          continue;
        }
        const g = gabungHasil(semua, r.hasil);
        semua = g.daftar;
        diperbarui += g.diperbarui;
        baru.push({ nama: f.name, ukuran: f.size });
      }

      if (baru.length) {
        setHasil(semua);
        setFiles((p) => [...p, ...baru]);
      }
      if (gagal.length) setError(gagal.join(" | "));
      if (diperbarui) {
        setInfo(
          `${diperbarui} ketua pada Unit Kerja yang sama sudah ada: bulan yang terisi di file terbaru menggantikan bulan yang sama, bulan lainnya dipertahankan.`
        );
      }
    } catch {
      setError("File tidak bisa dibaca.");
    } finally {
      setMemuat(false);
      kosongkanInput();
    }
  };

  const onDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setSeret(false);
    void proses(Array.from(e.dataTransfer.files));
  };

  /* ----- turunan data ----- */

  const daftar = useMemo(() => hasil ?? [], [hasil]);

  /** layak = tanpa galat; bersih/cek menghitung peringatan yang belum ditandai selesai */
  const { layak, bersih, cek, galat } = useMemo(() => {
    const layak: HasilEntri[] = [];
    let bersih = 0;
    let cek = 0;
    let galat = 0;
    for (const h of daftar) {
      if (jmlGalat(h) > 0) {
        galat++;
        continue;
      }
      layak.push(h);
      if (peringatanBelum(h, selesai) > 0) cek++;
      else bersih++;
    }
    return { layak, bersih, cek, galat };
  }, [daftar, selesai]);

  const ukuran = files.reduce((n, f) => n + f.ukuran, 0);

  const grup = useMemo(() => {
    const peta = new Map<string, { h: HasilEntri; idx: number }[]>();
    daftar.forEach((h, idx) => {
      const unit = h.entri.header.unitKerja || "Tanpa unit kerja";
      peta.set(unit, [...(peta.get(unit) ?? []), { h, idx }]);
    });
    return [...peta.entries()];
  }, [daftar]);

  /* ----- aksi ----- */

  const ubahBulanan = (idx: number, bulanan: EntriLogbook["bulanan"]) =>
    setHasil((p) =>
      p ? p.map((x, i) => (i === idx ? { ...x, entri: { ...x.entri, bulanan } } : x)) : p
    );

  const ubahHeader = (idx: number, header: HeaderData) =>
    setHasil((p) =>
      p
        ? p.map((x, i) => {
            if (i !== idx) return x;
            const masalah = x.masalah.filter((item) => {
              if (item.pesan === "Judul aktivitas kosong") {
                return !header.judulAktivitas.trim();
              }
              if (item.pesan.startsWith("Status pelaksanaan")) {
                return (
                  Boolean(header.statusPelaksanaan) &&
                  !STATUS_PELAKSANAAN.some((status) => status === header.statusPelaksanaan)
                );
              }
              return true;
            });
            return { ...x, entri: { ...x.entri, header }, masalah };
          })
        : p
    );

  const unduhHasilEditan = () => {
    if (!hasil?.length) return;

    const tahun = new Set(hasil.map((item) => item.entri.header.tahunPelaksanaan));
    const data = {
      versi: 1,
      ...(tahun.size === 1 ? { tahun: hasil[0].entri.header.tahunPelaksanaan } : {}),
      logbook: hasil.map(({ entri }) => ({
        header: entri.header,
        bulanan: entri.bulanan,
        catatanImport: entri.catatanImport ?? [],
      })),
    };
    const blob = new Blob([JSON.stringify(data, null, 2)], {
      type: "application/json;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const tautan = document.createElement("a");
    const sekarang = new Date();
    const tanggal = [
      sekarang.getFullYear(),
      String(sekarang.getMonth() + 1).padStart(2, "0"),
      String(sekarang.getDate()).padStart(2, "0"),
    ].join("-");

    tautan.href = url;
    tautan.download = `hasil-editan-logbook-${tanggal}.json`;
    tautan.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const simpanKeServer = async (entries: HasilEntri[]) => {
    if (!entries.length) return { berhasil: [] as HasilEntri[], gagal: [] as string[] };
    const hasilSimpan = await simpanImportLogbookDiDb(
      entries.map((item) => item.entri),
      gabung,
    );
    if (hasilSimpan.hasil.length !== entries.length) {
      throw new Error("Jumlah hasil dari server tidak sesuai dengan jumlah data yang dikirim.");
    }

    return {
      berhasil: entries.filter((_, index) => hasilSimpan.hasil[index].success),
      gagal: hasilSimpan.hasil.flatMap((item) =>
        item.success ? [] : [
          `${item.nama} (${item.unitKerja || "tanpa unit"}): ${item.message}`,
        ],
      ),
    };
  };

  const simpanEntri = async (entries: HasilEntri[]) => {
    setMenyimpanDb(true);
    setError("");
    setInfo("");
    try {
      const hasilSimpan = await simpanKeServer(entries);
      setHasil((current) =>
        current?.filter((item) => !hasilSimpan.berhasil.includes(item)) ?? null,
      );
      if (hasilSimpan.berhasil.length > 0) {
        setInfo(`${hasilSimpan.berhasil.length} logbook berhasil disimpan ke Supabase.`);
      }
      if (hasilSimpan.gagal.length > 0) {
        setError(`${hasilSimpan.gagal.length} logbook gagal disimpan: ${hasilSimpan.gagal.join(" | ")}`);
        setTersimpan(null);
      } else {
        setTersimpan(hasilSimpan.berhasil.length);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal menyimpan logbook ke Supabase.");
      setTersimpan(null);
    } finally {
      setMenyimpanDb(false);
    }
  };

  const simpan = async () => {
    if (!layak.length) {
      setError("Tidak ada logbook yang layak disimpan.");
      return;
    }

    setMenyimpanDb(true);
    setError("");
    setInfo("");
    try {
      if (gabung) {
        const ditemukan = await cariKonflikImport(layak);
        if (ditemukan.length) {
          setKonflik(ditemukan);
          setPilihanKonflik({});
          setInfo(
            `${ditemukan.length} aktivitas sudah ada. Tinjau perubahan per field dan bulan sebelum menyimpan.`,
          );
          return;
        }
      }
      setMenyimpanDb(false);
      await simpanEntri(layak);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal memeriksa aktivitas yang sudah ada.");
      setTersimpan(null);
    } finally {
      setMenyimpanDb(false);
    }
  };

  const simpanResolusiKonflik = async () => {
    if (!konflik) return;
    setMenyimpanDb(true);
    setError("");
    setInfo("");

    const berhasil = new Set<HasilEntri>();
    const gagal: string[] = [];
    const konflikPerIndex = new Map(konflik.map((item) => [item.index, item]));

    try {
      for (const conflict of konflik) {
        try {
          const differences = headerDifferences(conflict);
          const resolvedHeader: HeaderData = { ...conflict.current.header };
          for (const { key } of differences) {
            const choiceKey = `${conflict.id}:header:${key}`;
            if ((pilihanKonflik[choiceKey] ?? "current") === "incoming") {
              Object.assign(resolvedHeader, { [key]: conflict.incoming.entri.header[key] });
            }
          }

          if (differences.some(({ key }) =>
            !sameValue(resolvedHeader[key], conflict.current.header[key])
          )) {
            await updateActivityHeaderInDb(conflict.current.id, resolvedHeader);
          }

          for (const month of monthDifferences(conflict)) {
            const choiceKey = `${conflict.id}:month:${month.bulan}`;
            const choice = pilihanKonflik[choiceKey] ?? (month.current ? "current" : "incoming");
            if (choice === "incoming") {
              await updateMonthlyReport(conflict.current.id, month.incoming);
            }
          }
          berhasil.add(conflict.incoming);
        } catch (err) {
          gagal.push(
            `${conflict.incoming.nama} (${conflict.incoming.entri.header.judulAktivitas}): ${
              err instanceof Error ? err.message : "Gagal menerapkan resolusi."
            }`,
          );
        }
      }

      const existingIndexes = new Set(konflikPerIndex.keys());
      const newEntries = layak.filter((_, index) => !existingIndexes.has(index));
      const hasilBaru = await simpanKeServer(newEntries);
      hasilBaru.berhasil.forEach((item) => berhasil.add(item));
      gagal.push(...hasilBaru.gagal);

      setHasil((current) =>
        current?.filter((item) => !berhasil.has(item)) ?? null,
      );
      setKonflik(null);
      setPilihanKonflik({});
      if (berhasil.size > 0) {
        setInfo(`${berhasil.size} logbook berhasil disimpan atau dipertahankan di Supabase.`);
      }
      if (gagal.length > 0) {
        setError(`${gagal.length} logbook gagal diselesaikan: ${gagal.join(" | ")}`);
        setTersimpan(null);
      } else {
        setTersimpan(berhasil.size);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal menyimpan resolusi konflik.");
      setTersimpan(null);
    } finally {
      setMenyimpanDb(false);
    }
  };

  const pilihKonflik = (key: string, choice: ConflictChoice) =>
    setPilihanKonflik((current) => ({ ...current, [key]: choice }));

  const pilihSemuaKonflik = (choice: ConflictChoice) => {
    if (!konflik) return;

    const semuaPilihan: Record<string, ConflictChoice> = {};
    for (const conflict of konflik) {
      for (const { key } of headerDifferences(conflict)) {
        semuaPilihan[`${conflict.id}:header:${key}`] = choice;
      }
      for (const month of monthDifferences(conflict)) {
        semuaPilihan[`${conflict.id}:month:${month.bulan}`] = choice;
      }
    }
    setPilihanKonflik(semuaPilihan);
  };

  const salinKeClipboardLokal = (text: string) => {
    const textarea = document.createElement("textarea");
    textarea.value = text;
    textarea.setAttribute("readonly", "");
    textarea.style.position = "fixed";
    textarea.style.opacity = "0";
    document.body.appendChild(textarea);
    textarea.focus();
    textarea.select();

    try {
      if (!document.execCommand("copy")) {
        throw new Error("Browser tidak mendukung penyalinan teks.");
      }
    } finally {
      textarea.remove();
    }
  };

  const salinPrompt = async () => {
    try {
      const prompt = buatPrompt(0, 0, bulanPilih);
      if (window.isSecureContext && navigator.clipboard?.writeText) {
        try {
          await navigator.clipboard.writeText(prompt);
        } catch {
          salinKeClipboardLokal(prompt);
        }
      } else {
        salinKeClipboardLokal(prompt);
      }
      setInfo(
        `Prompt untuk bulan ${bulanPilih}, semua ketua, sudah disalin. Tempel ke AI bersama file Excel, lalu unggah JSON hasilnya di sini.`
      );
    } catch {
      setError("Prompt tidak bisa disalin otomatis. Izinkan akses clipboard di browser.");
    }
  };

  /* ----- tampilan ----- */

  return (
    <div
      className="mt-20 min-h-screen w-full max-w-full overflow-x-hidden bg-[#f2f5fa] font-sans text-[#1b3560]"
      translate="no"
    >
      <main className="min-w-0">
        <InstansiBar />

        <div className="flex min-w-0 flex-col gap-5 px-3 py-4 sm:px-6 sm:py-6 lg:px-9">
          <section className="min-w-0 overflow-hidden rounded-2xl bg-white shadow-[0_6px_18px_rgba(27,63,120,0.14)] sm:rounded-[18px]">
            {/* Judul kartu */}
            <div className="flex flex-col gap-3 border-b border-[#dbe6f7] px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
              <div className="min-w-0">
                <h2 className="text-lg font-extrabold sm:text-xl">Import logbook dari JSON</h2>
                <p className="text-xs text-slate-500 sm:text-[13px]">
                  Excel dikonversi AI menjadi JSON (semua ketua tim, satu bulan per prompt).
                  Unggah file JSON-nya (boleh banyak sekaligus), periksa laporan, lalu simpan.
                </p>
              </div>
              <div className="flex flex-col gap-2 sm:flex-row">
                <TombolGradasi onClick={unduhTemplateJson} className="w-full sm:w-auto">
                  <Ikon d={IKON.unduh} />
                  Unduh Template
                </TombolGradasi>
                <a
                  href={`${import.meta.env.BASE_URL}dummy-logbook-import.json`}
                  download="contoh-import-logbook.json"
                  className="flex w-full shrink-0 items-center justify-center gap-2 rounded-full border border-[#9db8e0] bg-white px-4 py-2 text-xs font-bold text-[#1b3560] transition hover:bg-[#f5f8fd] sm:w-auto"
                >
                  <Ikon d={IKON.unduh} />
                  Unduh Contoh Import
                </a>
              </div>
            </div>
            <p className="border-b border-[#dbe6f7] px-4 py-2 text-xs text-amber-800 sm:px-6">
              Sebelum menyimpan ke Supabase, ganti nama ketua dan Unit Kerja pada file contoh
              agar sesuai dengan profil periset yang sudah terdaftar.
            </p>

            {/* Prompt AI */}
            <div className="flex flex-col gap-2 border-b border-[#dbe6f7] bg-[#f5f8fd] px-4 py-3 text-[13px] sm:flex-row sm:flex-wrap sm:items-center sm:gap-x-3 sm:px-6">
              <span className="font-bold">Prompt AI untuk semua ketua, bulan</span>
              <div className="flex items-center gap-2">
                <select
                  value={bulanPilih}
                  aria-label="Bulan yang dikonversi"
                  onChange={(e) => setBulanPilih(e.target.value)}
                  className="min-w-0 flex-1 rounded-lg border border-[#9db8e0] bg-white px-2 py-2 text-sm font-bold text-[#1b3560] focus:outline-none focus:ring-2 focus:ring-[#2a5aa8] sm:flex-none sm:py-1"
                >
                  {BULAN.map((b) => (
                    <option key={b} value={b}>
                      {b}
                    </option>
                  ))}
                </select>
                <TombolGradasi onClick={() => void salinPrompt()} className="flex-1 sm:flex-none">
                  <Ikon d={IKON.salin} />
                  Salin Prompt AI
                </TombolGradasi>
              </div>
              <span className="text-xs text-slate-500">
                Satu sheet bulan penuh (semua ketua, semua pusat riset) sekitar 15 ribu token.
                Bila jawaban AI terpotong, minta AI melanjutkan lalu unggah semua file JSON-nya.
              </span>
            </div>

            {/* Langkah */}
            <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-2 border-b border-[#dbe6f7] px-4 py-2.5 text-xs font-bold sm:px-6 sm:text-[13px]">
              <Langkah n={1} label="Unggah file JSON" aktif={!hasil} selesai={!!hasil} />
              <span
                aria-hidden="true"
                className={`hidden h-0.5 w-8 sm:block lg:w-12 ${hasil ? "bg-[#1f4e8c]" : "bg-[#dbe6f7]"}`}
              />
              <Langkah
                n={2}
                label="Periksa laporan"
                aktif={!!hasil && tersimpan === null}
                selesai={tersimpan !== null}
              />
              <span
                aria-hidden="true"
                className={`hidden h-0.5 w-8 sm:block lg:w-12 ${tersimpan !== null ? "bg-[#1f4e8c]" : "bg-[#dbe6f7]"}`}
              />
              <Langkah
                n={3}
                label="Simpan ke logbook"
                aktif={tersimpan !== null}
                selesai={tersimpan !== null}
              />
            </div>

            <div className="mx-3 mt-4 flex flex-col gap-2 rounded-xl border border-[#dbe6f7] bg-[#f5f8fd] p-3 sm:mx-6 sm:flex-row sm:items-center sm:justify-between sm:gap-4 sm:px-4">
              <label htmlFor="tahun-import" className="min-w-0 text-sm font-bold text-[#1b3560]">
                Tahun pelaksanaan aktivitas
                <span className="mt-0.5 block text-xs font-normal text-slate-500">
                  Mengisi tahun yang belum dicantumkan; tahun yang sudah ada di JSON tetap dipakai.
                </span>
              </label>
              <input
                id="tahun-import"
                type="number"
                inputMode="numeric"
                min={2000}
                max={2100}
                step={1}
                required
                value={tahunImport}
                onChange={(e) => setTahunImport(e.target.value)}
                disabled={memuat || menyimpanDb}
                className="w-full rounded-lg border border-[#9db8e0] bg-white px-3 py-2 text-sm font-bold text-[#1b3560] focus:outline-none focus:ring-2 focus:ring-[#2a5aa8] disabled:bg-slate-100 sm:w-32"
              />
            </div>

            {/* Dropzone */}
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setSeret(true);
              }}
              onDragLeave={() => setSeret(false)}
              onDrop={onDrop}
              className={`mx-3 mt-4 flex flex-wrap items-center justify-center gap-x-5 gap-y-3 rounded-2xl border-2 border-dashed px-3 py-5 transition sm:mx-6 sm:mt-5 sm:px-4 sm:py-6 ${
                seret ? "border-[#2a5aa8] bg-[#eaf0fa]" : "border-[#9db8e0] bg-[#f5f8fd]"
              }`}
            >
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-white shadow-[0_2px_8px_rgba(27,63,120,0.18)] sm:h-14 sm:w-14">
                <svg
                  viewBox="0 0 24 24"
                  className="h-[26px] w-[26px]"
                  fill="none"
                  stroke="#1f4e8c"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M12 16V4M7 9l5-5 5 5M4 20h16" />
                </svg>
              </div>

              <div className="min-w-0 text-center sm:text-left">
                <p className="text-sm font-extrabold sm:text-base">
                  <span className="hidden sm:inline">Tarik dan lepas satu atau beberapa file JSON di sini</span>
                  <span className="sm:hidden">Pilih satu atau beberapa file JSON</span>
                </p>
                <p className="text-xs text-slate-500 sm:text-[13px]">
                  Hasil tiap file digabung otomatis. Ketua yang sama digabung per bulan, bulan
                  yang terisi di file terbaru menggantikan bulan yang sama.
                </p>
              </div>

              <TombolGradasi
                besar
                onClick={() => inputRef.current?.click()}
                disabled={memuat}
                className="w-full sm:w-auto"
              >
                {memuat ? "Membaca…" : "Pilih File"}
              </TombolGradasi>

              <input
                ref={inputRef}
                type="file"
                multiple
                accept=".json,application/json"
                className="sr-only"
                aria-label="Pilih file JSON"
                onChange={(e) => void proses(Array.from(e.target.files ?? []))}
              />
            </div>

            {error && (
              <p
                role="alert"
                className="mx-3 mt-3 break-words rounded-xl bg-[#fee2e2] px-4 py-2 text-sm font-semibold text-[#991b1b] sm:mx-6"
              >
                {error}
              </p>
            )}

            {info && (
              <p
                role="status"
                className="mx-3 mt-3 break-words rounded-xl bg-[#eaf0fa] px-4 py-2 text-sm font-semibold text-[#1b3560] sm:mx-6"
              >
                {info}
              </p>
            )}

            {konflik && (
              <ModalPortal>
                <div
                  className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/55 p-3 sm:p-6"
                  role="presentation"
                >
                <section
                  role="dialog"
                  aria-modal="true"
                  aria-labelledby="judul-resolusi-konflik"
                  className="flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl"
                >
                  <header className="shrink-0 border-b border-[#dbe6f7] bg-[#f5f8fd] px-4 py-4 sm:px-6">
                    <h2 id="judul-resolusi-konflik" className="text-lg font-extrabold text-[#1b3560]">
                      Tinjau perubahan aktivitas
                    </h2>
                    <p className="mt-1 text-sm text-slate-600">
                      Bandingkan data Incoming dengan Current. Pilihan Current mempertahankan data
                      yang sudah ada; hanya bulan incoming yang berisi data ditampilkan.
                    </p>
                    <div className="mt-3 flex flex-col gap-2 border-t border-[#dbe6f7] pt-3 sm:flex-row sm:items-center sm:justify-between">
                      <p className="text-xs text-slate-500">
                        Atur semua perbedaan sekaligus, lalu sesuaikan per field atau bulan bila perlu.
                      </p>
                      <div className="flex shrink-0 gap-2">
                        <button
                          type="button"
                          onClick={() => pilihSemuaKonflik("incoming")}
                          disabled={menyimpanDb}
                          className="rounded-full border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-[#1f4e8c] transition-colors hover:bg-slate-100 disabled:opacity-50"
                        >
                          Pilih semua Incoming
                        </button>
                        <button
                          type="button"
                          onClick={() => pilihSemuaKonflik("current")}
                          disabled={menyimpanDb}
                          className="rounded-full border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-[#1f4e8c] transition-colors hover:bg-slate-100 disabled:opacity-50"
                        >
                          Pilih semua Current
                        </button>
                      </div>
                    </div>
                  </header>

                  <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-3 sm:p-5">
                    {error && (
                      <p role="alert" className="rounded-lg bg-[#fee2e2] px-3 py-2 text-sm font-semibold text-[#991b1b]">
                        {error}
                      </p>
                    )}
                    {konflik.map((conflict) => {
                      const fields = headerDifferences(conflict);
                      const months = monthDifferences(conflict);
                      return (
                        <article key={conflict.id} className="overflow-hidden rounded-xl border border-[#dbe6f7]">
                          <div className="border-b border-[#dbe6f7] bg-[#f8fafc] px-4 py-3">
                            <h3 className="font-bold text-[#1b3560]">
                              {conflict.incoming.entri.header.judulAktivitas}
                            </h3>
                            <p className="mt-0.5 text-xs text-slate-500">
                              {conflict.incoming.nama} · {conflict.incoming.entri.header.unitKerja || "Tanpa unit"} ·{" "}
                              {conflict.incoming.entri.header.tahunPelaksanaan}
                            </p>
                          </div>

                          <div className="space-y-5 p-3 sm:p-4">
                            {fields.length > 0 && (
                              <section>
                                <h4 className="mb-2 text-sm font-bold text-[#1b3560]">Perubahan header</h4>
                                <div className="space-y-2">
                                  {fields.map(({ key, label }) => {
                                    const choiceKey = `${conflict.id}:header:${key}`;
                                    const selected = pilihanKonflik[choiceKey] ?? "current";
                                    return (
                                      <div key={key} className="rounded-lg border border-[#e2e8f0] p-3">
                                        <p className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-500">{label}</p>
                                        <div className="grid gap-2 md:grid-cols-2">
                                          {(["incoming", "current"] as const).map((choice) => {
                                            const value = choice === "incoming"
                                              ? conflict.incoming.entri.header[key]
                                              : conflict.current.header[key];
                                            return (
                                              <label
                                                key={choice}
                                                className={`flex min-w-0 cursor-pointer items-start gap-2 rounded-lg border p-2.5 text-sm ${
                                                  selected === choice
                                                    ? "border-[#2a5aa8] bg-[#eaf0fa] text-[#1b3560]"
                                                    : "border-slate-200 bg-white text-slate-700"
                                                }`}
                                              >
                                                <input
                                                  type="radio"
                                                  name={choiceKey}
                                                  checked={selected === choice}
                                                  onChange={() => pilihKonflik(choiceKey, choice)}
                                                  className="mt-1 accent-[#1f4e8c]"
                                                />
                                                <span className="min-w-0">
                                                  <span className="block text-[11px] font-bold uppercase tracking-wide">
                                                    {choice === "incoming" ? "Incoming change" : "Current change"}
                                                  </span>
                                                  <span className="mt-1 block whitespace-pre-wrap break-words">
                                                    {formatHeaderValue(key, value)}
                                                  </span>
                                                </span>
                                              </label>
                                            );
                                          })}
                                        </div>
                                      </div>
                                    );
                                  })}
                                </div>
                              </section>
                            )}

                            {months.length > 0 && (
                              <section>
                                <h4 className="mb-2 text-sm font-bold text-[#1b3560]">Perubahan per bulan</h4>
                                <div className="space-y-2">
                                  {months.map((month) => {
                                    const choiceKey = `${conflict.id}:month:${month.bulan}`;
                                    const selected = pilihanKonflik[choiceKey] ??
                                      (month.current ? "current" : "incoming");
                                    return (
                                      <div key={month.bulan} className="rounded-lg border border-[#e2e8f0] p-3">
                                        <p className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-500">
                                          {month.bulan}
                                        </p>
                                        <div className="grid gap-2 md:grid-cols-2">
                                          {(["incoming", "current"] as const).map((choice) => {
                                            const value = choice === "incoming"
                                              ? month.incoming
                                              : month.current;
                                            return (
                                              <label
                                                key={choice}
                                                className={`flex min-w-0 cursor-pointer items-start gap-2 rounded-lg border p-2.5 text-sm ${
                                                  selected === choice
                                                    ? "border-[#2a5aa8] bg-[#eaf0fa] text-[#1b3560]"
                                                    : "border-slate-200 bg-white text-slate-700"
                                                }`}
                                              >
                                                <input
                                                  type="radio"
                                                  name={choiceKey}
                                                  checked={selected === choice}
                                                  onChange={() => pilihKonflik(choiceKey, choice)}
                                                  className="mt-1 accent-[#1f4e8c]"
                                                />
                                                <span className="min-w-0">
                                                  <span className="block text-[11px] font-bold uppercase tracking-wide">
                                                    {choice === "incoming" ? "Incoming change" : "Current change"}
                                                  </span>
                                                  <span className="mt-1 block whitespace-pre-wrap break-words">
                                                    {monthSummary(value)}
                                                  </span>
                                                </span>
                                              </label>
                                            );
                                          })}
                                        </div>
                                      </div>
                                    );
                                  })}
                                </div>
                              </section>
                            )}

                            {fields.length === 0 && months.length === 0 && (
                              <p className="rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
                                Tidak ada perbedaan. Data yang ada akan dipertahankan.
                              </p>
                            )}
                          </div>
                        </article>
                      );
                    })}
                  </div>

                  <footer className="flex shrink-0 flex-col-reverse gap-2 border-t border-[#dbe6f7] bg-white p-3 sm:flex-row sm:justify-end sm:px-6">
                    <button
                      type="button"
                      onClick={() => {
                        setKonflik(null);
                        setPilihanKonflik({});
                        setInfo("");
                      }}
                      disabled={menyimpanDb}
                      className="rounded-full px-5 py-2.5 text-sm font-bold text-slate-600 transition hover:bg-slate-100 disabled:opacity-50"
                    >
                      Batal
                    </button>
                    <button
                      type="button"
                      onClick={() => void simpanResolusiKonflik()}
                      disabled={menyimpanDb}
                      className="rounded-full bg-[#1f4e8c] px-5 py-2.5 text-sm font-bold text-white transition hover:bg-[#173c70] disabled:cursor-wait disabled:opacity-60"
                    >
                      {menyimpanDb ? "Menyimpan…" : "Simpan pilihan"}
                    </button>
                  </footer>
                </section>
                </div>
              </ModalPortal>
            )}

            {/* File terpilih */}
            {hasil && (
              <div className="mx-3 mt-3.5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#dbe6f7] px-3 py-2.5 sm:mx-6 sm:px-4">
                <div className="flex min-w-0 items-center gap-3">
                  <svg viewBox="0 0 32 32" className="h-8 w-8 shrink-0" aria-hidden="true">
                    <rect width="32" height="32" rx="8" fill="#dcfce7" />
                    <path
                      d="M10 9h8l4 4v10H10z"
                      fill="none"
                      stroke="#166534"
                      strokeWidth="1.8"
                      strokeLinejoin="round"
                    />
                  </svg>
                  <div className="min-w-0">
                    <p className="truncate text-[13px] font-extrabold">
                      {files.length === 1 ? files[0].nama : `${files.length} file JSON`}
                    </p>
                    <p className="text-xs text-slate-500">
                      {Math.max(1, Math.round(ukuran / 1024))} KB, {daftar.length} ketua tim,{" "}
                      {grup.length} unit kerja
                    </p>
                  </div>
                </div>

                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => inputRef.current?.click()}
                    className="rounded-full px-3 py-1.5 text-xs font-bold text-[#1f4e8c] hover:bg-[#eaf0fa]"
                  >
                    Tambah file
                  </button>
                  <button
                    type="button"
                    onClick={reset}
                    className="rounded-full px-3 py-1.5 text-xs font-bold text-[#991b1b] hover:bg-[#fee2e2]"
                  >
                    Hapus semua
                  </button>
                </div>
              </div>
            )}

            {/* Laporan validasi */}
            {hasil && (
              <>
                <div className="flex flex-col gap-2 px-4 pb-2.5 pt-[18px] sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:gap-3 sm:px-6">
                  <div className="flex flex-wrap items-center gap-2 sm:gap-2.5">
                    <span className="mr-1 text-base font-extrabold">Laporan validasi</span>
                    <Badge warna="bg-[#eaf0fa] text-[#1b3560]">{daftar.length} logbook</Badge>
                    <Badge warna={WARNA_BADGE.Siap}>{bersih} bersih</Badge>
                    <Badge warna={WARNA_BADGE.Cek}>{cek} perlu dicek</Badge>
                    <Badge warna={WARNA_GALAT}>{galat} galat</Badge>
                  </div>
                  <span className="text-xs text-slate-500">
                    Yang galat dilewati, yang perlu dicek tetap disimpan.{" "}
                    <span className="md:hidden">Ketuk kartu</span>
                    <span className="hidden md:inline">Klik baris</span> untuk melihat detail
                    aktivitas, tabel per bulan, dan catatannya.
                  </span>
                </div>

                <div className="px-3 sm:px-6">
                  {layarLebar ? (
                    /* ───── Tablet / desktop: tabel ───── */
                    <>
                      <p className="mb-1.5 hidden items-center justify-center gap-2 rounded-md bg-[#eaf0fa] px-3 py-1.5 text-[11px] font-semibold text-[#2a5aa8] md:flex lg:hidden">
                        Geser tabel ke samping untuk melihat semua kolom
                        <span aria-hidden className="animate-pulse">→</span>
                      </p>

                      <div className="overflow-x-auto overscroll-x-contain rounded-2xl border border-[#dbe6f7]">
                        <table className="w-full min-w-[900px] border-separate border-spacing-0 bg-white">
                          <thead style={{ background: GRAD }}>
                            <tr>
                              {KOLOM.map(([label, cls]) => (
                                <th key={label} className={`${th} ${cls}`}>
                                  {label}
                                </th>
                              ))}
                            </tr>
                          </thead>

                          <tbody>
                            {grup.map(([unit, items]) => (
                              <Fragment key={unit}>
                                <tr>
                                  <td
                                    colSpan={KOLOM.length}
                                    className="border-b border-[#dbe6f7] bg-[#eaf0fa] px-3 py-1.5 text-[11px] font-bold uppercase tracking-wider text-[#1b3560]"
                                  >
                                    {unit}{" "}
                                    <span className="font-medium normal-case tracking-normal text-slate-500">
                                      ({items.length} ketua)
                                    </span>
                                  </td>
                                </tr>

                                {items.map(({ h, idx }, i) => {
                                  const g = jmlGalat(h);
                                  const p = peringatanBelum(h, selesai);
                                  const hd = h.entri.header;
                                  const terbuka = buka === idx;

                                  return (
                                    <Fragment key={idx}>
                                      <tr
                                        onClick={() => setBuka(terbuka ? null : idx)}
                                        className={`cursor-pointer transition-colors hover:bg-[#eaf0fa] ${
                                          i % 2 === 1 ? "bg-[#f5f8fd]" : "bg-white"
                                        }`}
                                      >
                                        <td className={`${td} text-center`}>{idx + 1}</td>
                                        <td className={`${td} font-medium ${teks}`}>{h.nama}</td>
                                        <td className={`${td} ${teks}`}>
                                          {hd.judulAktivitas || kosong}
                                        </td>
                                        <td className={`${td} ${teks}`}>
                                          {teksTarget(h.entri) || kosong}
                                        </td>
                                        <td className={`${td} ${teks}`}>
                                          {hd.statusPelaksanaan || kosong}
                                        </td>
                                        <td className={`${td} text-center`}>{hd.progresTotal}%</td>
                                        <td className={`${td} text-center`}>
                                          {h.entri.bulanan.filter(bulanAdaIsi).length} / 12
                                        </td>
                                        <td className={`${td} text-center`}>
                                          <BadgeValidasi g={g} p={p} />
                                        </td>
                                      </tr>

                                      {terbuka && (
                                        <tr>
                                          <td
                                            colSpan={KOLOM.length}
                                            className="max-w-0 border-b border-[#dbe6f7] bg-[#f5f8fd] px-4 py-3"
                                          >
                                            <PanelDetail
                                              h={h}
                                              kunci={`${idx}-${files.length}`}
                                              selesai={selesai}
                                              onToggle={toggle}
                                              onUbahHeader={(data) => ubahHeader(idx, data)}
                                              onUbahBulanan={(data) => ubahBulanan(idx, data)}
                                            />
                                          </td>
                                        </tr>
                                      )}
                                    </Fragment>
                                  );
                                })}
                              </Fragment>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </>
                  ) : (
                    /* ───── HP: daftar kartu ───── */
                    <div className="space-y-4">
                      {grup.map(([unit, items]) => (
                        <div key={unit} className="space-y-2">
                          <p className="rounded-lg bg-[#eaf0fa] px-3 py-1.5 text-[11px] font-bold uppercase tracking-wider text-[#1b3560]">
                            {unit}{" "}
                            <span className="font-medium normal-case tracking-normal text-slate-500">
                              ({items.length} ketua)
                            </span>
                          </p>

                          {items.map(({ h, idx }) => {
                            const g = jmlGalat(h);
                            const p = peringatanBelum(h, selesai);
                            const hd = h.entri.header;
                            const terbuka = buka === idx;

                            return (
                              <div
                                key={idx}
                                className={`overflow-hidden rounded-xl border bg-white ${
                                  terbuka ? "border-[#2a5aa8]" : "border-[#dbe6f7]"
                                }`}
                              >
                                <button
                                  type="button"
                                  aria-expanded={terbuka}
                                  onClick={() => setBuka(terbuka ? null : idx)}
                                  className="block w-full p-3 text-left transition-colors active:bg-[#eaf0fa]"
                                >
                                  <div className="flex items-start justify-between gap-2">
                                    <p className={`min-w-0 text-sm font-bold ${teks}`}>
                                      {idx + 1}. {h.nama}
                                    </p>
                                    <span className="shrink-0">
                                      <BadgeValidasi g={g} p={p} />
                                    </span>
                                  </div>

                                  <dl className="mt-2 space-y-1 text-xs">
                                    <div className="flex gap-2">
                                      <dt className="w-24 shrink-0 text-slate-400">Judul</dt>
                                      <dd className={`min-w-0 ${teks}`}>{hd.judulAktivitas || kosong}</dd>
                                    </div>
                                    <div className="flex gap-2">
                                      <dt className="w-24 shrink-0 text-slate-400">Target</dt>
                                      <dd className={`min-w-0 ${teks}`}>{teksTarget(h.entri) || kosong}</dd>
                                    </div>
                                    <div className="flex gap-2">
                                      <dt className="w-24 shrink-0 text-slate-400">Status</dt>
                                      <dd className={`min-w-0 ${teks}`}>{hd.statusPelaksanaan || kosong}</dd>
                                    </div>
                                    <div className="flex gap-2">
                                      <dt className="w-24 shrink-0 text-slate-400">Progres</dt>
                                      <dd className="min-w-0">{hd.progresTotal}%</dd>
                                    </div>
                                    <div className="flex gap-2">
                                      <dt className="w-24 shrink-0 text-slate-400">Bulan terisi</dt>
                                      <dd className="min-w-0">{h.entri.bulanan.filter(bulanAdaIsi).length} / 12</dd>
                                    </div>
                                  </dl>

                                  <p className="mt-2 text-center text-[11px] font-bold text-[#2a5aa8]">
                                    {terbuka ? "Tutup detail ▲" : "Lihat detail ▼"}
                                  </p>
                                </button>

                                {terbuka && (
                                  <div className="min-w-0 border-t border-[#dbe6f7] bg-[#f5f8fd] p-2">
                                    <PanelDetail
                                      h={h}
                                      kunci={`${idx}-${files.length}`}
                                      selesai={selesai}
                                      onToggle={toggle}
                                      onUbahHeader={(data) => ubahHeader(idx, data)}
                                      onUbahBulanan={(data) => ubahBulanan(idx, data)}
                                    />
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </>
            )}

            {tersimpan !== null && (
              <p
                role="status"
                className="mx-3 mt-4 break-words rounded-xl bg-[#dcfce7] px-4 py-2 text-sm font-semibold text-[#166534] sm:mx-6"
              >
                {tersimpan} logbook disimpan ke Supabase.{" "}
                <a href="/logbook" className="underline">
                  Buka halaman Logbook
                </a>
              </p>
            )}

            {/* Footer kartu */}
            <div className="flex flex-col gap-4 px-4 py-[18px] sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:gap-3 sm:px-6">
              <div className="flex min-w-0 flex-col gap-1 text-xs text-slate-500">
                <label className="flex cursor-pointer items-start gap-2">
                  <input
                    type="checkbox"
                    checked={gabung}
                    onChange={(e) => setGabung(e.target.checked)}
                    className="mt-0.5 h-4 w-4 shrink-0 accent-[#1f4e8c]"
                  />
                  <span>
                    Gabungkan ke aktivitas yang sudah ada (pemilik, judul, dan tahun sama;
                    bulan yang diisi diperbarui)
                  </span>
                </label>
                <span>
                  Profil periset harus sudah ada di Supabase. Data dicocokkan berdasarkan nama dan
                  Unit Kerja.
                </span>
              </div>

              <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:items-center sm:gap-3">
                <button
                  type="button"
                  onClick={unduhHasilEditan}
                  disabled={!hasil?.length || memuat}
                  className="flex w-full items-center justify-center gap-2 rounded-full border border-[#9db8e0] bg-white px-4 py-2.5 text-[13px] font-bold text-[#1b3560] transition hover:bg-[#f5f8fd] disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto"
                >
                  <Ikon d={IKON.unduh} />
                  Unduh JSON hasil editan
                </button>
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={reset}
                    disabled={menyimpanDb}
                    className="flex-1 rounded-full px-[18px] py-2.5 text-[13px] font-bold hover:bg-[#f5f8fd] sm:flex-none"
                  >
                    Batal
                  </button>
                  <TombolGradasi
                    besar
                    onClick={simpan}
                    disabled={!hasil || layak.length === 0 || tersimpan !== null || menyimpanDb}
                    className="flex-[2] sm:flex-none"
                  >
                    <Ikon d={IKON.centang} lebar={2.6} />
                    {menyimpanDb ? "Menyimpan…" : "Simpan ke Supabase"}
                  </TombolGradasi>
                </div>
              </div>
            </div>
          </section>
        </div>
      </main>
    </div>
  );
}