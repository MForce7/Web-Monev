import type { Sel } from "./types";

/* ---------- Pemeriksa isi logbook ----------
   Hubungkan ke data logbook: kirim isian satu ketua tim di satu bulan, hasilnya langsung
   berupa status + daftar kolom yang belum diisi. Sesuaikan nama kunci dengan data logbook. */
const KOLOM_WAJIB = [
  "Uraian Kemajuan Aktivitas",
  "Data Dukung Progres",
  "Jenis Output",
  "Judul Output",
  "Status",
  "Presentase Progress (%)",
  "Output Data Dukung",
];

const KOLOM_PENANDA_ISI = [
  "Uraian Kemajuan Aktivitas",
  "Data Dukung Progres",
  "Jenis Output",
  "Judul Output",
  "Output Data Dukung",
];

export function periksaIsi(isi?: Partial<Record<string, string | number | null>>): Sel {
  if (!isi) return { status: "Kosong", belumSesuai: ["Belum ada isian utama"] };

  const terisi = (key: string) => {
    const v = isi[key];
    return v !== undefined && v !== null && String(v).trim() !== "";
  };
  if (!KOLOM_PENANDA_ISI.some(terisi)) {
    return { status: "Kosong", belumSesuai: ["Belum ada isian utama"] };
  }

  const kosong = KOLOM_WAJIB.filter((key) => !terisi(key));
  if (kosong.length) return { status: "Belum Lengkap", belumSesuai: kosong };
  return { status: "Lengkap", belumSesuai: [] };
}