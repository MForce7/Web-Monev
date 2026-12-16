import { useEffect, useState } from "react";
import { Link, Navigate } from "react-router-dom";
import { supabase } from "@lib/supabase";

export default function AuthorityPage() {
  const [unlocked] = useState(() => sessionStorage.getItem("authority-easter-egg-unlocked") === "true");
  const [pageHtml, setPageHtml] = useState<string | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [frameHeight, setFrameHeight] = useState(100);

  useEffect(() => {
    if (!unlocked) return;
    sessionStorage.removeItem("authority-easter-egg-unlocked");
    let active = true;

    supabase.storage.from("easter-eggs").download("authority-page.txt").then(async ({ data, error }) => {
      if (error || !data) throw error ?? new Error("Berkas easter egg tidak ditemukan");
      const html = await data.text();
      if (!/^\s*<!doctype html/i.test(html)) throw new Error("Berkas halaman tidak valid");
      if (active) setPageHtml(html);
    }).catch(() => { if (active) setLoadError(true); });

    return () => { active = false; };
  }, [unlocked]);

  if (!unlocked) return <Navigate to="/dashboard" replace />;
  if (loadError) {
    return (
      <main className="flex min-h-[60vh] items-center justify-center px-6 pt-24 text-center">
        <div>
          <h1 className="text-2xl font-bold text-brand-navy">Easter egg belum tersedia</h1>
          <p className="mt-2 text-brand-muted">Berkas halaman belum ditemukan di Supabase Storage.</p>
          <Link to="/dashboard" className="mt-5 inline-block text-brand-red-dark underline">Kembali ke aplikasi</Link>
        </div>
      </main>
    );
  }
  if (!pageHtml) return <main role="status" className="flex min-h-[60vh] items-center justify-center px-6 pt-24 text-brand-muted">Membuka halaman rahasia…</main>;

  return (
    <main className="bg-brand-canvas">
      <iframe
        title="Para creator aplikasi"
        srcDoc={pageHtml}
        sandbox="allow-same-origin allow-top-navigation-by-user-activation"
        className="block w-full border-0 mt-23 mb-[-2000]"
        style={{ height: `${frameHeight}px` }}
        onLoad={(event) => {
          const contentHeight = event.currentTarget.contentDocument?.documentElement.scrollHeight;
          if (contentHeight) setFrameHeight(contentHeight);
        }}
      />
    </main>
  );
}
