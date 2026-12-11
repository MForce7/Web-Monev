import Tabel2 from "./tabel2";
import type { BarisOutputRekap } from "@lib/supabaseRekapitulasi";

export default function Publikasi({
  data,
  exportReady,
}: {
  data: BarisOutputRekap[];
  exportReady: boolean;
}) {
  return <Tabel2 jenis="Publikasi" data={data} exportReady={exportReady} />;
}