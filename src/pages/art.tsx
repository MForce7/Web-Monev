import { Link } from "react-router-dom";
import logoBrin from "@assets/logo_brin.svg";

const creators = [
  { name: "Sayid Mahmud Ibadirahman Syah", role: "Lead Creator", featured: true, initials: "CU" },
  { name: "Nisrina Zalfa Qarirah", role: "Co-Creator", featured: false, initials: "C1" },
  { name: "Dini Dwirahayu", role: "Co-Creator", featured: false, initials: "C2" },
  // { name: "Nama Kontributor 03", role: "Co-Creator", featured: false, initials: "C3" },
];

export default function AuthorityPage2() {
  return (
    <main className="relative isolate overflow-hidden bg-linear-to-b from-brand-canvas via-white to-brand-border px-4 pb-20 pt-28 sm:px-6 sm:pb-24 sm:pt-32">
      <div aria-hidden="true" className="pointer-events-none absolute -left-28 top-16 -z-10 h-80 w-80 rounded-full bg-brand-red/15 blur-3xl" />
      <div aria-hidden="true" className="pointer-events-none absolute -right-24 top-72 -z-10 h-96 w-96 rounded-full bg-brand-gold/20 blur-3xl" />
      <div className="mx-auto max-w-6xl">
        <header className="relative overflow-hidden rounded-[2rem] bg-[#8b0000] px-6 py-10 text-white shadow-2xl sm:px-10 sm:py-14 lg:px-16 lg:py-16">
          <div aria-hidden="true" className="absolute inset-0 opacity-[0.08]" style={{ backgroundImage: "linear-gradient(135deg, transparent 45%, white 45%, white 46%, transparent 46%), linear-gradient(45deg, transparent 45%, white 45%, white 46%, transparent 46%)", backgroundSize: "72px 72px" }} />
          <div className="relative z-10 max-w-3xl">
            <img src={logoBrin} alt="Logo BRIN" className="mb-8 h-12 w-auto rounded-lg bg-white/95 p-2 sm:h-14" />
            <p className="mb-3 text-xs font-bold uppercase tracking-[0.28em] text-red-100 sm:text-sm">Tentang aplikasi</p>
            <h1 className="text-4xl font-extrabold tracking-tight sm:text-5xl lg:text-6xl">Para Creator</h1>
            <p className="mt-5 max-w-2xl text-base leading-7 text-red-50 sm:text-lg sm:leading-8">Aplikasi Monitoring &amp; Evaluasi ini hadir berkat ide, keahlian, dan kolaborasi orang-orang di baliknya.</p>
          </div>
          <div aria-hidden="true" className="absolute -bottom-24 -right-10 h-72 w-72 rounded-full border border-white/15 sm:-right-2 sm:h-96 sm:w-96" />
          <div aria-hidden="true" className="absolute -bottom-16 -right-1 h-56 w-56 rounded-full border border-white/15 sm:right-12 sm:h-72 sm:w-72" />
        </header>
        <section aria-labelledby="creator-list-title" className="mx-auto -mt-7 px-2 sm:px-8">
          <h2 id="creator-list-title" className="sr-only">Daftar creator aplikasi</h2>
          <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
            {creators.map((creator, index) => (
              <article key={creator.role} className={`relative overflow-hidden rounded-3xl border bg-white/90 p-6 shadow-xl shadow-brand-navy/10 backdrop-blur sm:p-7 ${creator.featured ? "border-brand-gold/70 md:-translate-y-3 md:pb-9" : "border-white"}`}>
                {creator.featured ? <span className="mb-6 inline-flex items-center gap-2 rounded-full bg-brand-red-soft px-3 py-1.5 text-xs font-bold uppercase tracking-wider text-brand-red-dark"><span aria-hidden="true">★</span> Creator utama</span> : <div className="mb-6 h-7" />}
                <div className={`mb-6 flex h-20 w-20 items-center justify-center rounded-2xl text-2xl font-extrabold ${creator.featured ? "bg-[#8b0000] text-white shadow-lg shadow-brand-red/20" : "bg-brand-canvas text-brand-navy"}`}>{creator.initials}</div>
                <p className="text-xs font-bold uppercase tracking-[0.2em] text-brand-gold">{creator.role}</p>
                <h3 className="mt-2 break-words text-xl font-bold text-brand-navy sm:text-2xl">{creator.name}</h3>
                <div className="mt-6 h-px bg-linear-to-r from-brand-red/40 via-brand-gold/40 to-transparent" />
                <p className="mt-4 text-sm leading-6 text-brand-muted">{creator.featured ? "Penggagas dan creator utama aplikasi." : `Bagian dari tim creator aplikasi (${String(index).padStart(2, "0")}).`}</p>
              </article>
            ))}
          </div>
        </section>
        <section aria-labelledby="orpa-title" className="mt-16 overflow-hidden rounded-3xl border border-white bg-white/75 p-6 shadow-lg shadow-brand-navy/5 backdrop-blur sm:p-9">
          <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:gap-7">
            <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-brand-red-soft text-brand-red-dark" aria-hidden="true">
              <svg viewBox="0 0 24 24" className="h-8 w-8" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"><path d="M3 21h18M5 21V8l7-5 7 5v13M9 21v-6h6v6M8 10h.01M16 10h.01" /></svg>
            </div>
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.22em] text-brand-gold">Organisasi pendukung</p>
              <h2 id="orpa-title" className="mt-1 text-2xl font-bold text-brand-navy sm:text-3xl">Tim ORPA</h2>
              <p className="mt-2 max-w-3xl text-sm leading-6 text-brand-muted sm:text-base sm:leading-7">Apresiasi untuk Tim Organisasi Riset Penerbangan dan Antariksa (ORPA), BRIN, atas dukungan dan kolaborasi dalam pemanfaatan aplikasi Monitoring &amp; Evaluasi ini.</p>
            </div>
          </div>
        </section>
        <div className="mt-10 text-center">
          <p className="text-sm text-brand-muted">Dikembangkan untuk mendukung pemantauan capaian output ORPA – BRIN.</p>
          <Link to="/dashboard" className="mt-5 inline-flex items-center gap-2 rounded-full bg-brand-navy px-5 py-3 text-sm font-semibold text-white shadow-lg transition hover:bg-brand-navy-deep focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-red focus-visible:ring-offset-2">Kembali ke aplikasi <span aria-hidden="true">→</span></Link>
        </div>
      </div>
    </main>
  );
}
