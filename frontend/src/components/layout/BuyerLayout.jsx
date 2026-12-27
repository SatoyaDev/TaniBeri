import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { ShoppingCart } from 'lucide-react'
import { useAppData } from '../../context/AppDataContext'
import { useCart } from '../../context/CartContext'
import BrandLogo from '../ui/BrandLogo'

const BUYER_NAV_ITEMS = [
  { label: 'Katalog', to: '/pembeli/katalog' },
  { label: 'Pesanan Saya', to: '/pembeli/pesanan' },
]

/**
 * Layout Berry Slate untuk rute Pembeli (/pembeli/*).
 * Mobile (< md): top header 2 baris konsisten di semua layar (Figma 2157:76, 2157:156, 2157:236, 2157:325, 2157:408).
 * Tablet & Desktop (>= md): top navbar 1 baris (Figma desktop high-fi).
 */
export default function BuyerLayout() {
  const { setRole } = useAppData()
  const { totalItemCount } = useCart()
  const location = useLocation()
  const navigate = useNavigate()

  const isDesktopFocusRoute =
    location.pathname === '/pembeli/checkout' ||
    location.pathname.startsWith('/pembeli/checkout/') ||
    location.pathname === '/pembeli/keranjang' ||
    location.pathname.startsWith('/pembeli/keranjang/')

  const mainClassName = isDesktopFocusRoute
    ? 'flex-1 mx-auto w-full max-w-6xl px-4 py-4 md:px-6 md:py-8'
    : 'flex-1 mx-auto w-full max-w-6xl px-4 py-4 md:px-6 md:pt-8 md:pb-12'

  const handleSwitchRole = () => {
    setRole(null)
    navigate('/')
  }

  const isCatalogNavActive = (item, routerIsActive) =>
    routerIsActive ||
    (item.to === '/pembeli/katalog' &&
      location.pathname.startsWith('/pembeli/checkout'))

  return (
    <div className="min-h-screen bg-[var(--bg-page)] text-[var(--text-primary)] flex flex-col">
      {/* Top Header 2 Baris Mobile (< md) — tampil di semua halaman Pembeli tanpa bottom nav */}
      <header className="md:hidden sticky top-0 z-30 border-b border-[#E2E8F0] bg-white">
        <div className="flex items-center justify-between gap-3 px-4 py-2.5">
          <Link to="/pembeli/katalog" className="shrink-0">
            <BrandLogo
              iconClassName="w-[20px] h-[20px]"
              textClassName="text-[15px] font-semibold leading-[22px] text-[#141A21]"
            />
          </Link>

          <div className="flex items-center gap-[13px] shrink-0">
            <Link
              to="/pembeli/keranjang"
              aria-label={`Keranjang (${totalItemCount} item)`}
              className="relative inline-flex h-[37px] w-[45px] items-center justify-center rounded-[8px] bg-white text-[#141A21] hover:bg-[#EFF1F4] transition-colors"
            >
              <ShoppingCart className="w-5 h-5" strokeWidth={1.9} />
              {totalItemCount > 0 ? (
                <span className="absolute -top-1 -right-1 inline-flex min-w-[20px] h-[20px] items-center justify-center rounded-full bg-[#004E5E] px-1.5 text-[12px] font-semibold leading-none text-white tabular-nums">
                  {totalItemCount}
                </span>
              ) : null}
            </Link>

            <button
              type="button"
              onClick={handleSwitchRole}
              className="inline-flex h-[32px] min-w-[74px] items-center justify-center rounded-[8px] bg-[#004E5E] hover:bg-[#003A46] px-4 text-[12px] font-semibold leading-[16px] tracking-[0.1px] text-white transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#004E5E]"
            >
              Keluar
            </button>
          </div>
        </div>

        <nav
          aria-label="Navigasi Pembeli Mobile"
          className="flex items-start gap-6 px-4"
        >
          {BUYER_NAV_ITEMS.map((item) => (
            <NavLink
              key={`mobile-tab-${item.to}`}
              to={item.to}
              className="flex flex-col gap-2 pt-2.5 whitespace-nowrap text-[14px] leading-none transition-colors"
            >
              {({ isActive }) => (
                <>
                  <span
                    className={
                      isActive
                        ? 'font-semibold text-[#141A21]'
                        : 'font-medium text-[#44474B]'
                    }
                  >
                    {item.label}
                  </span>
                  <span
                    aria-hidden="true"
                    className={
                      isActive
                        ? 'h-[3px] w-full bg-[#004E5E]'
                        : 'h-[2px] w-full bg-transparent'
                    }
                  />
                </>
              )}
            </NavLink>
          ))}
        </nav>
      </header>

      {/* Top Navbar Tablet & Desktop (>= md) — putih bersih Berry Slate */}
      <header className="hidden md:block sticky top-0 z-30 h-16 border-b border-[#E2E8F0] bg-white">
        <div className="mx-auto flex h-full max-w-6xl items-center justify-between gap-6 px-6">
          {/* Kiri: Logo Stroberi + ColdChain OS */}
          <Link to="/pembeli/katalog" className="shrink-0">
            <BrandLogo
              iconClassName="w-[20px] h-[22px]"
              textClassName="text-[16px] font-bold tracking-[-0.015em] text-[#141A21]"
            />
          </Link>

          {/* Tengah: Katalog & Pesanan Saya */}
          <nav
            aria-label="Navigasi Pembeli"
            className="flex items-center gap-7"
          >
            {BUYER_NAV_ITEMS.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                className={({ isActive }) => {
                  const active = isCatalogNavActive(item, isActive)
                  return [
                    'inline-flex items-center text-[14px] whitespace-nowrap transition-colors',
                    active
                      ? 'font-semibold text-[#141A21]'
                      : 'font-normal text-[#44474B] hover:text-[#141A21]',
                  ].join(' ')
                }}
              >
                {({ isActive }) => {
                  const active = isCatalogNavActive(item, isActive)
                  return (
                    <span
                      className={
                        active
                          ? 'border-b-2 border-[#004E5E] pb-1'
                          : 'border-b-2 border-transparent pb-1'
                      }
                    >
                      {item.label}
                    </span>
                  )
                }}
              </NavLink>
            ))}
          </nav>

          {/* Kanan: Ikon Keranjang + Badge Deep Teal + Tombol Keluar Deep Teal */}
          <div className="flex items-center gap-3.5 shrink-0">
            <Link
              to="/pembeli/keranjang"
              aria-label={`Keranjang (${totalItemCount} item)`}
              className="relative inline-flex h-10 w-10 items-center justify-center rounded-lg text-[#141A21] hover:bg-[#EFF1F4] transition-colors"
            >
              <ShoppingCart className="w-5 h-5" strokeWidth={1.9} />
              {totalItemCount > 0 ? (
                <span className="absolute top-0.5 right-0 inline-flex min-w-[18px] h-[18px] items-center justify-center rounded-full bg-[#004E5E] px-1 font-mono text-[10px] font-semibold leading-none text-white tabular-nums">
                  {totalItemCount}
                </span>
              ) : null}
            </Link>

            <button
              type="button"
              onClick={handleSwitchRole}
              className="rounded-lg bg-[#004E5E] hover:bg-[#003A46] px-5 py-2 text-[13px] font-semibold text-white transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#004E5E]"
            >
              Keluar
            </button>
          </div>
        </div>
      </header>

      <main className={mainClassName}>
        <Outlet />
      </main>
    </div>
  )
}
