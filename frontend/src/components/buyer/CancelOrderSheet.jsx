import { useEffect, useState } from 'react'
import { Loader2 } from 'lucide-react'
import { formatShortOrderId, formatWeight } from '../../utils/formatters'
import { formatCatalogDisplayTitle } from './buyerHelpers'

const MAX_CANCEL_REASON_LENGTH = 500

function buildCompactItemsLabel(order) {
  const items = Array.isArray(order?.items) ? order.items : []
  if (items.length === 0) {
    return 'Pesanan ini'
  }
  return items
    .map((item) => {
      const billableKg =
        item.actual_qty_kg !== null && item.actual_qty_kg !== undefined
          ? item.actual_qty_kg
          : item.qty_kg
      const title = formatCatalogDisplayTitle(item).replace(/^Stroberi\s+/i, '')
      return `${title} · ${formatWeight(billableKg)}`
    })
    .join(', ')
}

/**
 * Modal Batalkan Pesanan bertema Berry Slate:
 * - Mobile (< md): modal terpusat rounded-[12px] p-[20px] sesuai Figma 2296:3174
 * - Tablet & Desktop (>= md): modal putih terpusat max-w-lg sesuai desain Figma
 */
export default function CancelOrderSheet({
  order,
  loading = false,
  onConfirm,
  onClose,
}) {
  const [reason, setReason] = useState('')

  useEffect(() => {
    if (!order) {
      return undefined
    }
    const handleKeyDown = (event) => {
      if (event.key === 'Escape' && !loading) {
        onClose()
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [order, loading, onClose])

  if (!order) {
    return null
  }

  const itemsLabel = buildCompactItemsLabel(order)

  const handleSubmit = (event) => {
    event.preventDefault()
    if (loading) {
      return
    }
    const trimmed = reason.trim().slice(0, MAX_CANCEL_REASON_LENGTH)
    onConfirm(order, trimmed)
  }

  return (
    <>
      {/* Modal Terpusat Mobile (< md) sesuai Figma 2296:3174 */}
      <div
        className="fixed inset-0 z-50 flex items-center justify-center bg-[#121721]/50 p-4 md:hidden"
        onClick={() => {
          if (!loading) {
            onClose()
          }
        }}
        role="dialog"
        aria-modal="true"
        aria-labelledby="cancel-order-sheet-title"
      >
        <div
          className="w-full max-w-[358px] max-h-[90vh] overflow-y-auto rounded-[12px] bg-white p-5 shadow-2xl"
          onClick={(event) => event.stopPropagation()}
        >
          <form onSubmit={handleSubmit} className="space-y-[14px]">
            <div className="space-y-2.5">
              <h2
                id="cancel-order-sheet-title"
                className="text-[18px] font-semibold leading-snug text-[#141A21]"
              >
                Batalkan pesanan {formatShortOrderId(order.order_id)}?
              </h2>
              <p className="text-[13px] leading-snug text-[#44474B]">
                {itemsLabel}. Pesanan yang sudah dibatalkan tidak bisa
                diaktifkan lagi.
              </p>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="cancel-order-reason-input"
                  className="block text-[12px] font-medium text-[#141A21]"
                >
                  Alasan (opsional, maks. {MAX_CANCEL_REASON_LENGTH} karakter)
                </label>
                <span className="font-mono text-[11px] text-[#64748B] tabular-nums">
                  {reason.length}/{MAX_CANCEL_REASON_LENGTH}
                </span>
              </div>
              <textarea
                id="cancel-order-reason-input"
                rows={3}
                maxLength={MAX_CANCEL_REASON_LENGTH}
                value={reason}
                onChange={(event) => setReason(event.target.value)}
                disabled={loading}
                placeholder="Contoh: acara ditunda."
                className="w-full min-h-[76px] rounded-[8px] border border-[#D8DCE2] bg-white px-3 py-2.5 text-[13px] text-[#141A21] placeholder:text-[#44474B]/70 focus:outline-none focus:border-[#004E5E] disabled:opacity-50 resize-none"
              />
            </div>

            <div className="rounded-[8px] bg-[#FFF5DB] px-3 py-2.5 text-[12px] leading-snug font-medium text-[#8C5705]">
              Sistem tidak mengembalikan uang. Pengembalian dana diurus di luar
              sistem.
            </div>

            <div className="space-y-2">
              <button
                type="submit"
                disabled={loading}
                className="w-full h-[44px] inline-flex items-center justify-center gap-2 rounded-[8px] bg-[#AE2D3F] hover:bg-[#932333] px-4 text-[13px] font-semibold text-white transition-colors disabled:opacity-55"
              >
                {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
                <span>{loading ? 'Membatalkan...' : 'Batalkan Pesanan'}</span>
              </button>
              <button
                type="button"
                disabled={loading}
                onClick={onClose}
                className="w-full h-[44px] inline-flex items-center justify-center rounded-[8px] border border-[#D8DCE2] bg-white hover:bg-[#F8FAFC] px-4 text-[13px] font-semibold text-[#141A21] transition-colors disabled:opacity-55"
              >
                Kembali
              </button>
            </div>
          </form>
        </div>
      </div>

      {/* Modal Terpusat Tablet & Desktop (>= md) */}
      <div
        className="hidden md:flex fixed inset-0 z-50 items-center justify-center bg-[#121721]/50 lg:bg-[#0F172A]/50 lg:backdrop-blur-[1px] p-4"
        onClick={() => {
          if (!loading) {
            onClose()
          }
        }}
        role="dialog"
        aria-modal="true"
        aria-labelledby="cancel-order-modal-title"
      >
        <div
          className="w-full max-w-[540px] lg:max-w-lg rounded-[12px] lg:rounded-2xl lg:border lg:border-[#E2E8F0] bg-white px-8 py-7 lg:p-7 shadow-2xl"
          onClick={(event) => event.stopPropagation()}
        >
          <form onSubmit={handleSubmit} className="space-y-[14px] lg:space-y-5">
            <div className="space-y-2">
              <h2
                id="cancel-order-modal-title"
                className="font-sans lg:font-display text-[18px] lg:text-[26px] font-semibold lg:font-bold leading-snug lg:leading-tight text-[#141A21]"
              >
                Batalkan pesanan{' '}
                <span className="lg:font-mono lg:text-[22px]">
                  {order.order_id}
                </span>
                ?
              </h2>
              <p className="text-[13px] lg:text-sm leading-relaxed text-[#44474B]">
                {itemsLabel}. Pesanan yang sudah dibatalkan tidak bisa
                diaktifkan lagi.
              </p>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="cancel-order-reason-desktop"
                  className="block text-xs font-medium lg:font-semibold text-[#141A21]"
                >
                  Alasan (opsional, maks. {MAX_CANCEL_REASON_LENGTH} karakter)
                </label>
                <span className="font-mono text-[11px] text-[#64748B] tabular-nums">
                  {reason.length}/{MAX_CANCEL_REASON_LENGTH}
                </span>
              </div>
              <textarea
                id="cancel-order-reason-desktop"
                rows={3}
                maxLength={MAX_CANCEL_REASON_LENGTH}
                value={reason}
                onChange={(event) => setReason(event.target.value)}
                disabled={loading}
                placeholder="Contoh: acara ditunda."
                className="w-full min-h-[76px] lg:min-h-0 rounded-[8px] lg:rounded-xl border border-[#D8DCE2] bg-white px-3 py-2.5 lg:px-3.5 text-[13px] lg:text-sm text-[#141A21] placeholder:text-[#44474B]/70 lg:placeholder:text-[#94A3B8] focus:outline-none focus:border-[#004E5E] disabled:opacity-50 resize-none"
              />
            </div>

            <div className="rounded-[8px] lg:rounded-xl bg-[#FFF5DB] lg:bg-[#FEF3C7] px-3 py-2.5 lg:px-4 lg:py-3 text-[12px] lg:text-sm font-medium text-[#8C5705] lg:text-[#92400E]">
              Sistem tidak mengembalikan uang. Pengembalian dana diurus di luar
              sistem.
            </div>

            <div className="flex items-center justify-end gap-2 lg:gap-3 pt-0 lg:pt-1">
              <button
                type="button"
                disabled={loading}
                onClick={onClose}
                className="inline-flex items-center justify-center h-[40px] lg:h-auto rounded-[8px] lg:rounded-xl border border-[#D8DCE2] bg-white hover:bg-[#F8FAFC] px-4 lg:px-5 lg:py-2.5 text-[12px] lg:text-sm font-semibold text-[#141A21] transition-colors disabled:opacity-55"
              >
                Kembali
              </button>
              <button
                type="submit"
                disabled={loading}
                className="inline-flex items-center justify-center gap-2 h-[40px] lg:h-auto rounded-[8px] lg:rounded-xl bg-[#AE2D3F] hover:bg-[#932333] px-4 lg:px-5 lg:py-2.5 text-[12px] lg:text-sm font-semibold text-white transition-colors disabled:opacity-55"
              >
                {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
                <span>{loading ? 'Membatalkan...' : 'Batalkan Pesanan'}</span>
              </button>
            </div>
          </form>
        </div>
      </div>
    </>
  )
}
