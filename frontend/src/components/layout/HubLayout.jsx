import { useMemo, useState } from 'react'
import { Outlet, useLocation } from 'react-router-dom'
import { useRoleHistory } from '../../hooks/useRoleHistory'
import RoleBackButton from '../ui/RoleBackButton'
import DemoControlModal from './DemoControlModal'
import HubNavbar from './HubNavbar'

export default function HubLayout() {
  const location = useLocation()
  const { canGoBack, goBack } = useRoleHistory('/hub')
  const [hideRoleBackButton, setHideRoleBackButton] = useState(false)

  const outletContext = useMemo(
    () => ({ setHideRoleBackButton }),
    [setHideRoleBackButton]
  )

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

  const showRoleBackButton = canGoBack && !hideRoleBackButton

  return (
    <div className="min-h-screen bg-[var(--bg-page)] text-[var(--text-primary)] flex flex-col">
      <HubNavbar />
      <main className={mainClassName}>
        {showRoleBackButton ? (
          isBerandaRoute ? (
            <div className="w-full px-4 pt-3 md:px-0 md:pt-0 md:bg-white md:border-b md:border-[#D8DCE2]">
              <div className="md:mx-auto md:max-w-[1240px] md:px-4 md:py-2.5 lg:px-6">
                <RoleBackButton canGoBack={showRoleBackButton} onBack={goBack} />
              </div>
            </div>
          ) : (
            <div className="mb-2.5 md:mb-3">
              <RoleBackButton canGoBack={showRoleBackButton} onBack={goBack} />
            </div>
          )
        ) : null}
        <Outlet context={outletContext} />
      </main>
      <DemoControlModal />
    </div>
  )
}
