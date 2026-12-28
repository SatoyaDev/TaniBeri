import { Outlet, useLocation } from 'react-router-dom'
import DemoControlModal from './DemoControlModal'
import HubNavbar from './HubNavbar'

export default function HubLayout() {
  const location = useLocation()
  const isBerandaRoute =
    location.pathname === '/hub' || location.pathname === '/hub/'
  const isSetoranFocusRoute =
    location.pathname === '/hub/input-setoran' ||
    location.pathname.startsWith('/hub/input-setoran/') ||
    location.pathname === '/hub/setoran' ||
    location.pathname.startsWith('/hub/setoran/')
  const isNegosiasiFocusRoute =
    location.pathname === '/hub/negosiasi' ||
    location.pathname.startsWith('/hub/negosiasi/')

  const isStokRoute =
    location.pathname === '/hub/stok' ||
    location.pathname.startsWith('/hub/stok/')

  const mainClassName = isBerandaRoute
    ? 'flex-1 w-full pb-8 md:pb-12'
    : isSetoranFocusRoute
      ? 'flex-1 mx-auto w-full max-w-[1240px] px-4 pt-4 pb-8 md:px-6 md:py-7'
      : isNegosiasiFocusRoute
        ? 'flex-1 mx-auto w-full max-w-[1240px] px-0 py-0 md:px-6 md:pt-7 md:pb-10'
        : isStokRoute
          ? 'flex-1 mx-auto w-full max-w-[1240px] px-4 pt-4 pb-8 md:px-6 md:pt-7 md:pb-10'
          : 'flex-1 mx-auto w-full max-w-6xl px-4 pt-4 pb-8 md:px-6 md:pt-7 md:pb-8'

  return (
    <div className="min-h-screen bg-[var(--bg-page)] text-[var(--text-primary)] flex flex-col">
      <HubNavbar />
      <main className={mainClassName}>
        <Outlet />
      </main>
      <DemoControlModal />
    </div>
  )
}
