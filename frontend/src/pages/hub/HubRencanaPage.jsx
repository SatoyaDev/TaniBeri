import { useEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useAppData } from '../../context/AppDataContext'
import {
  approveRecommendation,
  dispatchRecommendation,
  generateRecommendation,
  getAiRecommendations,
  getOrders,
} from '../../services/api'
import {
  formatRupiah,
  formatWeight,
  formatWitaDate,
  formatWitaDateTime,
  formatWitaTime,
} from '../../utils/formatters'
import AiBadge from '../../components/ui/AiBadge'
import Button from '../../components/ui/Button'
import RejectRecommendationModal from '../../components/hub/rencana/RejectRecommendationModal'

const STATUS_BADGE_META = {
  MENUNGGU_PERSETUJUAN: {
    label: 'Menunggu persetujuan',
    className: 'bg-[#F1F5F9] text-[#141A21] border border-[#E2E8F0]',
  },
  DIREVISI_AI: {
    label: 'Direvisi AI',
    className: 'bg-[#FEF3C7] text-[#92400E] border border-[#FCD34D]',
  },
  DISETUJUI: {
    label: 'Disetujui',
    className: 'bg-[#F1F5F9] text-[#141A21] border border-[#E2E8F0]',
  },
  BERJALAN: {
    label: 'Berjalan',
    className: 'bg-[#F1F5F9] text-[#141A21] border border-[#E2E8F0]',
  },
  SELESAI: {
    label: 'Selesai',
    className: 'bg-[#F1F5F9] text-[#141A21] border border-[#E2E8F0]',
  },
  DITOLAK: {
    label: 'Ditolak',
    className: 'bg-[#FDEAE9] text-[#AE2D3F] border border-[#AE2D3F]/30',
  },
}

const TRIGGER_LABELS = {
  ALOKASI_BATCH: 'alokasi batch',
  PESANAN: 'pesanan',
  WAKTU: 'waktu',
  MANUAL: 'manual',
}

const STOP_TYPE_LABELS = {
  HUB: 'Hub',
  COLD_STORAGE: 'Cold storage',
  PEMBELI: 'Pembeli',
  ARMADA_EKSPOR: 'Armada ekspor',
}

const WAITING_STATUSES = ['MENUNGGU_PERSETUJUAN', 'DIREVISI_AI', 'DISETUJUI']

function getTabForStatus(status) {
  if (WAITING_STATUSES.includes(status)) {
    return 'MENUNGGU'
  }
  if (status === 'BERJALAN') {
    return 'BERJALAN'
  }
  if (status === 'DITOLAK') {
    return 'DITOLAK'
  }
  return 'SELESAI'
}

/**
 * Format jam WITA menjadi "HH.mm" sesuai desain Berry Slate.
 */
function formatClockDot(isoString) {
  if (!isoString) {
    return '--.--'
  }
  const timeWita = formatWitaTime(isoString)
  if (timeWita === '-') {
    return '--.--'
  }
  return timeWita.replace(/\s+WITA$/, '').replace(':', '.')
}

/**
 * Format tanggal rencana dengan nama hari WITA (mis. "Senin, 21 Des 2026").
 */
function formatTripHeaderDate(tripDate) {
  if (!tripDate) {
    return '-'
  }
  const raw = String(tripDate).trim()
  const parsed = /^\d{4}-\d{2}-\d{2}$/.test(raw)
    ? new Date(`${raw}T00:00:00+08:00`)
    : new Date(raw)
  if (Number.isNaN(parsed.getTime())) {
    return formatWitaDate(tripDate)
  }
  const weekday = new Intl.DateTimeFormat('id-ID', {
    weekday: 'long',
    timeZone: 'Asia/Makassar',
  }).format(parsed)
  return `${weekday}, ${formatWitaDate(tripDate)}`
}

/**
 * Menyusun label ringkas satu item muatan pada stop `loads[]`.
 */
function formatLoadCargoItem(cargo, orderMap) {
  const effectiveQty = cargo.actual_qty_kg ?? cargo.qty_kg
  const qtyText = formatWeight(effectiveQty)
  const reweighNote =
    cargo.actual_qty_kg !== null &&
    cargo.actual_qty_kg !== undefined &&
    cargo.actual_qty_kg !== cargo.qty_kg
      ? ` (awal ${formatWeight(cargo.qty_kg)})`
      : ''

  if (cargo.cargo_type === 'KE_COLD_STORAGE') {
    return `${qtyText}${reweighNote} ke Cold Storage (${cargo.batch_id})`
  }
  if (cargo.cargo_type === 'KE_ARMADA_EKSPOR') {
    return `${qtyText}${reweighNote} ke Armada Ekspor (${cargo.batch_id})`
  }
  if (cargo.cargo_type === 'DARI_COLD_STORAGE_KE_PEMBELI') {
    return `${qtyText}${reweighNote} ${cargo.batch_id}${
      cargo.order_id ? ` untuk ${cargo.order_id}` : ''
    }`
  }
  const order = cargo.order_id ? orderMap.get(cargo.order_id) : null
  const destinationLabel = order?.delivery_location_name || cargo.order_id
  if (destinationLabel) {
    return `${qtyText}${reweighNote} ke ${destinationLabel} (${cargo.batch_id})`
  }
  return `${qtyText}${reweighNote} (${cargo.batch_id})`
}

/**
 * Menyusun label ringkas satu item bongkar pada stop `unloads[]`.
 */
function formatUnloadCargoItem(cargo, orderMap) {
  const effectiveQty = cargo.actual_qty_kg ?? cargo.qty_kg
  const qtyText = formatWeight(effectiveQty)
  const reweighNote =
    cargo.actual_qty_kg !== null &&
    cargo.actual_qty_kg !== undefined &&
    cargo.actual_qty_kg !== cargo.qty_kg
      ? ` (awal ${formatWeight(cargo.qty_kg)})`
      : ''

  if (cargo.order_id) {
    const order = orderMap.get(cargo.order_id)
    const recipientPart = order?.recipient_name
      ? ` · ${order.recipient_name}`
      : ''
    return `${qtyText}${reweighNote} ${cargo.batch_id} untuk ${cargo.order_id}${recipientPart}`
  }
  return `${qtyText}${reweighNote} ${cargo.batch_id}`
}

/**
 * Mengambil seluruh order_id yang dimuat di stop HUB (BR-15).
 */
function getHubLoadOrderIds(rec) {
  if (!rec || !Array.isArray(rec.stops)) {
    return []
  }
  const hubStops = rec.stops.filter(
    (stop) => stop.stop_type === 'HUB' && (stop.loads || []).length > 0
  )
  const ids = new Set()
  hubStops.forEach((stop) => {
    ;(stop.loads || []).forEach((cargo) => {
      if (cargo.order_id) {
        ids.add(cargo.order_id)
      }
    })
  })
  return Array.from(ids)
}

/**
 * Halaman Pengelola Hub – Rencana Pengiriman AI (`/hub/rencana`, Berry Slate).
 */
export default function HubRencanaPage() {
  const {
    recommendations: contextRecommendations,
    orders: contextOrders,
    loading: contextLoading,
    refreshTrigger,
    triggerRefresh,
    showToast,
    handleApiError,
  } = useAppData()

  const [searchParams, setSearchParams] = useSearchParams()
  const replanParam = searchParams.get('replan')

  const [recommendations, setRecommendations] = useState(
    contextRecommendations || []
  )
  const [orders, setOrders] = useState(contextOrders || [])
  const [pageLoading, setPageLoading] = useState(true)

  const [userSelectedTab, setUserSelectedTab] = useState(null)
  const [userSelectedRecId, setUserSelectedRecId] = useState(null)
  const [instruction, setInstruction] = useState('')
  const [busyAction, setBusyAction] = useState(null)
  const [isRejectModalOpen, setIsRejectModalOpen] = useState(false)
  // Simpan riwayat diskusi rencana yang kehabisan alternatif agar tetap tampil setelah dipulihkan/disetujui
  const [carriedDiscussionByRecId, setCarriedDiscussionByRecId] = useState({})

  const instructionInputRef = useRef(null)
  const focusedReplanRef = useRef(null)

  useEffect(() => {
    let cancelled = false

    async function loadRencanaData() {
      try {
        const [recData, orderData] = await Promise.all([
          getAiRecommendations(),
          getOrders(),
        ])
        if (cancelled) {
          return
        }
        setRecommendations(Array.isArray(recData) ? recData : [])
        setOrders(Array.isArray(orderData) ? orderData : [])
      } catch (error) {
        if (!cancelled) {
          handleApiError(error, 'Gagal memuat data rencana pengiriman.')
        }
      } finally {
        if (!cancelled) {
          setPageLoading(false)
        }
      }
    }

    loadRencanaData()
    return () => {
      cancelled = true
    }
  }, [handleApiError, refreshTrigger])

  // Kelompokkan rencana per tab filter
  const groupedRecs = useMemo(() => {
    const waiting = []
    const running = []
    const completed = []
    const rejected = []

    recommendations.forEach((rec) => {
      if (WAITING_STATUSES.includes(rec.status)) {
        waiting.push(rec)
      } else if (rec.status === 'BERJALAN') {
        running.push(rec)
      } else if (rec.status === 'SELESAI') {
        completed.push(rec)
      } else if (rec.status === 'DITOLAK') {
        rejected.push(rec)
      }
    })

    return {
      MENUNGGU: waiting,
      BERJALAN: running,
      SELESAI: completed,
      DITOLAK: rejected,
    }
  }, [recommendations])

  // Rencana target dari query parameter ?replan=<id> (dari tombol "Susun Ulang" di Beranda)
  const replanTarget = useMemo(() => {
    if (!replanParam) {
      return null
    }
    return (
      recommendations.find((rec) => rec.recommendation_id === replanParam) ||
      null
    )
  }, [replanParam, recommendations])

  const activeTab =
    userSelectedTab ||
    (replanTarget ? getTabForStatus(replanTarget.status) : 'MENUNGGU')

  const activeTabList = useMemo(
    () => groupedRecs[activeTab] || [],
    [groupedRecs, activeTab]
  )

  const selectedRec = useMemo(() => {
    if (activeTabList.length === 0) {
      return null
    }
    const targetId = userSelectedRecId || replanTarget?.recommendation_id || null
    const found = targetId
      ? activeTabList.find((rec) => rec.recommendation_id === targetId)
      : null
    return found || activeTabList[0]
  }, [activeTabList, userSelectedRecId, replanTarget])

  // Fokuskan input instruksi "Susun Ulang" saat membuka ?replan=<id>
  useEffect(() => {
    if (!replanParam || !replanTarget || pageLoading) {
      return
    }
    if (focusedReplanRef.current === replanParam) {
      return
    }
    focusedReplanRef.current = replanParam

    const timer = window.setTimeout(() => {
      const targetInput = instructionInputRef.current
      if (targetInput) {
        targetInput.focus()
        targetInput.scrollIntoView({
          behavior: 'smooth',
          block: 'center',
        })
      }
    }, 100)

    return () => window.clearTimeout(timer)
  }, [replanParam, replanTarget, pageLoading])

  const orderMap = useMemo(() => {
    const map = new Map()
    orders.forEach((order) => {
      map.set(order.order_id, order)
    })
    return map
  }, [orders])

  // Cek aturan BR-15: pesanan muatan HUB wajib SIAP_DIKIRIM sebelum dispatch
  const hubDispatchCheck = useMemo(() => {
    if (!selectedRec) {
      return { hubOrderIds: [], notReadyOrderIds: [], canDispatch: false }
    }
    const hubOrderIds = getHubLoadOrderIds(selectedRec)
    const notReadyOrderIds = hubOrderIds.filter((orderId) => {
      const order = orderMap.get(orderId)
      return !order || order.delivery_status !== 'SIAP_DIKIRIM'
    })
    return {
      hubOrderIds,
      notReadyOrderIds,
      canDispatch:
        selectedRec.status === 'DISETUJUI' && notReadyOrderIds.length === 0,
    }
  }, [selectedRec, orderMap])

  const isLoading = pageLoading && contextLoading && recommendations.length === 0

  const isEditableDraft =
    selectedRec &&
    (selectedRec.status === 'MENUNGGU_PERSETUJUAN' ||
      selectedRec.status === 'DIREVISI_AI')

  // Rencana DITOLAK yang masih memiliki rute layak dan belum digantikan rencana aktif lain tetap bisa dipulihkan/disetujui
  const isRecoverableRejectedPlan = useMemo(() => {
    if (!selectedRec || selectedRec.status !== 'DITOLAK') {
      return false
    }
    const hasStops =
      Array.isArray(selectedRec.stops) && selectedRec.stops.length > 0
    if (!hasStops) {
      return false
    }
    const recOrderIds = new Set(selectedRec.order_ids || [])
    const recBatchIds = new Set(selectedRec.batch_ids || [])
    const hasConflictingActivePlan = recommendations.some((other) => {
      if (other.recommendation_id === selectedRec.recommendation_id) {
        return false
      }
      if (
        ![
          'MENUNGGU_PERSETUJUAN',
          'DIREVISI_AI',
          'DISETUJUI',
          'BERJALAN',
        ].includes(other.status)
      ) {
        return false
      }
      const orderConflict = (other.order_ids || []).some((id) =>
        recOrderIds.has(id)
      )
      const batchConflict = (other.batch_ids || []).some((id) =>
        recBatchIds.has(id)
      )
      return orderConflict || batchConflict
    })
    return !hasConflictingActivePlan
  }, [selectedRec, recommendations])

  const displayedDiscussionHistory = useMemo(() => {
    const nativeHistory = Array.isArray(selectedRec?.discussion_history)
      ? selectedRec.discussion_history
      : []
    const carriedHistory = selectedRec?.recommendation_id
      ? carriedDiscussionByRecId[selectedRec.recommendation_id] || []
      : []
    if (carriedHistory.length === 0) {
      return nativeHistory
    }
    return [...carriedHistory, ...nativeHistory]
  }, [selectedRec, carriedDiscussionByRecId])

  const hasNoAlternativeReply = useMemo(
    () =>
      displayedDiscussionHistory.some(
        (entry) =>
          entry.role === 'AI' &&
          String(entry.message || '')
            .toLowerCase()
            .includes('tidak tersedia alternatif')
      ),
    [displayedDiscussionHistory]
  )

  const canApprovePlan = Boolean(isEditableDraft || isRecoverableRejectedPlan)
  const canEditOrRestorePlan = Boolean(
    isEditableDraft || isRecoverableRejectedPlan
  )

  const recoveryNoticeText = isRecoverableRejectedPlan
    ? hasNoAlternativeReply
      ? 'Alternatif baru sudah tidak tersedia. Anda tetap dapat menyetujui rencana layak terakhir ini atau memulihkannya sebagai draf aktif.'
      : 'Rencana ini berstatus ditolak tanpa rencana pengganti aktif. Anda dapat langsung menyetujui rencana layak terakhir ini atau memulihkannya.'
    : null

  const clearReplanParam = () => {
    if (searchParams.has('replan')) {
      const next = new URLSearchParams(searchParams)
      next.delete('replan')
      setSearchParams(next, { replace: true })
    }
  }

  const handleSelectTab = (tabId) => {
    clearReplanParam()
    setUserSelectedTab(tabId)
    const list = groupedRecs[tabId] || []
    setUserSelectedRecId(list[0]?.recommendation_id || null)
  }

  const handleApprove = async () => {
    if (!selectedRec) {
      return
    }
    setBusyAction('approve')
    try {
      let targetRecId = selectedRec.recommendation_id
      let restoredFromRejected = false

      // Jika status sudah DITOLAK karena kehabisan alternatif, pulihkan dulu draf layak terakhir via generateRecommendation
      if (isRecoverableRejectedPlan) {
        const restored = await generateRecommendation({
          trip_date: selectedRec.trip_date,
          vehicle_id: selectedRec.vehicle?.vehicle_id || undefined,
        })
        targetRecId = restored.recommendation_id
        restoredFromRejected = true
        if (displayedDiscussionHistory.length > 0) {
          setCarriedDiscussionByRecId((prev) => ({
            ...prev,
            [restored.recommendation_id]: displayedDiscussionHistory,
          }))
        }
      }

      const updated = await approveRecommendation(targetRecId)
      clearReplanParam()
      await triggerRefresh()
      setUserSelectedTab('MENUNGGU')
      setUserSelectedRecId(updated.recommendation_id)
      showToast(
        restoredFromRejected
          ? `Rencana layak terakhir dipulihkan sebagai ${updated.recommendation_id} dan disetujui. Pastikan pesanan muatan hub berstatus Siap Dikirim sebelum berangkat.`
          : `Rencana ${updated.recommendation_id} disetujui. Pastikan pesanan muatan hub berstatus Siap Dikirim sebelum berangkat.`,
        'success'
      )
    } catch (error) {
      handleApiError(error)
    } finally {
      setBusyAction(null)
    }
  }

  const handleDispatch = async () => {
    if (!selectedRec) {
      return
    }
    setBusyAction('dispatch')
    try {
      const updated = await dispatchRecommendation(
        selectedRec.recommendation_id
      )
      clearReplanParam()
      await triggerRefresh()
      setUserSelectedTab('BERJALAN')
      setUserSelectedRecId(updated.recommendation_id)
      showToast(
        `Rencana ${updated.recommendation_id} diberangkatkan. ETA seluruh stop telah diperbarui.`,
        'success'
      )
    } catch (error) {
      handleApiError(error)
    } finally {
      setBusyAction(null)
    }
  }

  const handleReplan = async () => {
    if (!selectedRec) {
      return
    }
    const trimmed = instruction.trim()
    if (trimmed.length > 300) {
      showToast('Instruksi maksimal 300 karakter.', 'error')
      return
    }

    setBusyAction('replan')
    try {
      const generated = await generateRecommendation({
        trip_date: selectedRec.trip_date,
        instruction: trimmed || undefined,
        replace_recommendation_id: selectedRec.recommendation_id,
      })
      setInstruction('')
      clearReplanParam()
      await triggerRefresh()
      setUserSelectedTab('MENUNGGU')
      setUserSelectedRecId(generated.recommendation_id)
      showToast(
        `Rencana baru ${generated.recommendation_id} berhasil disusun ulang.`,
        'success'
      )
    } catch (error) {
      handleApiError(error)
    } finally {
      setBusyAction(null)
    }
  }

  const handleRestoreLastPlan = async () => {
    if (!selectedRec) {
      return
    }
    const trimmed = instruction.trim()
    if (trimmed.length > 300) {
      showToast('Instruksi maksimal 300 karakter.', 'error')
      return
    }

    setBusyAction('restore')
    try {
      const restored = await generateRecommendation({
        trip_date: selectedRec.trip_date,
        vehicle_id: selectedRec.vehicle?.vehicle_id || undefined,
        instruction: trimmed || undefined,
      })
      if (displayedDiscussionHistory.length > 0) {
        setCarriedDiscussionByRecId((prev) => ({
          ...prev,
          [restored.recommendation_id]: displayedDiscussionHistory,
        }))
      }
      setInstruction('')
      clearReplanParam()
      await triggerRefresh()
      setUserSelectedTab('MENUNGGU')
      setUserSelectedRecId(restored.recommendation_id)
      showToast(
        `Rencana layak terakhir berhasil dipulihkan sebagai ${restored.recommendation_id}. Anda dapat langsung menyetujuinya.`,
        'success'
      )
    } catch (error) {
      handleApiError(error)
    } finally {
      setBusyAction(null)
    }
  }

  const handleRejected = async (updatedRec) => {
    clearReplanParam()
    await triggerRefresh()
    if (updatedRec?.recommendation_id) {
      setUserSelectedTab(getTabForStatus(updatedRec.status))
      setUserSelectedRecId(updatedRec.recommendation_id)
    }
  }

  const outboundStops = useMemo(
    () => (selectedRec?.stops || []).filter((stop) => stop.leg === 'OUTBOUND'),
    [selectedRec]
  )
  const returnStops = useMemo(
    () => (selectedRec?.stops || []).filter((stop) => stop.leg === 'RETURN'),
    [selectedRec]
  )

  const filterPills = [
    {
      id: 'MENUNGGU',
      label: `Menunggu (${groupedRecs.MENUNGGU.length})`,
    },
    {
      id: 'BERJALAN',
      label: `Berjalan (${groupedRecs.BERJALAN.length})`,
    },
    {
      id: 'SELESAI',
      label: `Selesai (${groupedRecs.SELESAI.length})`,
    },
    ...(groupedRecs.DITOLAK.length > 0
      ? [
          {
            id: 'DITOLAK',
            label: `Ditolak (${groupedRecs.DITOLAK.length})`,
          },
        ]
      : []),
  ]

  const statusMeta = selectedRec
    ? STATUS_BADGE_META[selectedRec.status] || {
        label: selectedRec.status,
        className: 'bg-[#F1F5F9] text-[#141A21] border border-[#E2E8F0]',
      }
    : null

  const savingsRaw = selectedRec?.metrics?.savings_vs_separate_trips_percent
  const savingsDisplay =
    savingsRaw !== null &&
    savingsRaw !== undefined &&
    Number.isFinite(Number(savingsRaw))
      ? `${savingsRaw}%`
      : '—'

  const renderStopCard = (stop, legType) => {
    const loads = Array.isArray(stop.loads) ? stop.loads : []
    const unloads = Array.isArray(stop.unloads) ? stop.unloads : []
    const isCompleted =
      stop.status === 'SELESAI' || selectedRec?.status === 'SELESAI'
    const isOutbound = legType === 'OUTBOUND'
    const isFinalReturnHub =
      stop.leg === 'RETURN' &&
      stop.stop_type === 'HUB' &&
      loads.length === 0 &&
      unloads.length === 0

    return (
      <div
        key={stop.stop_id ?? `${stop.leg}-${stop.stop_no}`}
        className="rounded-xl border border-[#E2E8F0] bg-white p-4 flex items-start gap-3.5"
      >
        {/* Lingkaran nomor urut: slate gelap #0F172A untuk Outbound, abu terang #E2E8F0 untuk Return */}
        <span
          aria-label={`Stop ${stop.stop_no}${isCompleted ? ' selesai' : ''}`}
          className={[
            'mt-0.5 w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold shrink-0 tabular-nums',
            isOutbound
              ? 'bg-[#0F172A] text-white'
              : 'bg-[#E2E8F0] text-[#141A21]',
          ].join(' ')}
        >
          {stop.stop_no}
        </span>

        {/* Kolom Jam (Chivo Mono) */}
        <div className="w-14 shrink-0 pt-0.5">
          <p className="font-mono text-xs font-semibold text-[#141A21] leading-tight">
            {formatClockDot(stop.eta)}
          </p>
          <p
            className={[
              'mt-0.5 font-mono text-[11px] leading-tight',
              isCompleted ? 'text-[#004E5E] font-medium' : 'text-[#64748B]',
            ].join(' ')}
          >
            {isCompleted ? 'Selesai' : 'ETA'}
          </p>
        </div>

        {/* Detail Tipe Titik, Lokasi & Muatan */}
        <div className="min-w-0 flex-1 space-y-1">
          <p className="text-[11px] font-medium text-[#44474B] leading-none">
            {STOP_TYPE_LABELS[stop.stop_type] || stop.stop_type}
          </p>
          <p className="text-sm font-semibold text-[#141A21] leading-snug">
            {stop.location_name}
          </p>

          {isFinalReturnHub ? (
            <p className="text-xs text-[#44474B] leading-relaxed">
              Kembali ke hub · rencana selesai saat truk tiba
            </p>
          ) : (
            <div className="space-y-0.5 text-xs text-[#44474B] leading-relaxed">
              {loads.length > 0 ? (
                <p>
                  Muat:{' '}
                  {loads
                    .map((cargo) => formatLoadCargoItem(cargo, orderMap))
                    .join(' · ')}
                </p>
              ) : null}
              {unloads.length > 0 ? (
                <p>
                  Bongkar:{' '}
                  {unloads
                    .map((cargo) => formatUnloadCargoItem(cargo, orderMap))
                    .join(' · ')}
                </p>
              ) : null}
            </div>
          )}
        </div>
      </div>
    )
  }

  const isRunningOrCompleted =
    selectedRec?.status === 'BERJALAN' || selectedRec?.status === 'SELESAI'
  const isApprovedOnly = selectedRec?.status === 'DISETUJUI'
  const showFullDecisionPanel =
    Boolean(selectedRec) && !isRunningOrCompleted && !isApprovedOnly

  return (
    <div className="space-y-6">
      {/* Header Halaman + Pill AI & Filter Status */}
      <header className="space-y-3">
        <h1 className="font-display font-bold text-[30px] lg:text-[34px] leading-[1.1] tracking-[-0.01em] text-[#141A21]">
          Rencana Pengiriman
        </h1>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <AiBadge text="AI merekomendasikan, Anda memutuskan" />
          </div>

          <div
            className="flex flex-wrap items-center gap-2"
            role="tablist"
            aria-label="Filter status rencana pengiriman"
          >
            {filterPills.map((pill) => {
              const isActive = activeTab === pill.id
              return (
                <button
                  key={pill.id}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  onClick={() => handleSelectTab(pill.id)}
                  className={[
                    'rounded-lg border px-4 py-1.5 text-xs font-medium transition-colors whitespace-nowrap',
                    isActive
                      ? 'bg-[#004E5E] text-white border-[#004E5E]'
                      : 'bg-white text-[#44474B] border-[#E2E8F0] hover:bg-[#F1F5F9]',
                  ].join(' ')}
                >
                  {pill.label}
                </button>
              )
            })}
          </div>
        </div>
      </header>

      {/* Pemilih ringkas jika terdapat > 1 rencana pada tab aktif */}
      {activeTabList.length > 1 ? (
        <div
          className="flex flex-wrap items-center gap-2"
          aria-label="Pilih rencana pengiriman"
        >
          <span className="text-xs font-medium text-[#44474B]">
            Pilih rencana:
          </span>
          {activeTabList.map((rec) => {
            const isSelected =
              selectedRec?.recommendation_id === rec.recommendation_id
            const meta = STATUS_BADGE_META[rec.status]
            return (
              <button
                key={rec.recommendation_id}
                type="button"
                onClick={() => {
                  clearReplanParam()
                  setUserSelectedRecId(rec.recommendation_id)
                }}
                className={[
                  'rounded-lg border px-3 py-1.5 text-xs transition-colors',
                  isSelected
                    ? 'border-[#004E5E] bg-[#E0F4F8] text-[#004E5E] font-semibold'
                    : 'border-[#E2E8F0] bg-white text-[#44474B] hover:bg-[#F1F5F9]',
                ].join(' ')}
              >
                <span className="font-mono">{rec.recommendation_id}</span> ·{' '}
                {formatWitaDate(rec.trip_date)} ({meta?.label || rec.status})
              </button>
            )
          })}
        </div>
      ) : null}

      {/* Konten Utama */}
      {isLoading ? (
        <div className="rounded-2xl border border-[#E2E8F0] bg-white p-6 text-sm text-[#44474B]">
          Memuat rencana pengiriman...
        </div>
      ) : !selectedRec ? (
        <div className="rounded-2xl border border-[#E2E8F0] bg-white p-6 space-y-2">
          <h2 className="font-display font-semibold text-lg text-[#141A21]">
            Belum ada rencana pada tab ini
          </h2>
          <p className="text-sm text-[#44474B] leading-relaxed">
            {activeTab === 'MENUNGGU'
              ? 'Semua rencana pengiriman sudah diproses atau belum ada draf baru dari sistem.'
              : activeTab === 'BERJALAN'
                ? 'Belum ada perjalanan truk yang sedang berlangsung. Setujui rencana dan tandai pesanan muatan hub Siap Dikirim untuk memberangkatkan armada.'
                : activeTab === 'SELESAI'
                  ? 'Belum ada perjalanan yang selesai. Majukan waktu simulasi di Kontrol Demo setelah truk berangkat.'
                  : 'Tidak ada rencana yang ditolak.'}
          </p>
        </div>
      ) : (
        <>
          {/* Grid Utama 2 Kolom Desktop (12 kolom: 7 kiri, 5 kanan) */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* KOLOM KIRI (7 kolom) */}
            <div className="lg:col-span-7 space-y-6">
              {/* Kartu Ringkasan & 6 KPI */}
              <section
                aria-label="Ringkasan rencana pengiriman"
                className="rounded-2xl border border-[#E2E8F0] bg-white p-6 space-y-5"
              >
                <div className="space-y-1.5">
                  <h2 className="font-display font-semibold text-[22px] leading-snug tracking-[-0.01em] text-[#141A21]">
                    <span className="font-mono text-[19px]">
                      {selectedRec.recommendation_id}
                    </span>{' '}
                    · {formatTripHeaderDate(selectedRec.trip_date)}
                  </h2>
                  <p className="text-xs text-[#44474B] leading-relaxed">
                    {selectedRec.created_by === 'SISTEM'
                      ? 'Dibuat otomatis oleh sistem'
                      : 'Disusun ulang pengelola'}{' '}
                    · pemicu:{' '}
                    {TRIGGER_LABELS[selectedRec.trigger] ||
                      selectedRec.trigger ||
                      '-'}{' '}
                    · berangkat{' '}
                    <span className="font-mono">
                      {formatClockDot(
                        selectedRec.dispatched_at || selectedRec.departure_time
                      )}
                    </span>{' '}
                    · perkiraan kembali{' '}
                    <span className="font-mono">
                      {formatClockDot(selectedRec.estimated_return_time)}
                    </span>{' '}
                    WITA
                  </p>
                  {statusMeta ? (
                    <div className="pt-1">
                      <span
                        className={[
                          'inline-flex items-center rounded-md px-2.5 py-1 text-xs font-semibold',
                          statusMeta.className,
                        ].join(' ')}
                      >
                        {statusMeta.label}
                      </span>
                    </div>
                  ) : null}
                </div>

                {/* Grid 3x2: 6 Kotak KPI */}
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                  <div className="rounded-xl bg-[#F1F5F9] border border-[#E2E8F0] px-4 py-3.5">
                    <p className="text-xs text-[#44474B]">Total jarak</p>
                    <p className="mt-1 font-display font-bold text-[22px] leading-tight text-[#141A21] tabular-nums">
                      {selectedRec.metrics?.total_distance_km ?? 0} km
                    </p>
                  </div>

                  <div className="rounded-xl bg-[#F1F5F9] border border-[#E2E8F0] px-4 py-3.5">
                    <p className="text-xs text-[#44474B]">Total biaya</p>
                    <p className="mt-1 font-display font-bold text-[22px] leading-tight text-[#141A21] tabular-nums">
                      {formatRupiah(selectedRec.metrics?.total_cost)}
                    </p>
                  </div>

                  <div className="rounded-xl bg-[#F1F5F9] border border-[#E2E8F0] px-4 py-3.5">
                    <p className="text-xs text-[#44474B]">Biaya per kg</p>
                    <p className="mt-1 font-display font-bold text-[22px] leading-tight text-[#141A21] tabular-nums">
                      {formatRupiah(selectedRec.metrics?.cost_per_kg)}
                    </p>
                  </div>

                  <div className="rounded-xl bg-[#F1F5F9] border border-[#E2E8F0] px-4 py-3.5">
                    <p className="text-xs text-[#44474B]">
                      Utilisasi berangkat
                    </p>
                    <p className="mt-1 font-display font-bold text-[22px] leading-tight text-[#141A21] tabular-nums">
                      {selectedRec.metrics?.outbound_load_utilization_percent ??
                        0}
                      %
                    </p>
                  </div>

                  <div className="rounded-xl bg-[#F1F5F9] border border-[#E2E8F0] px-4 py-3.5">
                    <p className="text-xs text-[#44474B]">Utilisasi pulang</p>
                    <p className="mt-1 font-display font-bold text-[22px] leading-tight text-[#141A21] tabular-nums">
                      {selectedRec.metrics?.return_load_utilization_percent ?? 0}
                      %
                    </p>
                  </div>

                  {/* Kotak ke-6: Hemat vs perjalanan terpisah (Ice Cyan + Deep Teal) */}
                  <div className="rounded-xl bg-[#E0F4F8] border border-[#BAE6FD] px-4 py-3.5">
                    <p className="text-xs font-medium text-[#004E5E] leading-snug">
                      Hemat vs perjalanan terpisah
                    </p>
                    <p className="mt-1 font-display font-bold text-[22px] leading-tight text-[#004E5E] tabular-nums">
                      {savingsDisplay}
                    </p>
                  </div>
                </div>
              </section>

              {/* Kartu Linimasa perjalanan dua arah */}
              <section
                aria-label="Linimasa perjalanan dua arah"
                className="rounded-2xl border border-[#E2E8F0] bg-white p-6 space-y-5"
              >
                <h2 className="font-display font-semibold text-[20px] leading-snug text-[#141A21]">
                  Linimasa perjalanan dua arah
                </h2>

                {/* Sub-bagian Berangkat (Outbound) */}
                <div className="space-y-3">
                  <h3 className="text-xs font-semibold text-[#141A21]">
                    Berangkat (Outbound)
                  </h3>
                  <div className="space-y-3">
                    {outboundStops.map((stop) =>
                      renderStopCard(stop, 'OUTBOUND')
                    )}
                  </div>
                </div>

                {/* Sub-bagian Pulang (Return) */}
                <div className="space-y-3 pt-1">
                  <h3 className="text-xs font-semibold text-[#141A21]">
                    Pulang (Return)
                  </h3>
                  <div className="space-y-3">
                    {returnStops.map((stop) => renderStopCard(stop, 'RETURN'))}
                  </div>
                </div>
              </section>
            </div>

            {/* KOLOM KANAN (5 kolom, kartu tersusun vertikal space-y-5) */}
            <div className="lg:col-span-5 space-y-5">
              {/* 1. Kendaraan sewa */}
              <section
                aria-label="Kendaraan sewa"
                className="rounded-2xl border border-[#E2E8F0] bg-white p-5 space-y-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <h2 className="font-display font-semibold text-[18px] leading-snug text-[#141A21]">
                    Kendaraan sewa
                  </h2>
                  <span className="font-mono text-xs font-semibold bg-[#E2E8F0] text-[#141A21] px-2.5 py-1 rounded-md shrink-0">
                    {selectedRec.vehicle?.vehicle_id || '-'}
                  </span>
                </div>
                <p className="text-xs leading-relaxed text-[#44474B]">
                  {selectedRec.vehicle ? (
                    <>
                      {selectedRec.vehicle.vehicle_type} ·{' '}
                      <span className="font-mono">
                        {selectedRec.vehicle.plate_number}
                      </span>{' '}
                      · {selectedRec.vehicle.vendor_name} · kapasitas{' '}
                      <span className="font-mono">
                        {formatWeight(selectedRec.vehicle.capacity_kg)}
                      </span>{' '}
                      · biaya dasar{' '}
                      <span className="font-mono">
                        {formatRupiah(selectedRec.vehicle.base_fee)}
                      </span>{' '}
                      +{' '}
                      <span className="font-mono">
                        {formatRupiah(selectedRec.vehicle.per_km_fee)}/km
                      </span>
                    </>
                  ) : (
                    'Informasi kendaraan tidak tersedia.'
                  )}
                </p>
              </section>

              {/* 2. Alasan AI */}
              <section
                aria-label="Alasan AI"
                className="rounded-2xl border border-[#E2E8F0] bg-white p-5 space-y-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <h2 className="font-display font-semibold text-[18px] leading-snug text-[#141A21]">
                    Alasan AI
                  </h2>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {selectedRec.is_fallback_mode ? (
                      <span className="text-[11px] font-semibold bg-[#FEF3C7] text-[#92400E] border border-[#FCD34D] px-2 py-0.5 rounded-md">
                        Mode cadangan
                      </span>
                    ) : null}
                    <span className="text-xs font-semibold bg-[#E2E8F0] text-[#141A21] px-2.5 py-1 rounded-md">
                      Ringkasan AI
                    </span>
                  </div>
                </div>
                <p className="text-xs leading-relaxed text-[#44474B]">
                  {selectedRec.ai_explanation ||
                    'Rute, biaya, dan kapasitas dihitung secara deterministik oleh sistem.'}
                </p>
                {selectedRec.is_fallback_mode ? (
                  <p className="rounded-xl bg-[#F1F5F9] border border-[#E2E8F0] px-3 py-2 text-[11px] leading-relaxed text-[#44474B]">
                    Mode cadangan aktif (tanpa LLM): perhitungan rute dan
                    penjelasan disusun menggunakan aturan deterministik.
                  </p>
                ) : null}
              </section>

              {/* 3. Jejak perhitungan sistem */}
              <section
                aria-label="Jejak perhitungan sistem"
                className="rounded-2xl border border-[#E2E8F0] bg-white p-5 space-y-3.5"
              >
                <h2 className="font-display font-semibold text-[18px] leading-snug text-[#141A21]">
                  Jejak perhitungan sistem
                </h2>

                {Array.isArray(selectedRec.tool_calls) &&
                selectedRec.tool_calls.length > 0 ? (
                  <ol className="space-y-2.5">
                    {selectedRec.tool_calls.map((tc) => {
                      const isOk = String(tc.status || '').toUpperCase() === 'OK'
                      return (
                        <li
                          key={`${tc.step}-${tc.tool_name}`}
                          className="rounded-xl border border-[#E2E8F0] bg-white px-3.5 py-3 flex items-center justify-between gap-3"
                        >
                          <div className="min-w-0">
                            <p className="font-mono text-xs font-semibold text-[#141A21] break-all">
                              {tc.step}. {tc.tool_name}
                            </p>
                            <p className="mt-0.5 text-xs leading-relaxed text-[#44474B]">
                              {tc.summary}
                            </p>
                          </div>
                          <span
                            className={[
                              'font-mono text-xs font-semibold px-2.5 py-1 rounded-md shrink-0 whitespace-nowrap',
                              isOk
                                ? 'bg-emerald-400/90 text-slate-950'
                                : 'bg-[#FEF3C7] text-[#92400E] border border-[#FCD34D]',
                            ].join(' ')}
                          >
                            {tc.status} · {tc.duration_ms} ms
                          </span>
                        </li>
                      )
                    })}
                  </ol>
                ) : (
                  <p className="text-xs text-[#44474B]">
                    Belum ada catatan pemanggilan tool.
                  </p>
                )}
              </section>

              {/* 4. Peringatan rencana */}
              <section
                aria-label="Peringatan rencana"
                className="rounded-2xl border border-[#E2E8F0] bg-white p-5 space-y-2.5"
              >
                <h2 className="font-display font-semibold text-[18px] leading-snug text-[#141A21]">
                  Peringatan rencana
                </h2>
                <div className="text-xs leading-relaxed text-[#44474B] space-y-2">
                  {Array.isArray(selectedRec.warnings) &&
                  selectedRec.warnings.length > 0 ? (
                    <ul className="space-y-1.5 text-[#141A21]">
                      {selectedRec.warnings.map((warning, idx) => (
                        <li key={idx}>{warning}</li>
                      ))}
                    </ul>
                  ) : !(
                      Array.isArray(selectedRec.unassigned_items) &&
                      selectedRec.unassigned_items.length > 0
                    ) ? (
                    <p>
                      Tidak ada peringatan. Semua muatan masuk rencana. Muatan
                      yang tidak terangkut akan tampil di sini beserta
                      alasannya.
                    </p>
                  ) : null}

                  {Array.isArray(selectedRec.unassigned_items) &&
                  selectedRec.unassigned_items.length > 0 ? (
                    <div
                      className={[
                        'space-y-1.5',
                        Array.isArray(selectedRec.warnings) &&
                        selectedRec.warnings.length > 0
                          ? 'pt-2 border-t border-[#E2E8F0]'
                          : '',
                      ].join(' ')}
                    >
                      <p className="font-semibold text-[#141A21]">
                        Item belum tertampung (
                        {selectedRec.unassigned_items.length}):
                      </p>
                      <ul className="list-disc pl-4 space-y-1">
                        {selectedRec.unassigned_items.map((item, idx) => (
                          <li key={`${item.type}-${item.id}-${idx}`}>
                            <span className="font-mono font-semibold text-[#141A21]">
                              {item.id}
                            </span>{' '}
                            ({item.type}): {item.reason}
                          </li>
                        ))}
                      </ul>
                    </div>
                  ) : null}
                </div>
              </section>

              {/* 5. Riwayat penyesuaian */}
              <section
                aria-label="Riwayat penyesuaian"
                className="rounded-2xl border border-[#E2E8F0] bg-white p-5 space-y-2.5"
              >
                <h2 className="font-display font-semibold text-[18px] leading-snug text-[#141A21]">
                  Riwayat penyesuaian
                </h2>

                {displayedDiscussionHistory.length > 0 ? (
                  <div className="space-y-2">
                    {displayedDiscussionHistory.map((entry, idx) => {
                      const isHub = entry.role === 'HUB'
                      return (
                        <div
                          key={`${entry.role}-${entry.timestamp || idx}-${idx}`}
                          className="text-xs leading-relaxed text-[#44474B]"
                        >
                          <p>
                            <span className="font-semibold text-[#141A21]">
                              {isHub ? 'Anda:' : 'AI:'}
                            </span>{' '}
                            {isHub ? `"${entry.message}"` : entry.message}
                          </p>
                          {entry.timestamp ? (
                            <p className="mt-0.5 font-mono text-[10px] text-[#64748B]">
                              {formatWitaDateTime(entry.timestamp)}
                            </p>
                          ) : null}
                        </div>
                      )
                    })}
                  </div>
                ) : (
                  <p className="text-xs leading-relaxed text-[#44474B]">
                    Belum ada penyesuaian. Setelah Anda menolak atau menyusun
                    ulang, alasan Anda dan pembaruan rute tampil di sini.
                  </p>
                )}
              </section>

              {/* State DISETUJUI: Kartu Keputusan Anda ringkas di kolom kanan */}
              {isApprovedOnly ? (
                <section
                  aria-label="Keputusan Anda"
                  className="rounded-2xl border border-[#E2E8F0] bg-white p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                >
                  <div className="space-y-1">
                    <h2 className="font-display font-semibold text-[18px] leading-snug text-[#141A21]">
                      Keputusan Anda
                    </h2>
                    <p className="text-xs leading-relaxed text-[#44474B]">
                      {hubDispatchCheck.notReadyOrderIds.length > 0
                        ? `Belum berstatus Siap Dikirim (muatan hub): ${hubDispatchCheck.notReadyOrderIds.join(', ')}. Tandai siap di menu Operasional.`
                        : 'Rencana disetujui. Berangkat bisa ditekan setelah semua pesanan muatan hub Siap Dikirim.'}
                    </p>
                  </div>
                  <Button
                    variant="primary"
                    size="sm"
                    loading={busyAction === 'dispatch'}
                    disabled={
                      !hubDispatchCheck.canDispatch || Boolean(busyAction)
                    }
                    onClick={handleDispatch}
                    className="rounded-xl px-5 py-2.5 text-xs font-semibold shrink-0"
                  >
                    Berangkat
                  </Button>
                </section>
              ) : null}
            </div>
          </div>

          {/* Panel Bawah Penuh: Keputusan Anda (State Menunggu persetujuan / Direvisi AI / Ditolak layak) */}
          {showFullDecisionPanel ? (
            <section
              aria-label="Keputusan Anda"
              className="rounded-2xl border border-[#E2E8F0] bg-white p-6 space-y-4"
            >
              <h2 className="font-display font-semibold text-[18px] leading-snug text-[#141A21]">
                Keputusan Anda
              </h2>

              {recoveryNoticeText ? (
                <div className="rounded-xl border border-[#FCD34D] bg-[#FEF3C7] px-4 py-3 text-xs leading-relaxed text-[#92400E]">
                  {recoveryNoticeText}
                </div>
              ) : null}

              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="replan-instruction-input"
                    className="block text-xs font-medium text-[#44474B]"
                  >
                    Instruksi untuk &quot;Susun Ulang&quot; (opsional)
                  </label>
                  {instruction.length > 0 ? (
                    <span className="font-mono text-[11px] text-[#44474B]">
                      {instruction.length}/300
                    </span>
                  ) : null}
                </div>
                <input
                  ref={instructionInputRef}
                  id="replan-instruction-input"
                  type="text"
                  maxLength={300}
                  disabled={!canEditOrRestorePlan || Boolean(busyAction)}
                  value={instruction}
                  onChange={(event) =>
                    setInstruction(String(event.target.value || '').slice(0, 300))
                  }
                  placeholder="Mis. utamakan pesanan hotel dan hindari tiba setelah pukul 12.00"
                  className="w-full h-11 rounded-xl border border-[#E2E8F0] bg-white px-3.5 text-sm text-[#141A21] placeholder:text-[#94A3B8] focus:outline-none focus:border-[#004E5E] disabled:bg-[#F1F5F9] disabled:opacity-60"
                />
              </div>

              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pt-1">
                {/* Tombol Kiri */}
                <div className="flex flex-wrap items-center gap-2.5">
                  <Button
                    variant="danger-outline"
                    size="sm"
                    disabled={!isEditableDraft || Boolean(busyAction)}
                    onClick={() => setIsRejectModalOpen(true)}
                    className="rounded-xl px-4 py-2.5 text-xs font-semibold border-[#AE2D3F]/35"
                  >
                    Tolak (pilih alasan)
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    loading={
                      isRecoverableRejectedPlan
                        ? busyAction === 'restore'
                        : busyAction === 'replan'
                    }
                    disabled={!canEditOrRestorePlan || Boolean(busyAction)}
                    onClick={
                      isRecoverableRejectedPlan
                        ? handleRestoreLastPlan
                        : handleReplan
                    }
                    className="rounded-xl px-4 py-2.5 text-xs font-semibold border-[#E2E8F0]"
                  >
                    {isRecoverableRejectedPlan
                      ? 'Pulihkan Rencana Terakhir'
                      : 'Susun Ulang'}
                  </Button>
                </div>

                {/* Catatan + Tombol Kanan */}
                <div className="flex flex-wrap items-center justify-end gap-2.5">
                  <p className="text-xs text-[#44474B] leading-relaxed max-w-md lg:text-right">
                    Berangkat aktif setelah disetujui dan semua pesanan muatan
                    hub berstatus Siap Dikirim.
                  </p>

                  <Button
                    variant="secondary"
                    size="sm"
                    loading={busyAction === 'dispatch'}
                    disabled={
                      !hubDispatchCheck.canDispatch || Boolean(busyAction)
                    }
                    onClick={handleDispatch}
                    className="rounded-xl px-4 py-2.5 text-xs font-semibold border-[#E2E8F0]"
                  >
                    Berangkat
                  </Button>

                  <Button
                    variant="primary"
                    size="sm"
                    loading={busyAction === 'approve'}
                    disabled={!canApprovePlan || Boolean(busyAction)}
                    onClick={handleApprove}
                    className="rounded-xl px-5 py-2.5 text-xs font-semibold"
                  >
                    Setujui Rencana
                  </Button>
                </div>
              </div>
            </section>
          ) : null}

          {/* Panel Bawah Penuh: Status perjalanan (State Berjalan / Selesai) */}
          {isRunningOrCompleted ? (
            <section
              aria-label="Status perjalanan"
              className="rounded-2xl border border-[#E2E8F0] bg-white p-6 space-y-1.5"
            >
              <h2 className="font-display font-semibold text-[18px] leading-snug text-[#141A21]">
                Status perjalanan
              </h2>
              <p className="text-xs leading-relaxed text-[#44474B]">
                {selectedRec.status === 'BERJALAN'
                  ? 'Truk dalam perjalanan. Status pemberhentian diperbarui saat jam simulasi maju.'
                  : 'Rencana selesai. Truk sudah kembali ke hub. Pesanan selesai setelah pembeli mengonfirmasi.'}
              </p>
            </section>
          ) : null}
        </>
      )}

      {/* Modal Tolak Rencana */}
      {isRejectModalOpen && selectedRec ? (
        <RejectRecommendationModal
          recommendation={selectedRec}
          onClose={() => setIsRejectModalOpen(false)}
          onRejected={handleRejected}
          showToast={showToast}
          handleApiError={handleApiError}
        />
      ) : null}
    </div>
  )
}
