import Tabel2 from "./tabel2";
import type { BarisOutputRekap } from "@lib/supabaseRekapitulasi";

export default function Model({
  data,
  exportReady,
}: {
  data: BarisOutputRekap[];
  exportReady: boolean;
}) {
  return <Tabel2 jenis="Model" data={data} exportReady={exportReady} />;
}