import { Outlet, useLocation } from 'react-router-dom'
import DemoControlModal from './DemoControlModal'
import HubNavbar from './HubNavbar'

export default function HubLayout() {
  const location = useLocation()
  const isBerandaRoute =
    location.pathname === '/hub' || location.pathname === '/hub/'
  const isSetoranRoute =
    location.pathname === '/hub/input-setoran' ||
    location.pathname.startsWith('/hub/input-setoran/') ||
    location.pathname === '/hub/setoran' ||
    location.pathname.startsWith('/hub/setoran/')

  const isWideHubRoute =
    location.pathname === '/hub/stok' ||
    location.pathname.startsWith('/hub/stok/') ||
    location.pathname === '/hub/negosiasi' ||
    location.pathname.startsWith('/hub/negosiasi/')

  const mainClassName = isBerandaRoute
    ? 'flex-1 w-full pb-8 md:pb-12'
    : isSetoranRoute
      ? 'flex-1 mx-auto w-full md:max-w-[754px] lg:max-w-[1240px] px-4 pt-4 pb-8 md:px-8 md:pt-8 md:pb-10 lg:px-6 lg:py-7'
      : isWideHubRoute
        ? 'flex-1 mx-auto w-full md:max-w-[754px] lg:max-w-[1240px] px-4 pt-4 pb-8 md:px-8 md:pt-8 md:pb-10 lg:px-6 lg:pt-7 lg:pb-10'
        : 'flex-1 mx-auto w-full md:max-w-[754px] lg:max-w-6xl px-4 pt-4 pb-8 md:px-8 md:pt-8 md:pb-10 lg:px-6 lg:pt-7 lg:pb-8'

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
