"use client";

import { useMemo, useState } from "react";
import MetricCard from "./monevChart/metricCardList";
import TriwulanNav from "./monevChart/triwulanNav";
import OrpaChartsSection from "./monevChart/orpachartssection";
import PrChart from "./monevChart/prChart";
import { buildDashboardView } from "@lib/dashboardView";
import type { DashboardData, Triwulan } from "@/types/dashboard";

export interface DashboardProps {
  statData: DashboardData;
}

const TRIWULAN_OPTIONS: Triwulan[] = ["I", "II", "III", "IV"];

export default function TriwulanStat({ statData }: DashboardProps) {
  const [triwulan, setTriwulan] = useState<Triwulan>("III");

  // data otomatis menyesuaikan triwulan yang aktif
  const view = useMemo(() => {
    const current = statData.triwulan[triwulan];
    if (!current) return null;

    const built = buildDashboardView(statData.kategori, current);

    // series bertipe readonly tuple (as const), sedangkan OrpaChartsData
    // meminta string[] yang mutable, jadi disalin ke array biasa
    return {
      ...built,
      orpaCharts: {
        ...built.orpaCharts,
        targetVsRealisasi: {
          ...built.orpaCharts.targetVsRealisasi,
          series: [...built.orpaCharts.targetVsRealisasi.series],
        },
      },
    };
  }, [statData, triwulan]);

  return (
    <section className="w-full bg-[#f7f8fa] px-3 py-6 sm:px-6 sm:py-8 lg:px-8 lg:py-10">
      <div className="mx-auto flex w-full max-w-[1440px] flex-col items-center gap-6">
        <TriwulanNav value={triwulan} onChange={setTriwulan} options={TRIWULAN_OPTIONS} />

        {!view ? (
          <p className="mt-10 text-center text-base font-semibold text-[#737373] sm:text-[20px]">
            Data Triwulan {triwulan} belum tersedia.
          </p>
        ) : (
          <div
            key={triwulan}
            className="flex w-full animate-triwulan-in flex-col items-center gap-6 sm:gap-8"
          >
            <MetricCard data={view.metrics} />
            <OrpaChartsSection data={view.orpaCharts} />

            <div className="mx-auto mt-4 max-w-3xl px-2 text-center sm:mt-8">
              <h2 className="m-0 text-balance text-xl font-bold leading-7 text-[#353535] sm:text-2xl sm:leading-8 lg:text-[30px] lg:leading-9">
                Komposisi Capaian Kinerja Pusat Riset
              </h2>
              <p className="mb-0 mt-2 text-pretty text-sm font-medium leading-6 text-[#737373] sm:mt-3 sm:text-base lg:text-lg">
                Diagram berikut menampilkan proporsi dan perbandingan realisasi capaian kinerja
                <br className="hidden md:block" />{" "}
                dari setiap Pusat Riset pada periode ini.
              </p>
            </div>

            <PrChart data={view.prChart} />

            <div className="mx-auto mt-4 max-w-3xl px-2 text-center sm:mt-8">
              <h2 className="m-0 text-balance text-xl font-bold leading-7 text-[#353535] sm:text-2xl sm:leading-8 lg:text-[30px] lg:leading-9">
                Kinerja Program RIIM dan PRIS
              </h2>
              <p className="mb-0 mt-2 text-pretty text-sm font-medium leading-6 text-[#737373] sm:mt-3 sm:text-base lg:text-lg">
                Jumlah output berstatus akhir, diakumulasikan dari seluruh pusat riset pada periode ini.
              </p>
            </div>

            <PrChart data={view.programChart} columns={2} />
          </div>
        )}
      </div>
    </section>
  );
}