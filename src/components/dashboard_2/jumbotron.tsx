import Background from "@assets/Jumbotron_bg.png";
import OrbitLogo from "@assets/Orbit_icon.png";

export default function Jumbotron() {
  return (
    <header
      className="relative flex min-h-[300px] w-full items-center justify-center overflow-hidden bg-[#171d29] bg-cover bg-center px-4 py-8 text-white sm:min-h-[300px]"
      style={{ backgroundImage: `url("${Background}")` }}
    >
      <div className="absolute inset-0 bg-[#101722]/25" aria-hidden="true" />

      <div className=" z-10 flex w-full flex-col h-100 items-center justify-center text-center">
        <img
          src={OrbitLogo}
          alt="Web ORBIT"
          className="h-auto w-[230px] max-w-[75vw] sm:w-[270px] mb-5"
        />
        <p className="mt-1 text-[11px] font-normal tracking-[0.015em] text-white/75 sm:text-xs">
          Output, Riset, dan Basis Informasi Terpadu ORPA
        </p>
        <p className="mt-2 text-md font-bold leading-5 text-white sm:text-base">
          BADAN RISET DAN INOVASI NASIONAL
        </p>
      </div>
    </header>
  );
}
