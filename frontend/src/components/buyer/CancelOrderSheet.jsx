import { useEffect, useState } from 'react'
import { Loader2 } from 'lucide-react'
import { formatWeight } from '../../utils/formatters'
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
 * Modal / Bottom Sheet Batalkan Pesanan bertema Berry Slate:
 * - Mobile (< md): bottom sheet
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
      {/* Bottom Sheet Mobile (< md) */}
      <div
        className="fixed inset-0 z-50 flex items-end bg-[#0F172A]/50 backdrop-blur-[1px] md:hidden"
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
          className="w-full max-h-[90vh] overflow-y-auto rounded-t-3xl bg-white px-5 pt-3 pb-6 shadow-2xl"
          onClick={(event) => event.stopPropagation()}
        >
          <div
            aria-hidden="true"
            className="mx-auto mb-4 h-1 w-10 rounded-full bg-[#CBD5E1]"
          />

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <h2
                id="cancel-order-sheet-title"
                className="font-display text-2xl font-bold tracking-tight text-[#141A21] leading-snug"
              >
                Batalkan pesanan{' '}
                <span className="font-mono">{order.order_id}</span>?
              </h2>
              <p className="text-sm leading-relaxed text-[#44474B]">
                {itemsLabel}. Pesanan yang sudah dibatalkan tidak bisa
                diaktifkan lagi.
              </p>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="cancel-order-reason-input"
                  className="block text-xs font-semibold text-[#141A21]"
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
                className="w-full rounded-xl border border-[#D8DCE2] bg-white px-3.5 py-2.5 text-sm text-[#141A21] placeholder:text-[#94A3B8] focus:outline-none focus:border-[#004E5E] disabled:opacity-50 resize-none"
              />
            </div>

            <div className="rounded-xl bg-[#FEF3C7] px-4 py-3 text-xs leading-relaxed font-medium text-[#92400E]">
              Sistem tidak mengembalikan uang. Pengembalian dana diurus di luar
              sistem.
            </div>

            <div className="space-y-2.5 pt-1">
              <button
                type="submit"
                disabled={loading}
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#AE2D3F] hover:bg-[#932333] py-3 text-sm font-semibold text-white transition-colors disabled:opacity-55"
              >
                {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
                <span>Batalkan Pesanan</span>
              </button>
              <button
                type="button"
                disabled={loading}
                onClick={onClose}
                className="w-full inline-flex items-center justify-center rounded-xl border border-[#D8DCE2] bg-white hover:bg-[#F8FAFC] py-3 text-sm font-semibold text-[#141A21] transition-colors disabled:opacity-55"
              >
                Kembali
              </button>
            </div>
          </form>
        </div>
      </div>

      {/* Modal Terpusat Tablet & Desktop (>= md) */}
      <div
        className="hidden md:flex fixed inset-0 z-50 items-center justify-center bg-[#0F172A]/50 backdrop-blur-[1px] p-4"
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
          className="w-full max-w-lg rounded-2xl border border-[#E2E8F0] bg-white p-7 shadow-2xl"
          onClick={(event) => event.stopPropagation()}
        >
          <form onSubmit={handleSubmit} className="space-y-5">
            <div className="space-y-2">
              <h2
                id="cancel-order-modal-title"
                className="font-display text-[26px] font-bold leading-tight text-[#141A21]"
              >
                Batalkan pesanan{' '}
                <span className="font-mono text-[22px]">{order.order_id}</span>?
              </h2>
              <p className="text-sm leading-relaxed text-[#44474B]">
                {itemsLabel}. Pesanan yang sudah dibatalkan tidak bisa
                diaktifkan lagi.
              </p>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="cancel-order-reason-desktop"
                  className="block text-xs font-semibold text-[#141A21]"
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
                className="w-full rounded-xl border border-[#D8DCE2] bg-white px-3.5 py-2.5 text-sm text-[#141A21] placeholder:text-[#94A3B8] focus:outline-none focus:border-[#004E5E] disabled:opacity-50 resize-none"
              />
            </div>

            <div className="rounded-xl bg-[#FEF3C7] px-4 py-3 text-sm font-medium text-[#92400E]">
              Sistem tidak mengembalikan uang. Pengembalian dana diurus di luar
              sistem.
            </div>

            <div className="flex items-center justify-end gap-3 pt-1">
              <button
                type="button"
                disabled={loading}
                onClick={onClose}
                className="inline-flex items-center justify-center rounded-xl border border-[#D8DCE2] bg-white hover:bg-[#F8FAFC] px-5 py-2.5 text-sm font-semibold text-[#141A21] transition-colors disabled:opacity-55"
              >
                Kembali
              </button>
              <button
                type="submit"
                disabled={loading}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#AE2D3F] hover:bg-[#932333] px-5 py-2.5 text-sm font-semibold text-white transition-colors disabled:opacity-55"
              >
                {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
                <span>Batalkan Pesanan</span>
              </button>
            </div>
          </form>
        </div>
      </div>
    </>
  )
}
