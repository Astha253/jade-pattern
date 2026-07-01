import { Outlet } from "react-router-dom";
import { Header } from "./Header/Header";
import { Footer } from "./Footer/Footer";

/**
 * Shared chrome (header + footer) wrapped around every route via the router's
 * layout route. Page content renders into <Outlet />.
 */
export function AppLayout() {
  return (
    <>
      <Header />
      <main className="app-main">
        <Outlet />
      </main>
      <Footer />
    </>
  );
}
