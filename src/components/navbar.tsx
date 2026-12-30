import { useEffect, useRef, useState } from "react";
import { Link, NavLink, useLocation, useNavigate } from "react-router-dom";
import logoBrin from "@assets/logo_brin.svg";
import userPhoto from "@assets/hero.png";
import { supabase } from "@lib/supabase";
import { useAuth } from "@lib/AuthContext";
import { clearAvatarCache, useAvatar } from "@lib/useAvatar";
import { useYear } from "@lib/YearContext";

const menus = [
  { label: "Dashboard", href: "/dashboard" },
  { label: "Logbook", href: "/logbook" },
];

const adminMenus = [
  { label: "Logbook User", href: "/admin/logbook" },
  { label: "Rekapitulasi", href: "/rekapitulasi" },
  { label: "Import Excel", href: "/importjson" },
  { label: "Rekap Pendanaan", href: "/rekappendanaan" },
  { label: "Kelompok Riset", href: "/kelompokriset" },
  { label: "Kelola Akun", href: "/formbaru" },
  { label: "Editor Aktivitas Massal", href: "/admin/bulk-activity-editor" },
  { label: "Playground Dropdown Pendanaan", href: "/admin/logbook-playground" },
];

function getInitials(name: string): string {
  return (
    name
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() ?? "")
      .join("") || "?"
  );
}

function Chevron({ open }: { open: boolean }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className={`h-4 w-4 transition-transform ${open ? "rotate-180" : ""}`}
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M6 9l6 6 6-6" />
    </svg>
  );
}

function MenuIcon({ open }: { open: boolean }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className="h-6 w-6"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {open ? <path d="M6 6l12 12M18 6L6 18" /> : <path d="M4 7h16M4 12h16M4 17h16" />}
    </svg>
  );
}

function CalendarIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      className="h-4 w-4"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <rect x="3" y="5" width="18" height="16" rx="2" />
      <path d="M16 3v4M8 3v4M3 10h18" />
    </svg>
  );
}

/**
 * Pemilih tahun.
 * - Admin: dropdown tahun, plus penanda "Arsip" kalau melihat tahun yang sudah lewat.
 * - Selain admin dan pengunjung: lencana tahun berjalan saja (tidak bisa diganti).
 * tone "bar"   = dipakai di navbar (warna mengikuti kondisi scroll)
 * tone "panel" = dipakai di panel mobile yang selalu berlatar putih
 */
function YearSwitcher({
  scrolled,
  tone = "bar",
}: {
  scrolled: boolean;
  tone?: "bar" | "panel";
}) {
  const { year, setYear, years, currentYear, yearsLoading, yearsError } = useYear();
  const [yearMenuOpen, setYearMenuOpen] = useState(false);
  const [yearMenuVisible, setYearMenuVisible] = useState(false);
  const yearMenuRef = useRef<HTMLDivElement>(null);
  const yearMenuTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const light = tone === "panel" || scrolled;
  const shell = light ? "bg-brand-red-soft ring-brand-red/20" : "bg-white/10 ring-white/30";
  const menu = light
    ? "border border-slate-200 bg-white text-slate-700 shadow-lg shadow-slate-900/10"
    : "border border-white/15 bg-brand-red-dark text-white shadow-lg shadow-black/20";
  const status = year < currentYear ? "Arsip" : null;

  useEffect(() => {
    if (yearMenuTimerRef.current) clearTimeout(yearMenuTimerRef.current);
    if (yearMenuOpen) {
      setYearMenuVisible(true);
      return;
    }
    yearMenuTimerRef.current = setTimeout(() => setYearMenuVisible(false), 150);
    return () => {
      if (yearMenuTimerRef.current) clearTimeout(yearMenuTimerRef.current);
    };
  }, [yearMenuOpen]);

  useEffect(() => {
    if (!yearMenuOpen) return;
    const onPointerDown = (event: PointerEvent) => {
      if (yearMenuRef.current && !yearMenuRef.current.contains(event.target as Node)) {
        setYearMenuOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setYearMenuOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [yearMenuOpen]);

  if (yearsLoading) {
    return (
      <span role="status" aria-label="Memuat tahun" className="inline-flex items-center gap-2">
        <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-current/30 border-t-current motion-reduce:animate-none" />
        <span className="h-3 w-16 animate-pulse rounded-full bg-current/25 motion-reduce:animate-none" />
      </span>
    );
  }

  if (yearsError) {
    return <span role="alert" className="text-xs text-brand-red-soft">Gagal memuat tahun: {yearsError}</span>;
  }

  if (years.length === 0) {
    return <span className="text-sm opacity-80">Belum ada data tahun</span>;
  }

  if (years.length < 2) {
    return (
      <span
        title="Tahun aktif"
        className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-sm font-medium ring-1 ${shell}`}
      >
        <CalendarIcon />
        {year}
      </span>
    );
  }

  return (
    <div className="inline-flex items-center gap-2">
      <div ref={yearMenuRef} className="relative">
        <button
          type="button"
          aria-label="Pilih tahun"
          aria-haspopup="listbox"
          aria-expanded={yearMenuOpen}
          onClick={() => setYearMenuOpen((value) => !value)}
          className={`inline-flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-sm font-medium ring-1 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-red ${shell} ${
            light ? "text-brand-red-dark hover:bg-brand-red/10" : "text-white hover:bg-white/15"
          }`}
        >
          <CalendarIcon />
          {year}
          <Chevron open={yearMenuOpen} />
        </button>
        {yearMenuVisible && (
          <div
            role="listbox"
            aria-label="Pilih tahun"
            aria-hidden={!yearMenuOpen}
            className={`absolute right-0 top-full z-50 mt-2 min-w-28 overflow-hidden rounded-lg p-1 transition-[opacity,transform] duration-150 ease-out motion-reduce:transition-none ${menu} ${
              yearMenuOpen
                ? "translate-y-0 scale-100 opacity-100"
                : "pointer-events-none -translate-y-1 scale-95 opacity-0"
            }`}
          >
            {years.map((y) => (
              <button
                key={y}
                type="button"
                role="option"
                aria-selected={y === year}
                onClick={() => {
                  setYear(y);
                  setYearMenuOpen(false);
                }}
                className={`flex w-full items-center justify-between rounded-md px-3 py-2 text-left text-sm transition-colors ${
                  y === year
                    ? light ? "bg-brand-red-soft font-semibold text-brand-red-dark" : "bg-white/15 font-semibold text-white"
                    : light ? "hover:bg-slate-100" : "hover:bg-white/10"
                }`}
              >
                {y}
                {y === year && <span aria-hidden="true" className="ml-4 text-xs">✓</span>}
              </button>
            ))}
          </div>
        )}
      </div>

      {status && (
        <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-800">
          {status}
        </span>
      )}
    </div>
  );
}

export default function Navbar() {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const { session, sessionLoading, role } = useAuth();
  const { year } = useYear();
  const user = session?.user;
  const isAdmin = role === "admin";
  const isKepalaPusatRiset = role === "Kepala_Pusat_Riset";
  const { name, photoUrl, loading: photoLoading } = useAvatar(user?.id);

  const [scrolled, setScrolled] = useState(false);
  const [open, setOpen] = useState(false); // dropdown akun
  const [mobileOpen, setMobileOpen] = useState(false); // panel hamburger
  const [adminOpen, setAdminOpen] = useState(false); // dropdown admin (desktop)
  const [mobileAdminOpen, setMobileAdminOpen] = useState(false); // accordion admin (mobile)
  const [signingOut, setSigningOut] = useState(false);
  const profileTapRef = useRef({ count: 0, lastTap: 0 });
  const easterEggTriggeredRef = useRef(false);

  const navRef = useRef<HTMLElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);

  const displayName = name?.trim() || user?.email || "";
  const adminAktif = adminMenus.some((m) => pathname.startsWith(m.href));

  // Menu utama: admin tidak perlu melihat "Logbook" (dia punya "Logbook User" di dropdown admin)
  const visibleMenus = isAdmin ? menus.filter((m) => m.label !== "Logbook")
    : isKepalaPusatRiset ? [{ label: "Dashboard", href: "/dashboard" }, { label: "Monitoring", href: "/monitoring" }]
    : menus;

  // Efek scroll
  useEffect(() => {
    const handleScroll = () => setScrolled(window.scrollY > 10);
    handleScroll();
    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  // Tutup semua menu saat pindah halaman
  useEffect(() => {
    setMobileOpen(false);
    setAdminOpen(false);
    setOpen(false);
  }, [pathname]);

  // Tutup panel mobile kalau layar dilebarkan ke desktop (mis. rotasi iPad)
  useEffect(() => {
    const mq = window.matchMedia("(min-width: 1024px)");
    const onChange = (e: MediaQueryListEvent) => {
      if (e.matches) setMobileOpen(false);
    };
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  // Tutup dropdown akun: klik di luar atau tekan Esc
  useEffect(() => {
    if (!open) return;

    const onPointerDown = (e: PointerEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        buttonRef.current?.focus();
      }
    };

    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  // Tutup dropdown admin dan panel mobile: klik di luar navbar atau Esc
  useEffect(() => {
    if (!adminOpen && !mobileOpen) return;

    const onPointerDown = (e: PointerEvent) => {
      if (navRef.current && !navRef.current.contains(e.target as Node)) {
        setAdminOpen(false);
        setMobileOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setAdminOpen(false);
        setMobileOpen(false);
      }
    };

    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [adminOpen, mobileOpen]);

  const handleLogout = async () => {
    setSigningOut(true);
    await supabase.auth.signOut();
    clearAvatarCache();
    setSigningOut(false);
    setOpen(false);
    setMobileOpen(false);
    navigate("/login", { replace: true });
  };

  const ringClass = scrolled ? "ring-brand-red-dark/30" : "ring-white/70";
  const avatarBase = `h-8 w-8 rounded-full ring-2 ${ringClass}`;

  function renderAvatar() {
    // Masih mengecek sesi / mengunduh foto
    if (sessionLoading || (user && photoLoading)) {
      return (
        <div
          role="img"
          aria-label="Memuat foto"
          className="h-8 w-8 animate-pulse rounded-full bg-gray-400/50 motion-reduce:animate-none"
        />
      );
    }

    // Belum login: klik -> halaman login
    if (!user) {
      return (
        <Link
          to="/login"
          title="Masuk"
          aria-label="Masuk"
          className="block rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-red"
        >
          <img src={userPhoto} alt="Masuk" className={`${avatarBase} object-cover`} />
        </Link>
      );
    }

    // Sudah login: klik -> dropdown
    return (
      <button
        ref={buttonRef}
        type="button"
        onClickCapture={() => {
          const now = Date.now();
          const taps = profileTapRef.current;
          taps.count = now - taps.lastTap > 2500 ? 1 : taps.count + 1;
          taps.lastTap = now;
          if (taps.count >= 10) {
            taps.count = 0;
            easterEggTriggeredRef.current = true;
            sessionStorage.setItem("authority-easter-egg-unlocked", "true");
            navigate("/authority");
          }
        }}
        onClick={() => {
          if (easterEggTriggeredRef.current) {
            easterEggTriggeredRef.current = false;
            setOpen(false);
            setMobileOpen(false);
            return;
          }
          setOpen((v) => !v);
          setMobileOpen(false);
        }}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label="Menu akun"
        className="block rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-red"
      >
        {photoUrl ? (
          <img
            src={photoUrl}
            alt={`Foto ${displayName}`}
            className={`${avatarBase} object-cover`}
          />
        ) : (
          <span
            className={`${avatarBase} flex items-center justify-center bg-brand-red text-xs font-semibold text-white`}
          >
            {getInitials(displayName)}
          </span>
        )}
      </button>
    );
  }

  return (
    <nav
      ref={navRef}
      aria-label="Navigasi utama"
      className={`fixed inset-x-3 top-3 z-50 flex items-center justify-between rounded-2xl px-4 py-3 transition-all duration-300 sm:inset-x-4 sm:top-4 sm:px-6 ${
        scrolled
          ? "bg-white/90 text-brand-navy shadow-lg ring-1 ring-brand-navy/10 backdrop-blur-xl"
          : "bg-[#4D4D4D] text-white shadow-lg ring-1 ring-white/10 backdrop-blur-xl"
      }`}
    >
      <div className="shrink-0">
        <img src={logoBrin} alt="Logo BRIN" className="h-7 w-auto sm:h-8" />
      </div>

      {/* ---------- Menu desktop (lg ke atas) ---------- */}
      <ul className="hidden items-center gap-8 lg:flex xl:gap-12">
        {visibleMenus.map((menu) => (
          <li key={menu.href}>
            <NavLink
              to={menu.href}
              className={({ isActive }) =>
                `transition-colors hover:opacity-80 ${
                  isActive
                    ? `font-bold ${scrolled ? "text-brand-red-dark" : "text-brand-gold"}`
                    : "font-normal"
                }`
              }
            >
              {menu.label}
            </NavLink>
          </li>
        ))}

        {/* Admin: dropdown hanya dirender kalau role === 'admin' */}
        {isAdmin && (
          <li
            className="relative"
            onPointerEnter={(e) => {
              if (e.pointerType === "mouse") setAdminOpen(true);
            }}
            onPointerLeave={(e) => {
              if (e.pointerType === "mouse") setAdminOpen(false);
            }}
          >
            <button
              type="button"
              aria-haspopup="menu"
              aria-expanded={adminOpen}
              onClick={() => setAdminOpen((v) => !v)}
              className={`flex items-center gap-1 transition-colors hover:opacity-80 focus-visible:outline-none ${
                adminAktif
                  ? `font-bold ${scrolled ? "text-brand-red-dark" : "text-brand-gold"}`
                  : "font-normal"
              }`}
            >
              Admin
              <Chevron open={adminOpen} />
            </button>

            {/* pt-3 menjembatani jarak supaya dropdown tidak menutup saat kursor turun */}
            <div
              className={`absolute left-1/2 top-full z-50 -translate-x-1/2 pt-3 transition duration-150 ${
                adminOpen ? "visible opacity-100" : "invisible opacity-0"
              }`}
            >
              <div
                role="menu"
                aria-label="Menu admin"
                className="w-52 overflow-hidden rounded-xl bg-white text-gray-800 shadow-xl ring-1 ring-black/5"
              >
                {adminMenus.map((m) => (
                  <NavLink
                    key={m.href}
                    to={m.href}
                    role="menuitem"
                    tabIndex={adminOpen ? 0 : -1}
                    className={({ isActive }) =>
                      `block px-4 py-2.5 text-sm hover:bg-brand-red-soft focus:bg-brand-red-soft focus:outline-none ${
                        isActive ? "font-bold text-brand-red-dark" : ""
                      }`
                    }
                  >
                    {m.label}
                  </NavLink>
                ))}
              </div>
            </div>
          </li>
        )}
      </ul>

      {/* ---------- Kanan: tahun + avatar + hamburger ---------- */}
      <div className="flex items-center gap-2 sm:gap-3">
        {/* Desktop: pemilih tahun lengkap */}
        {isAdmin && (
          <div className="hidden lg:block">
            <YearSwitcher scrolled={scrolled} />
          </div>
        )}

        {isAdmin && (
          <button
            type="button"
            onClick={() => {
              setMobileOpen(true);
              setOpen(false);
            }}
            aria-label={`Tahun aktif ${year}, buka menu`}
            className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-sm font-medium ring-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-red lg:hidden ${
              scrolled ? "bg-brand-red-soft ring-brand-red/20" : "bg-white/10 ring-white/30"
            }`}
          >
            <CalendarIcon />
            {year}
          </button>
        )}

        <div ref={wrapRef} className="relative">
          {renderAvatar()}

          {open && user && (
            <div
              role="menu"
              aria-label="Menu akun"
              className="animate-profile-menu absolute right-0 top-full mt-3 w-60 max-w-[calc(100vw-2rem)] overflow-hidden rounded-xl bg-white text-gray-800 shadow-xl ring-1 ring-black/5"
            >
              <div className="border-b border-gray-100 px-4 py-3">
                <p className="truncate text-sm font-semibold text-brand-red-dark">{displayName}</p>
                {name && <p className="truncate text-xs text-gray-500">{user.email}</p>}
              </div>

              <Link
                to="/profile"
                role="menuitem"
                onClick={() => setOpen(false)}
                className="block px-4 py-3 text-sm hover:bg-brand-red-soft focus:bg-brand-red-soft focus:outline-none"
              >
                Buka profil
              </Link>

              <button
                type="button"
                role="menuitem"
                onClick={handleLogout}
                disabled={signingOut}
                className="block w-full px-4 py-3 text-left text-sm text-brand-red-dark hover:bg-brand-red-soft focus:bg-brand-red-soft focus:outline-none disabled:opacity-60"
              >
                {signingOut ? "Keluar..." : "Keluar"}
              </button>
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={() => {
            setMobileOpen((v) => !v);
            setOpen(false);
          }}
          aria-expanded={mobileOpen}
          aria-controls="mobile-menu"
          aria-label={mobileOpen ? "Tutup menu" : "Buka menu"}
          className="-mr-2 flex h-10 w-10 items-center justify-center rounded-lg hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-red lg:hidden"
        >
          <MenuIcon open={mobileOpen} />
        </button>
      </div>

      {/* ---------- Panel mobile ---------- */}
      {mobileOpen && (
        <div
          id="mobile-menu"
          className="absolute inset-x-0 top-full mt-2 max-h-[calc(100dvh-6rem)] overflow-y-auto overscroll-contain rounded-xl bg-white py-2 text-gray-800 shadow-xl ring-1 ring-black/5 lg:hidden"
        >
          {isAdmin && (
            <div className="flex items-center justify-between border-b border-gray-100 px-5 py-3">
              <span className="text-sm text-gray-500">Tahun</span>
              <YearSwitcher scrolled={scrolled} tone="panel" />
            </div>
          )}

          <ul>
            {visibleMenus.map((menu) => (
              <li key={menu.href}>
                <NavLink
                  to={menu.href}
                  onClick={() => setMobileOpen(false)}
                  className={({ isActive }) =>
                    `flex min-h-11 items-center px-5 py-2.5 text-base hover:bg-brand-red-soft focus:bg-brand-red-soft focus:outline-none ${
                      isActive ? "font-bold text-brand-red-dark" : ""
                    }`
                  }
                >
                  {menu.label}
                </NavLink>
              </li>
            ))}

            {isAdmin && (
              <li>
                <button
                  type="button"
                  onClick={() => setMobileAdminOpen((v) => !v)}
                  aria-expanded={mobileAdminOpen}
                  className={`flex min-h-11 w-full items-center justify-between px-5 py-2.5 text-left text-base hover:bg-brand-red-soft focus:bg-brand-red-soft focus:outline-none ${
                    adminAktif ? "font-bold text-brand-red-dark" : ""
                  }`}
                >
                  Admin
                  <Chevron open={mobileAdminOpen} />
                </button>

                {mobileAdminOpen && (
                  <ul className="bg-gray-50">
                    {adminMenus.map((m) => (
                      <li key={m.href}>
                        <NavLink
                          to={m.href}
                          onClick={() => setMobileOpen(false)}
                          className={({ isActive }) =>
                            `flex min-h-11 items-center py-2.5 pl-9 pr-5 text-sm hover:bg-brand-red-soft focus:bg-brand-red-soft focus:outline-none ${
                              isActive ? "font-bold text-brand-red-dark" : ""
                            }`
                          }
                        >
                          {m.label}
                        </NavLink>
                      </li>
                    ))}
                  </ul>
                )}
              </li>
            )}
          </ul>
        </div>
      )}
    </nav>
  );
}
