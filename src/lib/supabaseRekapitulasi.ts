import { supabase } from "./supabase";

export type MenuLogbookRekap = "CFC" | "RIIM" | "PRIS";
export type JenisOutputRekap =
  | "Purwarupa"
  | "Model"
  | "Publikasi"
  | "KI"
  | "Paten"
  | "Hak Cipta";
export type LinkLogbookRekap = { label: string; url: string; storagePath?: string };

type BarisLaporanRekap = {
  id: string;
  tahun: number | null;
  pusatRiset: string;
  bulan: string;
  ketua: string;
  aktivitas: {
    uraian: string;
    kendala: string;
    mitigasi: string;
    dataDukung: LinkLogbookRekap[];
  };
  output: {
    jenis: string;
    judul: string;
    status: string;
    progres: number;
    dataDukung: LinkLogbookRekap[];
  };
};

export type BarisLogbookRekap = BarisLaporanRekap & {
  menu: MenuLogbookRekap;
};

export type BarisOutputRekap = BarisLaporanRekap;

export type DataRekapitulasi = {
  logbook: BarisLogbookRekap[];
  output: BarisOutputRekap[];
};

export type FilterRekapitulasi = {
  tampilan: "logbook" | "output";
  menu: string;
  tahun: number | null;
  bulan: number[] | null;
  pusatRiset: string | null;
};

export type HalamanRekapitulasi = {
  data: DataRekapitulasi;
  offsetLanjut: number | undefined;
};

export type OpsiRekapitulasi = {
  pusatRiset: string[];
  tahun: number[];
};

type SupportFileRow = {
  kategori: "aktivitas" | "output";
  label: string;
  url: string | null;
  storage_path: string | null;
  monthly_report_output_id: string | null;
};

type MonthlyReportOutputRow = {
  id: string;
  urutan: number;
  jenis: string | null;
  judul: string | null;
  status: string | null;
  capaian: number | null;
  keterangan: string | null;
};

type MonthlyReportRow = {
  id: string;
  activity_id: string;
  bulan: number;
  uraian: string | null;
  kendala: string | null;
  mitigasi: string | null;
  output_jenis: string | null;
  output_judul: string | null;
  output_status: string | null;
  output_capaian: number | null;
  support_files: SupportFileRow[] | null;
  monthly_report_outputs: MonthlyReportOutputRow[] | null;
};

type ActivityRow = {
  id: string;
  nama_ketua: string | null;
  unit_kerja: string | null;
  tahun_pelaksanaan: number | null;
  program_skema_pendanaan: string | null;
  monthly_reports: MonthlyReportRow[] | null;
};

const UKURAN_BATCH_OPSI = 500;
const UKURAN_HALAMAN_TABEL = 50;

const BULAN = [
  "Januari",
  "Februari",
  "Maret",
  "April",
  "Mei",
  "Juni",
  "Juli",
  "Agustus",
  "September",
  "Oktober",
  "November",
  "Desember",
];

function menuDariSkema(skema: string | null): MenuLogbookRekap | null {
  switch (skema?.trim().toUpperCase()) {
    case "SBKU":
      return "CFC";
    case "RIIM":
      return "RIIM";
    case "PRIS":
      return "PRIS";
    default:
      return null;
  }
}

function jenisOutputRekap(jenis: string | null): JenisOutputRekap | null {
  const jenisNormal = jenis?.trim().toLocaleLowerCase("id");
  switch (jenisNormal) {
    case "purwarupa":
    case "prototipe":
      return "Purwarupa";
    case "model":
      return "Model";
    case "publikasi":
      return "Publikasi";
    case "ki":
    case "hki":
    case "ki (kekayaan intelektual)":
    case "kekayaan intelektual":
      return "KI";
    case "paten":
      return "Paten";
    case "hak cipta":
      return "Hak Cipta";
    default:
      return null;
  }
}

function tautan(
  files: SupportFileRow[] | null,
  kategori: SupportFileRow["kategori"],
  outputId?: string,
): LinkLogbookRekap[] {
  return (files ?? [])
    .filter((file) => {
      if (file.kategori !== kategori) return false;
      return kategori === "aktivitas"
        ? true
        : outputId
          ? file.monthly_report_output_id === outputId
          : !file.monthly_report_output_id;
    })
    .map((file) => ({
      label: file.label,
      url: file.url ?? "",
      storagePath: file.storage_path ?? undefined,
    }))
    .filter((file) => file.url !== "" || Boolean(file.storagePath));
}

function laporanTerisi(row: MonthlyReportRow): boolean {
  const files = row.support_files ?? [];

  return Boolean(
    row.uraian?.trim() ||
      row.kendala?.trim() ||
      row.mitigasi?.trim() ||
      row.output_jenis?.trim() ||
      row.output_judul?.trim() ||
      (row.output_status && row.output_status !== "Belum Mulai") ||
      (row.output_capaian ?? 0) > 0 ||
      row.monthly_report_outputs?.length ||
      files.length,
  );
}

function ukuranBatchAktivitas(filters: FilterRekapitulasi): number {
  const jumlahBulan = filters.bulan?.length ?? BULAN.length;
  return Math.max(5, Math.floor(UKURAN_HALAMAN_TABEL / jumlahBulan));
}

function ubahAktivitasKeRekap(
  activities: ActivityRow[],
  filters: FilterRekapitulasi,
): DataRekapitulasi {
  const hasil: DataRekapitulasi = { logbook: [], output: [] };

  for (const activity of activities) {
    const menu = menuDariSkema(activity.program_skema_pendanaan);

    for (const report of (activity.monthly_reports ?? [])
      .filter((report) => report.bulan >= 1 && report.bulan <= BULAN.length)
      .sort((a, b) => a.bulan - b.bulan)) {
      const outputs = report.monthly_report_outputs?.length
        ? report.monthly_report_outputs
            .slice()
            .sort((a, b) => a.urutan - b.urutan)
            .map((output) => ({
              id: output.id,
              jenis: output.jenis,
              judul: output.judul,
              status: output.status,
              progres: output.capaian,
            }))
        : [
            {
              id: undefined,
              jenis: report.output_jenis,
              judul: report.output_judul,
              status: report.output_status,
              progres: report.output_capaian,
            },
          ];
      const outputUtama = outputs[0];
      const baris: BarisLaporanRekap = {
        id: `${activity.id}-${report.bulan}`,
        tahun: activity.tahun_pelaksanaan,
        pusatRiset: activity.unit_kerja?.trim() ?? "",
        bulan: BULAN[report.bulan - 1],
        ketua: activity.nama_ketua?.trim() ?? "",
        aktivitas: {
          uraian: report.uraian ?? "",
          kendala: report.kendala ?? "",
          mitigasi: report.mitigasi ?? "",
          dataDukung: tautan(report.support_files, "aktivitas"),
        },
        output: {
          jenis: outputUtama?.jenis ?? "",
          judul: outputUtama?.judul ?? "",
          status: outputUtama?.status ?? "",
          progres: outputUtama?.progres ?? 0,
          dataDukung: tautan(report.support_files, "output", outputUtama?.id),
        },
      };

      if (filters.tampilan === "logbook" && menu && laporanTerisi(report)) {
        hasil.logbook.push({ ...baris, menu });
      }

      for (const output of outputs) {
        const jenis = jenisOutputRekap(output.jenis);
        if (filters.tampilan !== "output" || jenis !== filters.menu) continue;
        const dataDukung = tautan(report.support_files, "output", output.id);
        const outputTerisi = Boolean(
          output.judul?.trim() ||
            (output.status?.trim() && output.status !== "Belum Mulai") ||
            (output.progres ?? 0) > 0 ||
            dataDukung.length,
        );
        if (!jenis || !outputTerisi) continue;

        hasil.output.push({
          ...baris,
          output: {
            jenis,
            judul: output.judul ?? "",
            status: output.status ?? "",
            progres: output.progres ?? 0,
            dataDukung,
          },
        });
      }
    }
  }

  return hasil;
}

export async function fetchRekapitulasiBatch(
  filters: FilterRekapitulasi,
  offset: number,
  signal: AbortSignal,
): Promise<HalamanRekapitulasi> {
  const skemaMenu: Partial<Record<MenuLogbookRekap, string>> = {
    CFC: "SBKU",
    RIIM: "RIIM",
    PRIS: "PRIS",
  };
  const laporanSelect = `
    id, nama_ketua, unit_kerja, tahun_pelaksanaan, program_skema_pendanaan,
    monthly_reports!inner (
      id, activity_id, bulan, uraian, kendala, mitigasi,
      output_jenis, output_judul, output_status, output_capaian,
      support_files ( kategori, label, url, storage_path, monthly_report_output_id ),
      monthly_report_outputs ( id, urutan, jenis, judul, status, capaian, keterangan )
    )
  `;
  const ukuranBatch = ukuranBatchAktivitas(filters);
  const query = supabase
    .from("activities")
    .select(laporanSelect)
    .order("nama_ketua", { ascending: true })
    .order("id", { ascending: true })
    .range(offset, offset + ukuranBatch - 1);

  if (filters.tahun !== null) query.eq("tahun_pelaksanaan", filters.tahun);
  if (filters.tampilan === "logbook") {
    const skema = skemaMenu[filters.menu as MenuLogbookRekap];
    if (skema) query.eq("program_skema_pendanaan", skema);
  }
  if (filters.pusatRiset) query.eq("unit_kerja", filters.pusatRiset);
  if (filters.bulan?.length) query.in("monthly_reports.bulan", filters.bulan);

  const { data, error } = await query.abortSignal(signal);
  if (error) throw new Error(`Gagal memuat rekapitulasi: ${error.message}`);

  const activities = (data ?? []) as unknown as ActivityRow[];
  return {
    data: ubahAktivitasKeRekap(activities, filters),
    offsetLanjut: activities.length === ukuranBatch
      ? offset + ukuranBatch
      : undefined,
  };
}

export async function fetchOpsiRekapitulasi(signal: AbortSignal): Promise<OpsiRekapitulasi> {
  const pusatRiset = new Set<string>();
  const tahun = new Set<number>();

  for (let offset = 0; ; offset += UKURAN_BATCH_OPSI) {
    const { data, error } = await supabase
      .from("activities")
      .select("unit_kerja, tahun_pelaksanaan")
      .order("id", { ascending: true })
      .range(offset, offset + UKURAN_BATCH_OPSI - 1)
      .abortSignal(signal);

    if (error) throw new Error(`Gagal memuat opsi filter rekapitulasi: ${error.message}`);

    for (const row of data ?? []) {
      if (row.unit_kerja?.trim()) pusatRiset.add(row.unit_kerja.trim());
      if (row.tahun_pelaksanaan !== null) tahun.add(row.tahun_pelaksanaan);
    }

    if ((data ?? []).length < UKURAN_BATCH_OPSI) break;
  }

  return {
    pusatRiset: Array.from(pusatRiset).sort((a, b) => a.localeCompare(b, "id")),
    tahun: Array.from(tahun).sort((a, b) => b - a),
  };
}
