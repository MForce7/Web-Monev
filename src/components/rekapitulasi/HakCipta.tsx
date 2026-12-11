import Tabel2 from "./tabel2";
import type { BarisOutputRekap } from "@lib/supabaseRekapitulasi";

export default function HakCipta({
  data,
  exportReady,
}: {
  data: BarisOutputRekap[];
  exportReady: boolean;
}) {
  return <Tabel2 jenis="Hak Cipta" data={data} exportReady={exportReady} />;
}