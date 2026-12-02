import { useEffect, useRef } from "react";
import { Outlet, useLocation } from "react-router-dom";
import Navbar from "./navbar.tsx";
import Footer from "./footer.tsx";

export default function MainLayout() {
  const location = useLocation();
  const previousPath = useRef(location.pathname);

  useEffect(() => {
    if (previousPath.current !== location.pathname) {
      window.scrollTo({ top: 0, left: 0, behavior: "auto" });
      previousPath.current = location.pathname;
    }
  }, [location.pathname]);

  return (
    <>
      <Navbar />
      <div
        key={location.pathname + location.search}
        className="page-route-transition"
      >
        <div aria-hidden="true" className="page-route-progress" />
        <Outlet />
      </div>
      <Footer />
    </>
  );
}