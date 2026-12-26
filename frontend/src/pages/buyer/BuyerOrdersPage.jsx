import { Fragment, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Check, Loader2, X } from 'lucide-react'
import { useAppData } from '../../context/AppDataContext'
import { useCart } from '../../context/CartContext'
import {
  cancelOrder,
  confirmOrderReceipt,
  getOrders,
  resetDemo,
} from '../../services/api'
import {
  DELIVERY_STATUS_LABELS,
  canCancelOrder,
  formatRupiah,
  formatWeight,
  formatWitaDateTime,
  formatWitaTime,
  getOrderAllocationSummary,
} from '../../utils/formatters'
import BuyerOrderDetailMobile from '../../components/buyer/BuyerOrderDetailMobile'
import CancelOrderSheet from '../../components/buyer/CancelOrderSheet'
import {
  copyTextToClipboard,
  formatShortDayMonth,
  formatShortProductLabel,
  getOrderTrackingSteps,
} from '../../components/buyer/buyerHelpers'

function formatOrderTypeLabel(orderType) {
  return orderType === 'PRE_ORDER' ? 'Pre-order' : 'Reguler'
}

function buildOrderSubtitle(order) {
  const buyerLabel =
    order.buyer_name || order.delivery_location_name || 'Pembeli'

  const items = Array.isArray(order.items) ? order.items : []
  let itemsText = '-'
  if (items.length === 1) {
    const it = items[0]
    const isReweighed =
      it.actual_qty_kg !== null &&
      it.actual_qty_kg !== undefined &&
      Number(it.actual_qty_kg) < Number(it.qty_kg)
    const qtyFragment = isReweighed
      ? `${formatWeight(it.qty_kg)} ${formatShortProductLabel(it)} (aktual ${formatWeight(it.actual_qty_kg)})`
      : `${formatWeight(it.qty_kg)} ${formatShortProductLabel(it)}`

    const showUnitPrice =
      order.order_type === 'PRE_ORDER' &&
      order.delivery_status !== 'MENUNGGU_NEGOSIASI' &&
      order.delivery_status !== 'DIBATALKAN'

    itemsText = showUnitPrice
      ? `${qtyFragment} · ${formatRupiah(it.price_per_kg)} / kg`
      : qtyFragment
  } else if (items.length > 1) {
    const joined = items
      .map((it) => {
        const billableKg =
          it.actual_qty_kg !== null && it.actual_qty_kg !== undefined
            ? it.actual_qty_kg
            : it.qty_kg
        return `${formatWeight(billableKg)} ${formatShortProductLabel(it)}`
      })
      .join(', ')
    itemsText = `${joined} · ${formatRupiah(order.total_amount)}`
  }

  let dateFragment
  if (order.delivery_status === 'DIBATALKAN') {
    dateFragment = order.requested_delivery_date
      ? `diminta kirim ${formatShortDayMonth(order.requested_delivery_date)}`
      : order.cancelled_at
        ? `dibatalkan ${formatShortDayMonth(order.cancelled_at)}`
        : 'dibatalkan'
  } else if (order.delivery_status === 'SELESAI' && order.received_at) {
    dateFragment = `diterima ${formatShortDayMonth(order.received_at)}`
  } else if (
    order.delivery_status === 'MENUNGGU_NEGOSIASI' ||
    !order.delivery_date
  ) {
    dateFragment = `diminta kirim ${formatShortDayMonth(
      order.requested_delivery_date
    )}`
  } else {
    dateFragment = `kirim ${formatShortDayMonth(order.delivery_date)}`
  }

  return `${buyerLabel} · ${itemsText} · ${dateFragment}`
}

function getShrinkageAdjustmentNote(order) {
  const items = Array.isArray(order.items) ? order.items : []
  const reweighedItems = items.filter(
    (it) =>
      it.actual_qty_kg !== null &&
      it.actual_qty_kg !== undefined &&
      Number(it.actual_qty_kg) < Number(it.qty_kg)
  )
  if (reweighedItems.length === 0) {
    return null
  }
  const orderedTotal = reweighedItems.reduce(
    (sum, it) => sum + Number(it.qty_kg || 0),
    0
  )
  const actualTotal = reweighedItems.reduce(
    (sum, it) => sum + Number(it.actual_qty_kg || 0),
    0
  )
  return `Penyesuaian timbang ulang: berat aktual ${formatWeight(
    actualTotal
  )} dari ${formatWeight(orderedTotal)} · Total disesuaikan menjadi ${formatRupiah(
    order.total_amount
  )}.`
}

function formatCancelledFooterLine(order) {
  const cancelReason = order.cancel_reason || order.cancellation_reason || null
  const parts = []
  if (order.cancelled_at) {
    const shortDate = formatShortDayMonth(order.cancelled_at)
    const timeText = formatWitaTime(order.cancelled_at).replace(/\s*WITA$/i, '')
    parts.push(`Dibatalkan ${shortDate}, ${timeText}`)
  } else {
    parts.push('Pesanan dibatalkan')
  }
  if (cancelReason) {
    parts.push(`Alasan: ${cancelReason}`)
  }
  return `${parts.join(' · ')}. Pengembalian dana diurus di luar sistem.`
}

const MOBILE_STATUS_PILL_LABELS = {
  MENUNGGU_NEGOSIASI: 'Menunggu Negosiasi',
  SEDANG_DISIAPKAN: 'Disiapkan',
  SIAP_DIKIRIM: 'Siap Dikirim',
  SEDANG_DIKIRIM: 'Dikirim',
  SELESAI: 'Selesai',
  DIBATALKAN: 'Dibatalkan',
}

function getMobileOrderCompactItems(order) {
  const items = Array.isArray(order?.items) ? order.items : []
  if (items.length === 0) {
    return '-'
  }
  return items
    .map((it) => {
      const billableKg =
        it.actual_qty_kg !== null && it.actual_qty_kg !== undefined
          ? it.actual_qty_kg
          : it.qty_kg
      return `${formatWeight(billableKg)} ${formatShortProductLabel(it)}`
    })
    .join(', ')
}

function buildMobileOrderSummary(order) {
  const items = Array.isArray(order?.items) ? order.items : []
  const compactItems = getMobileOrderCompactItems(order)
  const destinationName =
    order.delivery_location_name || order.buyer_name || 'Pembeli'

  if (order.delivery_status === 'SEDANG_DIKIRIM') {
    const pricePart =
      items.length === 1
        ? `${formatRupiah(items[0].price_per_kg)} / kg`
        : formatRupiah(order.total_amount)
    return `${destinationName} · ${compactItems} · ${pricePart}`
  }

  if (order.delivery_status === 'MENUNGGU_NEGOSIASI') {
    return `${compactItems} · diminta kirim ${formatShortDayMonth(
      order.requested_delivery_date
    )}`
  }

  if (
    order.delivery_status === 'SEDANG_DISIAPKAN' ||
    order.delivery_status === 'SIAP_DIKIRIM'
  ) {
    return `${compactItems} · kirim ${formatShortDayMonth(
      order.delivery_date || order.requested_delivery_date
    )}`
  }

  if (order.delivery_status === 'SELESAI') {
    return `${compactItems} · diterima ${formatShortDayMonth(
      order.received_at || order.delivery_date
    )}`
  }

  if (order.delivery_status === 'DIBATALKAN') {
    return order.cancelled_at
      ? `${compactItems} · dibatalkan ${formatShortDayMonth(order.cancelled_at)}`
      : `${compactItems} · dibatalkan`
  }

  return compactItems
}

function getMobileProgressConfig(status) {
  switch (status) {
    case 'MENUNGGU_NEGOSIASI':
      return { total: 5, filled: 1 }
    case 'SEDANG_DISIAPKAN':
      return { total: 4, filled: 1 }
    case 'SIAP_DIKIRIM':
      return { total: 4, filled: 2 }
    case 'SEDANG_DIKIRIM':
      return { total: 4, filled: 3 }
    case 'SELESAI':
      return { total: 4, filled: 4 }
    default:
      return null
  }
}

/**
 * Halaman Pesanan Saya untuk Pembeli (rute /pembeli/pesanan) bertema Berry Slate.
 */
export default function BuyerOrdersPage() {
  const { refreshTrigger, triggerRefresh, showToast, handleApiError } =
    useAppData()
  const { clearCart } = useCart()

  const [orders, setOrders] = useState([])
  const [loadingOrders, setLoadingOrders] = useState(true)
  const [confirmingOrderId, setConfirmingOrderId] = useState(null)
  const [resettingDemo, setResettingDemo] = useState(false)
  const [selectedOrderId, setSelectedOrderId] = useState(null)
  const [cancelTargetOrder, setCancelTargetOrder] = useState(null)
  const [cancellingOrderId, setCancellingOrderId] = useState(null)

  useEffect(() => {
    let cancelled = false

    async function fetchOrders() {
      setLoadingOrders(true)
      try {
        const data = await getOrders()
        if (cancelled) {
          return
        }
        const sorted = [...(Array.isArray(data) ? data : [])].sort(
          (a, b) =>
            new Date(b.created_at || 0).getTime() -
            new Date(a.created_at || 0).getTime()
        )
        setOrders(sorted)
      } catch (error) {
        if (!cancelled) {
          handleApiError(error, 'Gagal memuat daftar pesanan Anda.')
        }
      } finally {
        if (!cancelled) {
          setLoadingOrders(false)
        }
      }
    }

    fetchOrders()
    return () => {
      cancelled = true
    }
  }, [refreshTrigger, handleApiError])

  const handleConfirmReceipt = async (orderId) => {
    setConfirmingOrderId(orderId)
    try {
      await confirmOrderReceipt(orderId, {
        receipt_notes: 'Barang diterima dengan baik.',
      })
      showToast(
        `Pesanan ${orderId} telah dikonfirmasi diterima dan berstatus Selesai.`,
        'success'
      )
      await triggerRefresh()
    } catch (error) {
      handleApiError(error, 'Gagal mengonfirmasi penerimaan pesanan.')
    } finally {
      setConfirmingOrderId(null)
    }
  }

  const handleConfirmCancelOrder = async (order, reasonText = '') => {
    if (!order) {
      return
    }
    setCancellingOrderId(order.order_id)
    try {
      const updatedOrder = await cancelOrder(
        order.order_id,
        reasonText ? reasonText : undefined
      )
      setOrders((prev) =>
        prev.map((item) =>
          item.order_id === order.order_id ? updatedOrder : item
        )
      )
      setCancelTargetOrder(null)
      showToast(
        `Pesanan ${order.order_id} berhasil dibatalkan. Stok teralokasi telah dikembalikan.`,
        'success'
      )
      await triggerRefresh()
    } catch (error) {
      handleApiError(error, 'Gagal membatalkan pesanan.')
    } finally {
      setCancellingOrderId(null)
    }
  }

  const selectedOrder =
    orders.find((order) => order.order_id === selectedOrderId) || null

  const handleCopyDraftMessage = async (order) => {
    try {
      const ok = await copyTextToClipboard(order.whatsapp_draft_message)
      if (ok) {
        showToast('Draf pesan WhatsApp berhasil disalin.', 'success')
      } else {
        showToast('Tidak dapat menyalin draf pesan.', 'error')
      }
    } catch {
      showToast('Gagal menyalin draf pesan ke clipboard.', 'error')
    }
  }

  const handleResetDemo = async () => {
    setResettingDemo(true)
    try {
      const result = await resetDemo()
      clearCart()
      await triggerRefresh()
      showToast(
        result?.message || 'Data demo dikembalikan ke kondisi awal.',
        'success'
      )
    } catch (error) {
      handleApiError(error, 'Gagal mereset data demo.')
    } finally {
      setResettingDemo(false)
    }
  }

  return (
    <>
      {/* ==================== TAMPILAN MOBILE (< md) ==================== */}
      <div className="md:hidden space-y-4">
        <header className="flex items-center justify-between gap-3">
          <h1 className="font-display font-bold text-[28px] leading-tight tracking-[-0.015em] text-[#141A21]">
            Pesanan Saya
          </h1>
          <button
            type="button"
            disabled={resettingDemo}
            onClick={handleResetDemo}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#004E5E] hover:bg-[#003A46] px-3.5 py-2 text-xs font-semibold text-white transition-colors disabled:opacity-60 shrink-0"
          >
            {resettingDemo ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : null}
            <span>Reset Data Demo</span>
          </button>
        </header>

        {loadingOrders && orders.length === 0 ? (
          <div className="space-y-3 pb-6">
            {[1, 2, 3].map((idx) => (
              <div
                key={`mobile-order-skeleton-${idx}`}
                className="rounded-2xl border border-[#E2E8F0] bg-white p-4 space-y-2.5 animate-pulse"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="h-5 w-32 rounded bg-[#EFF1F4]" />
                  <div className="h-5 w-20 rounded-lg bg-[#EFF1F4]" />
                </div>
                <div className="h-4 w-3/4 rounded bg-[#EFF1F4]" />
                <div className="h-1.5 w-full rounded-full bg-[#EFF1F4]" />
              </div>
            ))}
          </div>
        ) : orders.length === 0 ? (
          <section className="rounded-2xl border border-[#E2E8F0] bg-white p-6 text-center space-y-3">
            <p className="text-sm font-bold text-[#141A21]">
              Belum ada pesanan
            </p>
            <p className="text-xs leading-relaxed text-[#44474B]">
              Pesanan stroberi Anda akan muncul di sini setelah checkout dari
              E-Katalog.
            </p>
            <div className="pt-1">
              <Link
                to="/pembeli/katalog"
                className="w-full inline-flex items-center justify-center rounded-xl bg-[#AE2D3F] hover:bg-[#932333] py-3 text-sm font-semibold text-white transition-colors"
              >
                Lihat E-Katalog
              </Link>
            </div>
          </section>
        ) : (
          <section
            aria-label="Daftar pesanan pembeli mobile"
            className="space-y-3.5 pb-6"
          >
            {orders.map((order) => {
              const statusPillLabel =
                MOBILE_STATUS_PILL_LABELS[order.delivery_status] ||
                order.delivery_status
              const summaryText = buildMobileOrderSummary(order)
              const progressConfig = getMobileProgressConfig(
                order.delivery_status
              )
              const isShipping = order.delivery_status === 'SEDANG_DIKIRIM'
              const isShippingArrived = isShipping && order.arrived_at != null
              const isWaitingNegotiation =
                order.delivery_status === 'MENUNGGU_NEGOSIASI'
              const isCancelled = order.delivery_status === 'DIBATALKAN'
              const isCancellable = canCancelOrder(order)
              const isLockedInDelivery =
                !isCancellable &&
                (order.delivery_status === 'SEDANG_DISIAPKAN' ||
                  order.delivery_status === 'SIAP_DIKIRIM')
              const allocSummary = getOrderAllocationSummary(order)
              const allocatedPct =
                allocSummary.billableKg > 0
                  ? Math.min(
                      100,
                      Math.round(
                        (allocSummary.allocatedKg / allocSummary.billableKg) *
                          100
                      )
                    )
                  : 0
              const cancelReason =
                order.cancel_reason || order.cancellation_reason || null

              return (
                <article
                  key={`mobile-${order.order_id}`}
                  role="button"
                  tabIndex={0}
                  onClick={() => setSelectedOrderId(order.order_id)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter' || event.key === ' ') {
                      event.preventDefault()
                      setSelectedOrderId(order.order_id)
                    }
                  }}
                  className="rounded-2xl border border-[#E2E8F0] bg-white p-4 space-y-3 cursor-pointer active:bg-[#F8FAFC] transition-colors"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 flex-wrap min-w-0">
                      <h2 className="font-mono text-[15px] font-bold tracking-tight text-[#141A21]">
                        {order.order_id}
                      </h2>
                      <span className="inline-flex items-center rounded-lg border border-[#D8DCE2] bg-white px-2 py-0.5 text-[11px] font-medium text-[#44474B]">
                        {formatOrderTypeLabel(order.order_type)}
                      </span>
                    </div>
                    <span
                      className={[
                        'inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold shrink-0',
                        isCancelled
                          ? 'bg-[#FDF2F4] text-[#AE2D3F]'
                          : 'bg-[#E0F4F8] text-[#004E5E]',
                      ].join(' ')}
                    >
                      {statusPillLabel}
                    </span>
                  </div>

                  <p className="text-xs leading-relaxed text-[#44474B] break-words">
                    {summaryText}
                  </p>

                  {isCancelled ? (
                    <div className="space-y-1 text-xs text-[#44474B] border-t border-[#F1F5F9] pt-2.5">
                      <p className="font-semibold text-[#AE2D3F]">
                        {DELIVERY_STATUS_LABELS.DIBATALKAN}
                      </p>
                      {order.cancelled_at ? (
                        <p className="font-mono text-[11px]">
                          Dibatalkan: {formatWitaDateTime(order.cancelled_at)}
                        </p>
                      ) : null}
                      {cancelReason ? <p>Alasan: {cancelReason}</p> : null}
                    </div>
                  ) : progressConfig ? (
                    <div
                      aria-label={`Progres pesanan ${progressConfig.filled} dari ${progressConfig.total}`}
                      className={[
                        'grid gap-1.5 pt-0.5',
                        progressConfig.total === 5
                          ? 'grid-cols-5'
                          : 'grid-cols-4',
                      ].join(' ')}
                    >
                      {Array.from({ length: progressConfig.total }).map(
                        (_, segIdx) => (
                          <span
                            key={`seg-${order.order_id}-${segIdx}`}
                            aria-hidden="true"
                            className={[
                              'h-1.5 rounded-full',
                              segIdx < progressConfig.filled
                                ? 'bg-[#004E5E]'
                                : 'bg-[#E6E9EE]',
                            ].join(' ')}
                          />
                        )
                      )}
                    </div>
                  ) : null}

                  {allocSummary.isPartialPreOrder ? (
                    <div className="space-y-2 pt-0.5">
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
                    </div>
                  ) : null}

                  {isShipping ? (
                    <div
                      className="space-y-2.5 pt-1 border-t border-[#F1F5F9]"
                      onClick={(event) => event.stopPropagation()}
                    >
                      <p className="text-xs leading-snug text-[#44474B]">
                        {isShippingArrived
                          ? 'Pesanan telah tiba, menunggu konfirmasi Anda.'
                          : 'Pesanan sedang dalam perjalanan. Tombol aktif setelah pesanan tiba.'}
                      </p>
                      <button
                        type="button"
                        disabled={
                          !isShippingArrived ||
                          confirmingOrderId === order.order_id
                        }
                        onClick={(event) => {
                          event.stopPropagation()
                          handleConfirmReceipt(order.order_id)
                        }}
                        className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#AE2D3F] hover:bg-[#932333] py-2.5 text-sm font-semibold text-white transition-colors disabled:opacity-50"
                      >
                        {confirmingOrderId === order.order_id ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : null}
                        <span>Konfirmasi Diterima</span>
                      </button>
                    </div>
                  ) : null}

                  {isWaitingNegotiation ? (
                    <p className="text-xs leading-snug text-[#44474B]">
                      Pengajuan terkirim, menunggu negosiasi. Pengelola akan
                      menghubungi Anda lewat WhatsApp.
                    </p>
                  ) : null}

                  {isLockedInDelivery ? (
                    <div className="rounded-xl bg-[#F1F5F9] px-3.5 py-2.5 text-xs text-[#44474B]">
                      {order.trip_recommendation_id
                        ? 'Tidak bisa dibatalkan: pesanan sudah masuk rencana pengiriman.'
                        : 'Tidak bisa dibatalkan karena pesanan sudah memasuki pengiriman.'}
                    </div>
                  ) : null}

                  {isCancellable ? (
                    <div
                      className="pt-1 border-t border-[#F1F5F9]"
                      onClick={(event) => event.stopPropagation()}
                    >
                      <button
                        type="button"
                        onClick={(event) => {
                          event.stopPropagation()
                          setCancelTargetOrder(order)
                        }}
                        className="w-full rounded-xl border border-[#AE2D3F] bg-white hover:bg-[#FDF2F4] py-2.5 text-sm font-semibold text-[#AE2D3F] transition-colors"
                      >
                        Batalkan Pesanan
                      </button>
                    </div>
                  ) : null}
                </article>
              )
            })}
          </section>
        )}
      </div>

      {/* Sub-layar Penuh Detail Pesanan Mobile (< md) */}
      <BuyerOrderDetailMobile
        order={selectedOrder}
        confirmingOrderId={confirmingOrderId}
        isCancelSheetOpen={Boolean(cancelTargetOrder)}
        onClose={() => setSelectedOrderId(null)}
        onConfirmReceipt={handleConfirmReceipt}
        onOpenCancelSheet={(order) => setCancelTargetOrder(order)}
      />

      {/* Dialog / Bottom Sheet Batalkan Pesanan */}
      <CancelOrderSheet
        key={cancelTargetOrder?.order_id || 'cancel-sheet-closed'}
        order={cancelTargetOrder}
        loading={
          Boolean(cancelTargetOrder) &&
          cancellingOrderId === cancelTargetOrder.order_id
        }
        onConfirm={handleConfirmCancelOrder}
        onClose={() => setCancelTargetOrder(null)}
      />

      {/* ==================== TAMPILAN TABLET & DESKTOP (>= md) ==================== */}
      <div className="hidden md:block space-y-6">
        {/* Header: Judul Kiri + Reset Data Demo Kanan */}
        <header className="flex items-center justify-between gap-4">
          <h1 className="font-display font-bold text-[34px] sm:text-[38px] leading-[1.1] tracking-[-0.015em] text-[#141A21]">
            Pesanan Saya
          </h1>

          <button
            type="button"
            disabled={resettingDemo}
            onClick={handleResetDemo}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#004E5E] hover:bg-[#003A46] px-5 py-2.5 text-[13px] font-semibold text-white transition-colors disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#004E5E] shrink-0"
          >
            {resettingDemo ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : null}
            <span>Reset Data Demo</span>
          </button>
        </header>

        {/* Daftar Kartu Pesanan */}
        {loadingOrders && orders.length === 0 ? (
          <div className="space-y-4">
            {[1, 2, 3].map((idx) => (
              <div
                key={idx}
                className="rounded-2xl border border-[#E2E8F0] bg-white p-6 space-y-3 animate-pulse"
              >
                <div className="h-5 w-36 rounded bg-[#EFF1F4]" />
                <div className="h-4 w-2/3 rounded bg-[#EFF1F4]" />
                <div className="h-7 w-full rounded bg-[#EFF1F4]" />
              </div>
            ))}
          </div>
        ) : orders.length === 0 ? (
          <section className="rounded-2xl border border-[#E2E8F0] bg-white p-10 text-center space-y-3">
            <p className="text-sm font-semibold text-[#141A21]">
              Belum ada pesanan yang tercatat.
            </p>
            <p className="text-xs text-[#64748B]">
              Mulai pesan stroberi Bedugul melalui E-Katalog.
            </p>
            <div className="pt-1">
              <Link
                to="/pembeli/katalog"
                className="inline-flex items-center justify-center rounded-xl bg-[#AE2D3F] hover:bg-[#932333] px-5 py-2.5 text-sm font-semibold text-white transition-colors"
              >
                Lihat E-Katalog
              </Link>
            </div>
          </section>
        ) : (
          <section aria-label="Daftar pesanan pembeli" className="space-y-4">
            {orders.map((order) => {
              const steps = getOrderTrackingSteps(order)
              const activeStepIndex = steps.findIndex(
                (s) => s.key === order.delivery_status
              )
              const isCancelled = order.delivery_status === 'DIBATALKAN'
              const isCancellable = canCancelOrder(order)
              const shrinkageNote = isCancelled
                ? null
                : getShrinkageAdjustmentNote(order)
              const allocSummary = getOrderAllocationSummary(order)
              const allocatedPct =
                allocSummary.billableKg > 0
                  ? Math.min(
                      100,
                      Math.round(
                        (allocSummary.allocatedKg / allocSummary.billableKg) *
                          100
                      )
                    )
                  : 0

              const isShippingArrived =
                order.delivery_status === 'SEDANG_DIKIRIM' &&
                order.arrived_at != null
              const isShippingOnWay =
                order.delivery_status === 'SEDANG_DIKIRIM' &&
                order.arrived_at == null
              const isWaitingNegotiation =
                order.delivery_status === 'MENUNGGU_NEGOSIASI'
              const isLockedInDelivery =
                !isCancellable &&
                (order.delivery_status === 'SEDANG_DISIAPKAN' ||
                  order.delivery_status === 'SIAP_DIKIRIM')

              const hasFooterSection =
                isCancelled ||
                isShippingArrived ||
                isShippingOnWay ||
                isWaitingNegotiation ||
                isCancellable ||
                isLockedInDelivery

              return (
                <article
                  key={order.order_id}
                  className="rounded-2xl border border-[#E2E8F0] bg-white p-5 sm:p-6 space-y-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)]"
                >
                  {/* Header Kartu: ID & Ringkasan Kiri, Pill Tipe Kanan */}
                  <div className="space-y-1">
                    <div className="flex items-start justify-between gap-3">
                      <h2 className="font-mono text-base font-bold tracking-tight text-[#141A21]">
                        {order.order_id}
                      </h2>
                      <span className="inline-flex items-center rounded-lg border border-[#D8DCE2] bg-white px-3 py-1 text-xs font-medium text-[#44474B] shrink-0">
                        {formatOrderTypeLabel(order.order_type)}
                      </span>
                    </div>

                    <p className="text-xs sm:text-[13px] text-[#44474B]">
                      {buildOrderSubtitle(order)}
                    </p>

                    {shrinkageNote ? (
                      <p className="inline-block mt-1.5 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] px-3 py-1.5 text-xs text-[#44474B]">
                        {shrinkageNote}
                      </p>
                    ) : null}
                  </div>

                  {/* Stepper Progres Horizontal */}
                  <div className="overflow-x-auto pb-0.5">
                    <ol className="flex items-center gap-2.5 min-w-max">
                      {steps.map((step, index) => {
                        const isDoneOrActive =
                          step.done ||
                          (activeStepIndex >= 0 && index <= activeStepIndex)
                        const isCurrent =
                          index === activeStepIndex ||
                          (isCancelled && step.isCancelled)
                        const isPastCompleted =
                          isDoneOrActive && !isCurrent && !step.isCancelled

                        return (
                          <Fragment key={`${step.key}-${index}`}>
                            <li className="flex items-center gap-2 shrink-0">
                              {step.isCancelled ? (
                                <span
                                  aria-hidden="true"
                                  className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-[#AE2D3F] text-white"
                                >
                                  <X className="w-3.5 h-3.5" strokeWidth={2.6} />
                                </span>
                              ) : isDoneOrActive ? (
                                <span
                                  aria-hidden="true"
                                  className={[
                                    'inline-flex h-6 w-6 items-center justify-center rounded-full text-white',
                                    isCurrent
                                      ? 'bg-[#004E5E]'
                                      : isPastCompleted
                                        ? 'bg-[#1D3B45]'
                                        : 'bg-[#004E5E]',
                                  ].join(' ')}
                                >
                                  <Check
                                    className="w-3.5 h-3.5"
                                    strokeWidth={2.6}
                                  />
                                </span>
                              ) : (
                                <span
                                  aria-hidden="true"
                                  className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-[#F1F5F9] font-mono text-xs font-medium text-[#64748B]"
                                >
                                  {index + 1}
                                </span>
                              )}

                              <span
                                className={[
                                  'text-xs sm:text-[13px] whitespace-nowrap',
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
                            </li>

                            {index < steps.length - 1 ? (
                              <span
                                aria-hidden="true"
                                className="h-px w-8 sm:w-12 bg-[#E2E8F0] shrink-0"
                              />
                            ) : null}
                          </Fragment>
                        )
                      })}
                    </ol>
                  </div>

                  {/* State Pre-Order Terisi Sebagian */}
                  {allocSummary.isPartialPreOrder ? (
                    <div className="space-y-2.5 pt-1">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div className="rounded-xl bg-[#E0F4F8] px-4 py-3">
                          <p className="text-xs font-semibold text-[#004E5E]">
                            Sudah tersedia
                          </p>
                          <p className="mt-0.5 font-mono text-lg font-bold text-[#141A21] tabular-nums">
                            {formatWeight(allocSummary.allocatedKg)}
                          </p>
                        </div>

                        <div className="rounded-xl bg-[#FEF3C7] px-4 py-3">
                          <p className="text-xs font-semibold text-[#92400E]">
                            Menunggu stok
                          </p>
                          <p className="mt-0.5 font-mono text-lg font-bold text-[#141A21] tabular-nums">
                            {formatWeight(allocSummary.waitingBackfillKg)}
                          </p>
                        </div>
                      </div>

                      <div className="h-1.5 w-full rounded-full bg-[#FDE68A]/75 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-[#004E5E] transition-all"
                          style={{ width: `${allocatedPct}%` }}
                        />
                      </div>

                      <p className="text-xs text-[#44474B]">
                        Dari {formatWeight(allocSummary.billableKg)} yang
                        dipesan. Sisanya diisi otomatis saat stok baru tersedia;
                        pesanan dikirim setelah terisi penuh.
                      </p>
                    </div>
                  ) : null}

                  {/* Footer Kartu */}
                  {hasFooterSection ? (
                    <div className="border-t border-[#F1F5F9] pt-4">
                      {isCancelled ? (
                        <p className="text-xs sm:text-[13px] text-[#44474B]">
                          {formatCancelledFooterLine(order)}
                        </p>
                      ) : isShippingArrived ? (
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <p className="text-xs sm:text-[13px] text-[#44474B]">
                            Pesanan telah tiba, menunggu konfirmasi Anda.
                          </p>
                          <button
                            type="button"
                            disabled={confirmingOrderId === order.order_id}
                            onClick={() => handleConfirmReceipt(order.order_id)}
                            className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#AE2D3F] hover:bg-[#932333] px-5 py-2.5 text-[13px] font-semibold text-white transition-colors disabled:opacity-60"
                          >
                            {confirmingOrderId === order.order_id ? (
                              <Loader2 className="w-4 h-4 animate-spin" />
                            ) : null}
                            <span>Konfirmasi Diterima</span>
                          </button>
                        </div>
                      ) : isShippingOnWay ? (
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <p className="text-xs sm:text-[13px] text-[#44474B]">
                            Pesanan sedang dalam perjalanan. Konfirmasi Diterima
                            aktif setelah pesanan tiba di lokasi Anda.
                          </p>
                          <button
                            type="button"
                            disabled
                            className="inline-flex items-center justify-center rounded-xl bg-[#AE2D3F] px-5 py-2.5 text-[13px] font-semibold text-white opacity-45 cursor-not-allowed"
                          >
                            Konfirmasi Diterima
                          </button>
                        </div>
                      ) : isWaitingNegotiation ? (
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <p className="text-xs sm:text-[13px] text-[#44474B]">
                            Pengajuan terkirim, menunggu negosiasi. Pengelola
                            akan menghubungi Anda lewat WhatsApp.
                          </p>
                          <div className="flex flex-wrap items-center gap-3 shrink-0">
                            {order.whatsapp_draft_message ? (
                              <button
                                type="button"
                                onClick={() => handleCopyDraftMessage(order)}
                                className="text-xs font-medium text-[#44474B] hover:text-[#141A21] underline underline-offset-2"
                              >
                                Salin Pesan
                              </button>
                            ) : null}
                            {order.whatsapp_url ? (
                              <a
                                href={order.whatsapp_url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="text-xs font-semibold text-[#004E5E] hover:underline underline-offset-2"
                              >
                                Buka WhatsApp
                              </a>
                            ) : null}
                            {isCancellable ? (
                              <button
                                type="button"
                                onClick={() => setCancelTargetOrder(order)}
                                className="inline-flex items-center justify-center rounded-xl border border-[#AE2D3F] bg-white hover:bg-[#FDF2F4] px-4 py-2 text-[13px] font-semibold text-[#AE2D3F] transition-colors"
                              >
                                Batalkan Pesanan
                              </button>
                            ) : null}
                          </div>
                        </div>
                      ) : isLockedInDelivery ? (
                        <div className="rounded-xl bg-[#F1F5F9] px-4 py-3 text-xs sm:text-[13px] text-[#44474B]">
                          {order.delivery_status === 'SEDANG_DISIAPKAN' &&
                          order.trip_recommendation_id
                            ? 'Tidak bisa dibatalkan: pesanan sudah masuk rencana pengiriman.'
                            : 'Tidak bisa dibatalkan karena pesanan sudah memasuki pengiriman.'}
                        </div>
                      ) : isCancellable ? (
                        <div className="flex justify-end">
                          <button
                            type="button"
                            onClick={() => setCancelTargetOrder(order)}
                            className="inline-flex items-center justify-center rounded-xl border border-[#AE2D3F] bg-white hover:bg-[#FDF2F4] px-4 py-2 text-[13px] font-semibold text-[#AE2D3F] transition-colors"
                          >
                            Batalkan Pesanan
                          </button>
                        </div>
                      ) : null}
                    </div>
                  ) : null}
                </article>
              )
            })}
          </section>
        )}

        {/* Tombol Kembali ke Katalog di Kanan Bawah */}
        <div className="flex justify-end pt-1">
          <Link
            to="/pembeli/katalog"
            className="inline-flex items-center justify-center rounded-xl border border-[#D8DCE2] bg-white hover:bg-[#F8FAFC] px-5 py-2.5 text-[13px] font-semibold text-[#141A21] transition-colors"
          >
            Kembali ke Katalog
          </Link>
        </div>
      </div>
    </>
  )
}
