import type { ReactNode } from "react";
import TargetChart from "./parts/targetchart";
import DonutChart from "./parts/donutchart";
import Legend from "./parts/legend";

export type Kategori = {
  key: string;
  label: string;
  from: string; // warna awal gradient
  to: string;   // warna akhir gradient
};

export type OrpaChartsData = {
  kategori: Kategori[];
  targetVsRealisasi: {
    max: number;
    series: string[]; // urutan key kategori untuk tiap batang dalam satu grup
    labels: string[]; // ⬅️ nama unit kerja per grup, sejajar urutan dengan groups
    groups: { target: number; realisasi: number }[][];
  };
  komposisi: {
    kategori: string; // cocok dengan Kategori.key
    value: number;
  }[];
};

function Card({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="h-full min-w-0 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm sm:p-5">
      <h3 className="mb-4 text-center text-sm font-bold leading-5 text-slate-800 sm:text-base">{title}</h3>
      {children}
    </div>
  );
}

export default function OrpaChartsSection({ data }: { data: OrpaChartsData }) {
  const { kategori, targetVsRealisasi, komposisi } = data;

  // Gradasi dibalik: warna gelap berada di sisi yang mendekati 0
  const kategoriBalik: Kategori[] = kategori.map((k) => ({
    ...k,
    from: k.to,
    to: k.from,
  }));

  // Legenda mengikuti urutan series di JSON
  const legendItems = targetVsRealisasi.series
    .map((key) => kategoriBalik.find((k) => k.key === key))
    .filter((k): k is Kategori => k !== undefined);

  return (
    <div className="grid w-full min-w-0 grid-cols-1 gap-4 lg:grid-cols-2 lg:gap-6">
      <Card title="Target Kepala ORPA vs Realisasi">
        <div className="w-full min-w-0">
          <TargetChart data={targetVsRealisasi} kategori={kategoriBalik} />
        </div>
        <Legend items={legendItems} />
      </Card>

      <Card title="Komposisi Realisasi Capaian ORPA">
        <div className="mx-auto w-full max-w-[520px]">
          <DonutChart data={komposisi} kategori={kategori} />
        </div>
      </Card>
    </div>
  );
}