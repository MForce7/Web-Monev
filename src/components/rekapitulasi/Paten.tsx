import Tabel2 from "./tabel2";
import type { BarisOutputRekap } from "@lib/supabaseRekapitulasi";

export default function Paten({
  data,
  exportReady,
}: {
  data: BarisOutputRekap[];
  exportReady: boolean;
}) {
  return <Tabel2 jenis="Paten" data={data} exportReady={exportReady} />;
}