import { useCallback, useState } from 'react'
import { useLocation, useNavigate, useNavigationType } from 'react-router-dom'

const MAX_HISTORY_ENTRIES = 20

function normalizePathname(pathname) {
  if (!pathname) {
    return '/'
  }
  if (pathname.length > 1 && pathname.endsWith('/')) {
    return pathname.slice(0, -1)
  }
  return pathname
}

function buildRouteKey(pathname, search) {
  const normPath = normalizePathname(pathname)
  if (normPath === '/pembeli/checkout') {
    const params = new URLSearchParams(search || '')
    const mode =
      String(params.get('mode') || '').toUpperCase() === 'PRE_ORDER'
        ? 'PRE_ORDER'
        : 'REGULER'
    return `${normPath}#${mode}`
  }
  return normPath
}

function buildEntry(pathname, search) {
  const normPath = normalizePathname(pathname)
  return {
    key: buildRouteKey(normPath, search),
    url: `${normPath}${search || ''}`,
    pathname: normPath,
  }
}

function isWithinRoleScope(pathname, rolePrefix) {
  if (!rolePrefix) {
    return true
  }
  const normPrefix = normalizePathname(rolePrefix)
  return pathname === normPrefix || pathname.startsWith(`${normPrefix}/`)
}

/**
 * Riwayat navigasi internal yang terisolasi per peran (`HubLayout` / `BuyerLayout`).
 * - Menyimpan stack maks 20 entri dalam peran aktif (direset saat layout unmount / keluar peran).
 * - Mengabaikan navigasi ke rute sama & perubahan query string di halaman sama
 *   (kecuali perpindahan mode REGULER <-> PRE_ORDER pada BuyerCheckoutPage).
 * - Anti-loop A <-> B: tombol Kembali melakukan pop rute terakhir sebelum menavigasi.
 * - Sinkron dengan tombol Back bawaan browser (`useNavigationType() === 'POP'`).
 */
export function useRoleHistory(rolePrefix) {
  const location = useLocation()
  const navigate = useNavigate()
  const navigationType = useNavigationType()

  const nextEntry = buildEntry(location.pathname, location.search)

  const [historyState, setHistoryState] = useState(() => ({
    current: nextEntry,
    stack: [],
    pendingPopKey: null,
  }))

  // Sinkronisasi state riwayat saat lokasi berubah (tanpa setState di dalam useEffect)
  if (
    nextEntry.key !== historyState.current.key ||
    nextEntry.url !== historyState.current.url
  ) {
    if (nextEntry.key === historyState.current.key) {
      // Perubahan query string di halaman yang sama: perbarui URL aktif tanpa mendorong entri baru
      setHistoryState((prev) => ({
        ...prev,
        current: nextEntry,
      }))
    } else if (
      historyState.pendingPopKey &&
      nextEntry.key === historyState.pendingPopKey
    ) {
      // Selesai menavigasi hasil klik tombol Kembali: pop puncak stack agar anti-loop
      setHistoryState((prev) => ({
        current: nextEntry,
        stack: prev.stack.slice(0, -1),
        pendingPopKey: null,
      }))
    } else if (navigationType === 'REPLACE') {
      // Redirect / replace: ganti entri aktif tanpa mendorong URL sementara
      setHistoryState((prev) => ({
        current: nextEntry,
        stack: prev.stack,
        pendingPopKey: null,
      }))
    } else if (
      navigationType === 'POP' &&
      historyState.stack.length > 0 &&
      historyState.stack[historyState.stack.length - 1].key === nextEntry.key
    ) {
      // Tombol Back bawaan browser menuju puncak stack internal: ikut pop agar sinkron
      setHistoryState((prev) => ({
        current: nextEntry,
        stack: prev.stack.slice(0, -1),
        pendingPopKey: null,
      }))
    } else {
      // Navigasi maju normal antar halaman dalam peran
      setHistoryState((prev) => {
        const shouldPushPrev =
          isWithinRoleScope(prev.current.pathname, rolePrefix) &&
          prev.stack[prev.stack.length - 1]?.key !== prev.current.key
        const nextStack = shouldPushPrev
          ? [...prev.stack, prev.current].slice(-MAX_HISTORY_ENTRIES)
          : prev.stack
        return {
          current: nextEntry,
          stack: nextStack,
          pendingPopKey: null,
        }
      })
    }
  }

  const canGoBack = historyState.stack.length > 0

  const goBack = useCallback(() => {
    if (historyState.stack.length === 0) {
      return
    }
    const target = historyState.stack[historyState.stack.length - 1]
    if (!target || !isWithinRoleScope(target.pathname, rolePrefix)) {
      return
    }
    setHistoryState((prev) => ({
      ...prev,
      pendingPopKey: target.key,
    }))
    navigate(target.url)
  }, [historyState.stack, navigate, rolePrefix])

  return {
    canGoBack,
    goBack,
  }
}
