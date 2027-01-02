import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
} from 'react'

const SuccessToastContext = createContext(null)

/**
 * Provider global untuk kartu konfirmasi sukses di tengah layar (level App).
 * Tidak menutup otomatis agar teks selalu terbaca; pengguna menutup lewat tombol
 * "Oke"/"Tutup", klik backdrop, atau tombol Escape.
 */
export function SuccessToastProvider({ children }) {
  const [queue, setQueue] = useState([])
  const seqRef = useRef(1)

  const activeFeedback = queue[0] || null

  const dismissSuccessToast = useCallback((id) => {
    setQueue((prev) => {
      if (prev.length === 0) {
        return prev
      }
      const target =
        id !== undefined && id !== null
          ? prev.find((item) => item.id === id)
          : prev[0]

      if (typeof target?.onDismiss === 'function') {
        target.onDismiss()
      }

      if (id !== undefined && id !== null) {
        return prev.filter((item) => item.id !== id)
      }
      return prev.slice(1)
    })
  }, [])

  const showSuccessToast = useCallback((input, fallbackDescription = '') => {
    const normalized =
      typeof input === 'string'
        ? {
            title: input,
            description: fallbackDescription,
          }
        : input || {}

    const title = String(normalized.title || '').trim()
    const description = String(normalized.description || '').trim()
    const details = Array.isArray(normalized.details)
      ? normalized.details.filter(
          (row) => row && (row.label || row.value !== undefined)
        )
      : []
    const action = normalized.action || null
    const dismissLabel =
      String(normalized.dismissLabel || '').trim() ||
      (action ? 'Tutup' : 'Oke')
    const onDismiss =
      typeof normalized.onDismiss === 'function' ? normalized.onDismiss : null

    if (!title && !description) {
      return null
    }

    const id = seqRef.current++
    setQueue((prev) => [
      ...prev,
      {
        id,
        title,
        description,
        details,
        action,
        dismissLabel,
        onDismiss,
      },
    ])

    return id
  }, [])

  const value = useMemo(
    () => ({
      successToasts: queue,
      activeFeedback,
      showSuccessToast,
      dismissSuccessToast,
    }),
    [queue, activeFeedback, showSuccessToast, dismissSuccessToast]
  )

  return (
    <SuccessToastContext.Provider value={value}>
      {children}
    </SuccessToastContext.Provider>
  )
}

// eslint-disable-next-line react-refresh/only-export-components
export function useSuccessToast() {
  const ctx = useContext(SuccessToastContext)
  if (!ctx) {
    throw new Error(
      'useSuccessToast harus digunakan di dalam SuccessToastProvider.'
    )
  }
  return ctx
}
