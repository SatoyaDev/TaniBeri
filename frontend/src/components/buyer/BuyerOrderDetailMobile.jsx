import { useEffect } from 'react'
import { Check, ChevronLeft, Loader2, X } from 'lucide-react'
import {
  DELIVERY_STATUS_LABELS,
  canCancelOrder,
  formatRupiah,
  formatWeight,
  formatWitaDate,
  formatWitaDateTime,
  getOrderAllocationSummary,
} from '../../utils/formatters'
import SimulatedPaymentBar from './SimulatedPaymentBar'
import {
  formatShortProductLabel,
  getOrderTrackingSteps,
} from './buyerHelpers'

function getBillableKg(item) {
  return item?.actual_qty_kg !== null && item?.actual_qty_kg !== undefined
    ? item.actual_qty_kg
    : item?.qty_kg
}

function getReweighedShrinkageSummary(order) {
  const items = Array.isArray(order?.items) ? order.items : []
  const reweighed = items.filter(
    (item) =>
      item.actual_qty_kg !== null &&
      item.actual_qty_kg !== undefined &&
      Number(item.actual_qty_kg) < Number(item.qty_kg)
  )
  if (reweighed.length === 0) {
    return null
  }
  const orderedTotal = reweighed.reduce(
    (sum, item) => sum + Number(item.qty_kg || 0),
    0
  )
  const actualTotal = reweighed.reduce(
    (sum, item) => sum + Number(item.actual_qty_kg || 0),
    0
  )
  const shrinkageTotal = Math.max(0, orderedTotal - actualTotal)
  return `Timbang ulang: berat aktual ${formatWeight(
    actualTotal
  )} dari ${formatWeight(orderedTotal)} (susut ${formatWeight(
    shrinkageTotal
  )}). Total tagihan disesuaikan menjadi ${formatRupiah(order.total_amount)}.`
}

/**
 * Sub-layar penuh Detail Pesanan khusus mobile (< md) bertema Berry Slate.
 */
export default function BuyerOrderDetailMobile({
  order,
  confirmingOrderId = null,
  isCancelSheetOpen = false,
  onClose,
  onConfirmReceipt,
  onOpenCancelSheet,
}) {
  useEffect(() => {
    if (!order || isCancelSheetOpen) {
      return undefined
    }
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        onClose()
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [order, isCancelSheetOpen, onClose])

  if (!order) {
    return null
  }

  const items = Array.isArray(order.items) ? order.items : []
  const isWaitingNegotiation = order.delivery_status === 'MENUNGGU_NEGOSIASI'
  const isPreparing = order.delivery_status === 'SEDANG_DISIAPKAN'
  const isShipping = order.delivery_status === 'SEDANG_DIKIRIM'
  const isCancelled = order.delivery_status === 'DIBATALKAN'
  const isShippingArrived = isShipping && order.arrived_at != null
  const isOrderCancellable = canCancelOrder(order)
  const allocSummary = getOrderAllocationSummary(order)
  const allocatedPct =
    allocSummary.billableKg > 0
      ? Math.min(
          100,
          Math.round((allocSummary.allocatedKg / allocSummary.billableKg) * 100)
        )
      : 0

  const hasStickyFooter = isOrderCancellable || isShipping
  const destinationName =
    order.delivery_location_name || order.buyer_name || 'Pembeli'
  const orderTypeLabel =
    order.order_type === 'PRE_ORDER' ? 'Pre-order' : 'Reguler'
  const headerSubtitle = isCancelled
    ? `${orderTypeLabel} · ${DELIVERY_STATUS_LABELS.DIBATALKAN}`
    : isWaitingNegotiation
      ? 'Pre-order · menunggu negosiasi'
      : `${orderTypeLabel} · ${destinationName}`

  const detailSteps = getOrderTrackingSteps(order)
  const activeStepIndex = detailSteps.findIndex(
    (step) => step.key === order.delivery_status
  )

  const shrinkageSummary = isCancelled
    ? null
    : getReweighedShrinkageSummary(order)
  const recipientText = [order.recipient_name, order.recipient_phone]
    .filter(Boolean)
    .join(' · ')
  const cancellationReason =
    order.cancel_reason || order.cancellation_reason || null

  return (
    <div
      className="fixed inset-0 z-40 bg-[#EFF1F4] flex flex-col md:hidden"
      role="dialog"
      aria-modal="true"
      aria-labelledby="mobile-order-detail-title"
    >
      {/* Sticky Top Header */}
      <header className="shrink-0 border-b border-[#E2E8F0] bg-white px-4 py-3 flex items-center gap-3">
        <button
          type="button"
          onClick={onClose}
          aria-label="Kembali ke Pesanan Saya"
          className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[#E2E8F0] bg-white text-[#141A21] hover:bg-[#EFF1F4] shrink-0"
        >
          <ChevronLeft className="w-4 h-4" />
        </button>

        <div className="min-w-0 leading-tight">
          <h1
            id="mobile-order-detail-title"
            className="font-mono text-base font-bold tracking-tight text-[#141A21] truncate"
          >
            {order.order_id}
          </h1>
          <p className="mt-0.5 text-xs text-[#64748B] truncate">
            {headerSubtitle}
          </p>
        </div>
      </header>

      {/* Konten Scrollable */}
      <div
        className={[
          'flex-1 overflow-y-auto p-4 space-y-4',
          hasStickyFooter ? 'pb-28' : 'pb-8',
        ].join(' ')}
      >
        {/* Kartu 1 — Ringkasan Pesanan */}
        <section
          aria-label="Ringkasan pesanan"
          className="rounded-2xl border border-[#E2E8F0] bg-white p-4 space-y-2.5"
        >
          {isWaitingNegotiation ? (
            <>
              <div className="flex items-start justify-between gap-4 text-sm">
                <span className="text-[#64748B] shrink-0">Diajukan</span>
                <div className="text-right font-mono font-medium text-[#141A21] tabular-nums space-y-0.5">
                  {items.length > 0 ? (
                    items.map((item, idx) => (
                      <p key={`${item.product_id || 'item'}-${idx}`}>
                        {formatWeight(getBillableKg(item))}{' '}
                        {formatShortProductLabel(item)}
                      </p>
                    ))
                  ) : (
                    <p>-</p>
                  )}
                </div>
              </div>

              <div className="flex items-start justify-between gap-4 text-sm">
                <span className="text-[#64748B] shrink-0">
                  Harga katalog (acuan)
                </span>
                <div className="text-right font-mono font-medium text-[#141A21] tabular-nums space-y-0.5">
                  {items.length === 1 ? (
                    <p>{formatRupiah(items[0].price_per_kg)} / kg</p>
                  ) : items.length > 1 ? (
                    items.map((item, idx) => (
                      <p key={`price-${item.product_id || idx}`}>
                        {formatShortProductLabel(item)}:{' '}
                        {formatRupiah(item.price_per_kg)} / kg
                      </p>
                    ))
                  ) : (
                    <p>-</p>
                  )}
                </div>
              </div>

              <div className="flex items-start justify-between gap-4 text-sm">
                <span className="text-[#64748B] shrink-0">Penerima</span>
                <span className="text-right font-medium text-[#141A21] break-words">
                  {recipientText || '-'}
                </span>
              </div>

              <div className="flex items-start justify-between gap-4 text-sm">
                <span className="text-[#64748B] shrink-0">Diminta kirim</span>
                <span className="text-right font-mono font-medium text-[#141A21] tabular-nums">
                  {formatWitaDate(order.requested_delivery_date)}
                </span>
              </div>
            </>
          ) : (
            <>
              <div className="flex items-start justify-between gap-4 text-sm">
                <span className="text-[#64748B] shrink-0">Pesanan</span>
                <div className="text-right font-mono font-medium text-[#141A21] tabular-nums space-y-0.5">
                  {items.length > 0 ? (
                    items.map((item, idx) => {
                      const isReweighed =
                        item.actual_qty_kg !== null &&
                        item.actual_qty_kg !== undefined &&
                        Number(item.actual_qty_kg) < Number(item.qty_kg)
                      return (
                        <p key={`${item.product_id || 'item'}-${idx}`}>
                          {formatWeight(getBillableKg(item))}{' '}
                          {formatShortProductLabel(item)}
                          {isReweighed ? (
                            <span className="block text-[11px] font-normal text-[#64748B]">
                              dipesan {formatWeight(item.qty_kg)} (aktual{' '}
                              {formatWeight(item.actual_qty_kg)})
                            </span>
                          ) : null}
                        </p>
                      )
                    })
                  ) : (
                    <p>-</p>
                  )}
                </div>
              </div>

              <div className="flex items-start justify-between gap-4 text-sm">
                <span className="text-[#64748B] shrink-0">
                  {order.order_type === 'PRE_ORDER'
                    ? 'Harga disepakati'
                    : 'Harga'}
                </span>
                <div className="text-right font-mono font-medium text-[#141A21] tabular-nums space-y-0.5">
                  {items.length === 1 ? (
                    <p>{formatRupiah(items[0].price_per_kg)} / kg</p>
                  ) : items.length > 1 ? (
                    items.map((item, idx) => (
                      <p key={`price-${item.product_id || idx}`}>
                        {formatShortProductLabel(item)}:{' '}
                        {formatRupiah(item.price_per_kg)} / kg
                      </p>
                    ))
                  ) : (
                    <p>-</p>
                  )}
                </div>
              </div>

              <div className="flex items-start justify-between gap-4 text-sm">
                <span className="text-[#64748B] shrink-0">Penerima</span>
                <span className="text-right font-medium text-[#141A21] break-words">
                  {recipientText || '-'}
                </span>
              </div>

              <div className="flex items-start justify-between gap-4 text-sm">
                <span className="text-[#64748B] shrink-0">Tanggal kirim</span>
                <span className="text-right font-mono font-medium text-[#141A21] tabular-nums">
                  {formatWitaDate(
                    order.delivery_date || order.requested_delivery_date
                  )}
                </span>
              </div>

              <div className="pt-2 border-t border-[#F1F5F9] flex items-center justify-between gap-4 text-sm">
                <span className="font-bold text-[#141A21] shrink-0">Total</span>
                <span className="text-right font-mono text-base font-bold text-[#141A21] tabular-nums">
                  {formatRupiah(order.total_amount)}
                </span>
              </div>

              {shrinkageSummary ? (
                <p className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-xs leading-relaxed text-[#44474B]">
                  {shrinkageSummary}
                </p>
              ) : null}

              {allocSummary.isPartialPreOrder ? (
                <div className="space-y-2 pt-1">
                  <div className="grid grid-cols-2 gap-2">
                    <div className="rounded-xl bg-[#E0F4F8] px-3 py-2">
                      <p className="text-[11px] font-semibold text-[#004E5E]">
                        Sudah tersedia
                      </p>
                      <p className="font-mono text-sm font-bold text-[#141A21] tabular-nums">
                        {formatWeight(allocSummary.allocatedKg)}
                      </p>
                    </div>
                    <div className="rounded-xl bg-[#FEF3C7] px-3 py-2">
                      <p className="text-[11px] font-semibold text-[#92400E]">
                        Menunggu stok
                      </p>
                      <p className="font-mono text-sm font-bold text-[#141A21] tabular-nums">
                        {formatWeight(allocSummary.waitingBackfillKg)}
                      </p>
                    </div>
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-[#FDE68A]/75 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[#004E5E]"
                      style={{ width: `${allocatedPct}%` }}
                    />
                  </div>
                  <p className="text-[11px] leading-relaxed text-[#44474B]">
                    Dari {formatWeight(allocSummary.billableKg)} yang dipesan.
                    Sisanya diisi otomatis saat stok baru tersedia.
                  </p>
                </div>
              ) : null}
            </>
          )}
        </section>

        {/* Kartu 2 — Status pesanan */}
        <section
          aria-label="Status pesanan"
          className="rounded-2xl border border-[#E2E8F0] bg-white p-4 space-y-3"
        >
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-[#141A21]">Status pesanan</h2>
            {isCancelled ? (
              <span className="inline-flex items-center rounded-full bg-[#FDF2F4] px-2.5 py-0.5 text-[11px] font-semibold text-[#AE2D3F]">
                {DELIVERY_STATUS_LABELS.DIBATALKAN}
              </span>
            ) : null}
          </div>

          <ol className="space-y-3">
            {detailSteps.map((step, index) => {
              const isDoneOrActive =
                step.done || (activeStepIndex >= 0 && index <= activeStepIndex)
              const isCurrent =
                index === activeStepIndex ||
                (isCancelled && step.isCancelled)

              return (
                <li
                  key={`${step.key}-${index}`}
                  className="flex items-center gap-3"
                >
                  {step.isCancelled ? (
                    <span
                      aria-hidden="true"
                      className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-[#AE2D3F] text-white shrink-0"
                    >
                      <X className="w-3.5 h-3.5" strokeWidth={2.6} />
                    </span>
                  ) : isDoneOrActive ? (
                    <span
                      aria-hidden="true"
                      className={[
                        'inline-flex h-7 w-7 items-center justify-center rounded-full text-white shrink-0',
                        isCurrent ? 'bg-[#004E5E]' : 'bg-[#1D3B45]',
                      ].join(' ')}
                    >
                      <Check className="w-3.5 h-3.5" strokeWidth={2.6} />
                    </span>
                  ) : (
                    <span
                      aria-hidden="true"
                      className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-[#F1F5F9] font-mono text-xs font-semibold text-[#64748B] shrink-0"
                    >
                      {index + 1}
                    </span>
                  )}

                  <div className="flex items-center gap-2 flex-wrap min-w-0">
                    <span
                      className={[
                        'text-sm',
                        step.isCancelled
                          ? 'font-semibold text-[#AE2D3F]'
                          : isCurrent
                            ? 'font-bold text-[#141A21]'
                            : isDoneOrActive
                              ? 'font-medium text-[#141A21]'
                              : 'font-normal text-[#64748B]',
                      ].join(' ')}
                    >
                      {step.isCancelled
                        ? DELIVERY_STATUS_LABELS.DIBATALKAN
                        : step.shortLabel}
                    </span>
                    {step.time ? (
                      <span className="font-mono text-[11px] text-[#64748B] tabular-nums">
                        {step.time}
                      </span>
                    ) : null}
                    {isCurrent && !isCancelled ? (
                      <span className="inline-flex items-center rounded-full bg-[#E0F4F8] px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-[#004E5E]">
                        SAAT INI
                      </span>
                    ) : null}
                  </div>
                </li>
              )
            })}
          </ol>

          {isCancelled ? (
            <div className="rounded-xl bg-[#FDF2F4] border border-[#AE2D3F]/20 px-3.5 py-2.5 space-y-1 text-xs text-[#44474B]">
              <p className="font-semibold text-[#AE2D3F]">
                {DELIVERY_STATUS_LABELS.DIBATALKAN}
              </p>
              {order.cancelled_at ? (
                <p className="font-mono text-[11px]">
                  Dibatalkan pada: {formatWitaDateTime(order.cancelled_at)}
                </p>
              ) : null}
              {cancellationReason ? (
                <p>Alasan: {cancellationReason}</p>
              ) : null}
              <p>Pengembalian dana diurus di luar sistem.</p>
            </div>
          ) : null}

          {isOrderCancellable ? (
            <p className="pt-0.5 text-xs leading-relaxed text-[#64748B]">
              Pesanan dapat dibatalkan selama belum berstatus Siap Dikirim dan
              belum masuk rencana pengiriman.
            </p>
          ) : isPreparing && order.trip_recommendation_id ? (
            <div className="rounded-xl bg-[#F1F5F9] px-3.5 py-2.5 text-xs leading-relaxed text-[#44474B]">
              Tidak bisa dibatalkan: pesanan sudah masuk rencana pengiriman (
              <span className="font-mono">{order.trip_recommendation_id}</span>
              ).
            </div>
          ) : null}

          {isWaitingNegotiation ? (
            <p className="pt-0.5 text-xs leading-relaxed text-[#64748B]">
              Harga final ditentukan setelah negosiasi dengan pengelola.
            </p>
          ) : null}
        </section>

        {/* Kartu/Banner 3 — Info Kontekstual */}
        {isWaitingNegotiation ? (
          <section className="rounded-2xl border border-[#E2E8F0] bg-white p-4 space-y-2">
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center rounded-md bg-[#E0F4F8] px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-[#004E5E] shrink-0">
                INFO
              </span>
              <h3 className="text-sm font-bold text-[#141A21]">
                Negosiasi oleh pengelola
              </h3>
            </div>
            <p className="text-xs leading-relaxed text-[#44474B]">
              Pengelola hub akan menghubungi Anda lewat WhatsApp di nomor{' '}
              <span className="font-mono">{order.recipient_phone || '-'}</span>{' '}
              untuk menyepakati harga dan jadwal. Pastikan nomor Anda aktif.
            </p>
          </section>
        ) : null}

        {isShipping ? (
          <div className="rounded-2xl border border-[#E2E8F0] bg-white p-4 flex items-start gap-3">
            <span className="inline-flex items-center rounded-md bg-[#E0F4F8] px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-[#004E5E] shrink-0 mt-0.5">
              DIKIRIM
            </span>
            <p className="text-xs leading-relaxed text-[#44474B]">
              {isShippingArrived
                ? 'Pesanan telah tiba. Tekan "Konfirmasi Diterima" setelah Anda menerima barang.'
                : 'Pesanan sedang dalam perjalanan. Tombol "Konfirmasi Diterima" aktif setelah pesanan tiba di lokasi Anda.'}
            </p>
          </div>
        ) : null}

        {/* Kartu Simulasi Pembayaran */}
        <SimulatedPaymentBar compact />
      </div>

      {/* Sticky Bottom CTA — hanya tampil pada status beraksi */}
      {hasStickyFooter ? (
        <div className="fixed bottom-0 inset-x-0 z-50 border-t border-[#E2E8F0] bg-white p-4 md:hidden">
          {isOrderCancellable ? (
            <button
              type="button"
              onClick={() => onOpenCancelSheet(order)}
              className="w-full rounded-xl border border-[#AE2D3F] bg-white hover:bg-[#FDF2F4] py-3 text-sm font-semibold text-[#AE2D3F] transition-colors"
            >
              Batalkan Pesanan
            </button>
          ) : (
            <button
              type="button"
              disabled={
                !isShippingArrived || confirmingOrderId === order.order_id
              }
              onClick={() => onConfirmReceipt(order.order_id)}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#AE2D3F] hover:bg-[#932333] py-3 text-sm font-semibold text-white transition-colors disabled:opacity-50"
            >
              {confirmingOrderId === order.order_id ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : null}
              <span>Konfirmasi Diterima</span>
            </button>
          )}
        </div>
      ) : null}
    </div>
  )
}
