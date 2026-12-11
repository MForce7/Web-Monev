import Card from "./parts/card";
import Legend from "./parts/legend";
import PusatRisetChart from "./parts/pusatRisetChart";

export type Kategori = {
  key: string;
  label: string;
  from: string; // warna awal gradient
  to: string;   // warna akhir gradient
};

export type PusatRisetItem = {
  nama: string;
  nilai: Record<string, number>; // key = Kategori.key
};

export type PusatRisetData = {
  kategori: Kategori[];
  items: PusatRisetItem[];
};

interface PrChartProps {
  data: PusatRisetData; // dikirim dari parent
  columns?: 2 | 4;
}

export default function PrChart({ data, columns = 4 }: PrChartProps) {
  const { kategori, items } = data;

  if (items.length === 0) {
    return <p className="text-center text-sm text-gray-500">Belum ada data.</p>;
  }

  // Gradasi dibalik: warna gelap berada di sisi yang mendekati 0
  const kategoriBalik: Kategori[] = kategori.map((k) => ({
    ...k,
    from: k.to,
    to: k.from,
  }));
  const wideGridColumns = columns === 2 ? "xl:grid-cols-2" : "xl:grid-cols-4";

  return (
    <div className={`mt-2 grid w-full grid-cols-1 gap-4 text-left sm:mt-4 md:grid-cols-2 ${wideGridColumns}`}>
      {items.map((p) => (
        <Card key={p.nama} className="h-full min-w-0 border border-slate-200/80 bg-white p-3 shadow-sm sm:p-4">
          <h4 className="mb-2 text-center text-sm font-bold text-slate-800">
            Realisasi Capaian {p.nama}
          </h4>
          <PusatRisetChart nilai={p.nilai} kategori={kategoriBalik} />
          <Legend items={kategoriBalik} size="sm" />
        </Card>
      ))}
    </div>
  );
}