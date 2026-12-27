import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom'
import {
  LayoutDashboard,
  Package,
  Route,
  Truck,
  Wallet,
} from 'lucide-react'
import { useAppData } from '../../context/AppDataContext'
import BrandLogo from '../ui/BrandLogo'

const HUB_NAV_ITEMS = [
  {
    label: 'Beranda',
    to: '/hub',
    end: true,
    extraPaths: ['/hub/negosiasi'],
  },
  {
    label: 'Input Setoran',
    to: '/hub/input-setoran',
    matchPaths: ['/hub/input-setoran', '/hub/setoran'],
    end: false,
  },
  { label: 'Stok', to: '/hub/stok', end: false },
  { label: 'Rencana', to: '/hub/rencana', end: false },
  { label: 'Operasional', to: '/hub/operasional', end: false },
  { label: 'Kas & Dampak', to: '/hub/dampak', end: false },
]

const MOBILE_BOTTOM_NAV_ITEMS = [
  {
    label: 'Beranda',
    to: '/hub',
    end: true,
    extraPaths: ['/hub/negosiasi'],
    Icon: LayoutDashboard,
  },
  { label: 'Stok', to: '/hub/stok', end: false, Icon: Package },
  { label: 'Rencana', to: '/hub/rencana', end: false, Icon: Route },
  { label: 'Operasional', to: '/hub/operasional', end: false, Icon: Truck },
  { label: 'Kas & Dampak', to: '/hub/dampak', end: false, Icon: Wallet },
]

export default function HubNavbar() {
  const { openDemoControl, setRole } = useAppData()
  const navigate = useNavigate()
  const location = useLocation()

  const isBerandaRoute =
    location.pathname === '/hub' || location.pathname === '/hub/'

  const isMobileFocusRoute =
    location.pathname === '/hub/input-setoran' ||
    location.pathname.startsWith('/hub/input-setoran/') ||
    location.pathname === '/hub/setoran' ||
    location.pathname.startsWith('/hub/setoran/') ||
    location.pathname === '/hub/negosiasi' ||
    location.pathname.startsWith('/hub/negosiasi/')

  const handleSwitchRole = () => {
    setRole(null)
    navigate('/')
  }

  const handleOpenDemo = () => {
    openDemoControl()
  }

  const isNavItemActive = (item, routerIsActive) => {
    if (Array.isArray(item.matchPaths)) {
      return item.matchPaths.some(
        (prefix) =>
          location.pathname === prefix ||
          location.pathname.startsWith(`${prefix}/`)
      )
    }
    if (Array.isArray(item.extraPaths)) {
      const matchedExtra = item.extraPaths.some(
        (prefix) =>
          location.pathname === prefix ||
          location.pathname.startsWith(`${prefix}/`)
      )
      if (matchedExtra) {
        return true
      }
    }
    return routerIsActive
  }

  return (
    <>
      {/* Top Bar Mobile (< md), tersembunyi di halaman layar fokus (Input Setoran & Negosiasi) */}
      {!isMobileFocusRoute ? (
        <header className="md:hidden sticky top-0 z-30 border-b border-[#D8DCE2] bg-white">
          <div className="flex h-16 items-center justify-between gap-3 px-4">
            <Link to="/hub" className="shrink-0">
              <BrandLogo
                iconClassName="w-[19px] h-[21px]"
                textClassName="text-[16px] font-bold tracking-[-0.015em] text-[#141A21]"
              />
            </Link>

            <div className="flex items-center gap-2 shrink-0">
              {!isBerandaRoute ? (
                <button
                  type="button"
                  onClick={handleOpenDemo}
                  className="rounded-lg border border-[#D8DCE2] bg-white px-3 py-1.5 text-xs font-medium text-[#141A21] hover:bg-[#EFF1F4] transition-colors"
                >
                  Mode Demo
                </button>
              ) : null}
              <button
                type="button"
                onClick={handleSwitchRole}
                className="rounded-lg bg-[#004E5E] hover:bg-[#003A46] px-3.5 py-1.5 text-xs font-medium text-white transition-colors"
              >
                Keluar
              </button>
            </div>
          </div>
        </header>
      ) : null}

      {/* Top Navbar Tablet (md sampai < lg) */}
      <header className="hidden md:block lg:hidden sticky top-0 z-30 border-b border-[#D8DCE2] bg-white">
        <div className="px-6 h-14 flex items-center justify-between gap-4">
          <Link to="/hub" className="shrink-0">
            <BrandLogo
              iconClassName="w-[19px] h-[21px]"
              textClassName="text-[16px] font-bold tracking-[-0.015em] text-[#141A21]"
            />
          </Link>

          <div className="flex items-center gap-2.5 shrink-0">
            {!isBerandaRoute ? (
              <button
                type="button"
                onClick={handleOpenDemo}
                className="rounded-lg border border-[#D8DCE2] bg-white px-3.5 py-2 text-xs font-medium text-[#141A21] hover:bg-[#EFF1F4] transition-colors"
              >
                Mode Demo
              </button>
            ) : null}
            <button
              type="button"
              onClick={handleSwitchRole}
              className="rounded-lg bg-[#004E5E] hover:bg-[#003A46] px-4 py-2 text-xs font-medium text-white transition-colors"
            >
              Keluar
            </button>
          </div>
        </div>

        <nav
          aria-label="Navigasi Tablet Pengelola Hub"
          className="px-6 flex items-center gap-6 overflow-x-auto border-t border-[#EFF1F4]"
        >
          {HUB_NAV_ITEMS.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) => {
                const active = isNavItemActive(item, isActive)
                return [
                  'inline-flex items-center py-2.5 text-[13.5px] whitespace-nowrap transition-colors',
                  active
                    ? 'font-semibold text-[#141A21]'
                    : 'font-normal text-[#44474B] hover:text-[#141A21]',
                ].join(' ')
              }}
            >
              {({ isActive }) => {
                const active = isNavItemActive(item, isActive)
                return (
                  <span
                    className={
                      active
                        ? 'border-b-[1.5px] border-[#141A21] pb-0.5'
                        : 'border-b-[1.5px] border-transparent pb-0.5'
                    }
                  >
                    {item.label}
                  </span>
                )
              }}
            </NavLink>
          ))}
        </nav>
      </header>

      {/* Top Navbar Desktop (>= lg) sesuai Pengelola — Beranda (Berry Slate) */}
      <header className="hidden lg:block sticky top-0 z-30 h-16 border-b border-[#D8DCE2] bg-white">
        <div className="mx-auto flex h-full max-w-[1240px] items-center justify-between gap-6 px-6">
          {/* Kiri: BerryMark + ColdChain OS satu baris bersih */}
          <Link to="/hub" className="shrink-0">
            <BrandLogo
              iconClassName="w-[20px] h-[22px]"
              textClassName="text-[16px] font-bold tracking-[-0.015em] text-[#141A21]"
            />
          </Link>

          {/* Tengah: 6 tautan menu */}
          <nav
            aria-label="Navigasi Pengelola Hub"
            className="flex items-center gap-7"
          >
            {HUB_NAV_ITEMS.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) => {
                  const active = isNavItemActive(item, isActive)
                  return [
                    'inline-flex items-center text-[14px] transition-colors whitespace-nowrap',
                    active
                      ? 'font-semibold text-[#141A21]'
                      : 'font-normal text-[#44474B] hover:text-[#141A21]',
                  ].join(' ')
                }}
              >
                {({ isActive }) => {
                  const active = isNavItemActive(item, isActive)
                  return (
                    <span
                      className={
                        active
                          ? 'border-b-[1.5px] border-[#141A21] pb-0.5'
                          : 'border-b-[1.5px] border-transparent pb-0.5'
                      }
                    >
                      {item.label}
                    </span>
                  )
                }}
              </NavLink>
            ))}
          </nav>

          {/* Kanan: Keluar (#004E5E), plus Mode Demo ringan di halaman non-Beranda */}
          <div className="flex items-center gap-2.5 shrink-0">
            {!isBerandaRoute ? (
              <button
                type="button"
                onClick={handleOpenDemo}
                className="rounded-lg border border-[#D8DCE2] bg-white px-3.5 py-2 text-[13px] font-medium text-[#141A21] hover:bg-[#EFF1F4] transition-colors"
              >
                Mode Demo
              </button>
            ) : null}
            <button
              type="button"
              onClick={handleSwitchRole}
              className="rounded-lg bg-[#004E5E] hover:bg-[#003A46] px-5 py-2 text-[13px] font-medium text-white transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#004E5E]"
            >
              Keluar
            </button>
          </div>
        </div>
      </header>

      {/* Bottom Navigation Bar Mobile (< md), tersembunyi di halaman layar fokus */}
      {!isMobileFocusRoute ? (
        <nav
          aria-label="Navigasi Bawah Pengelola Hub"
          className="fixed bottom-0 inset-x-0 z-30 md:hidden border-t border-[#D8DCE2] bg-white"
        >
          <div className="grid grid-cols-5 h-[66px]">
            {MOBILE_BOTTOM_NAV_ITEMS.map((item) => {
              const NavIcon = item.Icon
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  className="flex flex-col items-center justify-center gap-1 px-1 py-1.5 text-center"
                >
                  {({ isActive }) => {
                    const active = isNavItemActive(item, isActive)
                    return (
                      <>
                        <NavIcon
                          aria-hidden="true"
                          className={[
                            'w-5 h-5 transition-colors',
                            active ? 'text-[#AE2D3F]' : 'text-[#44474B]',
                          ].join(' ')}
                        />
                        <span
                          className={[
                            'text-[10px] leading-tight truncate max-w-full',
                            active
                              ? 'font-semibold text-[#AE2D3F]'
                              : 'font-medium text-[#44474B]',
                          ].join(' ')}
                        >
                          {item.label}
                        </span>
                      </>
                    )
                  }}
                </NavLink>
              )
            })}
          </div>
        </nav>
      ) : null}
    </>
  )
}
