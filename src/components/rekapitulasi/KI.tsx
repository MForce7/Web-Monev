import Tabel2 from "./tabel2";
import type { BarisOutputRekap } from "@lib/supabaseRekapitulasi";

export default function KI({
  data,
  exportReady,
}: {
  data: BarisOutputRekap[];
  exportReady: boolean;
}) {
  return <Tabel2 jenis="KI" data={data} exportReady={exportReady} />;
}