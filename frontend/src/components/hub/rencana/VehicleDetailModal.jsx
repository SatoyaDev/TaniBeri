import { useEffect, useState } from 'react'
import Button from '../../ui/Button'
import {
  formatRupiah,
  formatWeight,
  roundWeight,
} from '../../../utils/formatters'

function formatWeightNumberOnly(kg) {
  const numericValue = Number(kg)
  if (!Number.isFinite(numericValue)) {
    return '0'
  }
  return roundWeight(numericValue).toLocaleString('id-ID', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  })
}

/**
 * Modal "Detail Armada" (tema Berry Slate, z-50 di bawah ResetDemoOverlay z-[55]).
 * Menampilkan spesifikasi kendaraan, blok perkiraan rencana, peringatan/unassigned_items,
 * dan konfirmasi eksplisit bila pengguna memilih armada dengan muatan tidak terangkut.
 */
export default function VehicleDetailModal({
  option,
  totalDemandKg = null,
  isReadOnly = false,
  busy = false,
  initialConfirmUnassigned = false,
  onClose,
  onConfirmUse,
}) {
  const [confirmingUnassigned, setConfirmingUnassigned] = useState(
    Boolean(initialConfirmUnassigned)
  )

  useEffect(() => {
    const onKeyDown = (event) => {
      if (event.key === 'Escape' && !busy) {
        onClose?.()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [onClose, busy])

  if (!option?.vehicle) {
    return null
  }

  const { vehicle } = option
  const isCurrent = Boolean(option.is_current)
  const isAvailable = option.is_available !== false
  const isReadOnlyOther = Boolean(option.is_read_only_other)
  const warnings = Array.isArray(option.warnings) ? option.warnings : []
  const unassignedItems = Array.isArray(option.unassigned_items)
    ? option.unassigned_items
    : []

  const carriedKg = Number(option.carried_kg || 0)
  const hasEstimate =
    !isReadOnlyOther &&
    isAvailable &&
    option.total_cost !== null &&
    option.total_cost !== undefined &&
    carriedKg > 0

  const showUseButton = !isReadOnly && !isCurrent
  const canUse = hasEstimate && !busy
  const hasUnassigned = !isReadOnlyOther && unassignedItems.length > 0

  const carriedSummaryText = (() => {
    if (!isAvailable) {
      return '-'
    }
    if (
      totalDemandKg !== null &&
      totalDemandKg !== undefined &&
      Number(totalDemandKg) > 0
    ) {
      const denom = Math.max(Number(totalDemandKg), carriedKg)
      return `${formatWeightNumberOnly(carriedKg)} dari ${formatWeight(denom)}`
    }
    if (carriedKg > 0 && unassignedItems.length === 0) {
      return `${formatWeightNumberOnly(carriedKg)} dari ${formatWeight(carriedKg)}`
    }
    return formatWeight(carriedKg)
  })()

  const handleUseClick = () => {
    if (!canUse) {
      return
    }
    if (hasUnassigned && !confirmingUnassigned) {
      setConfirmingUnassigned(true)
      return
    }
    onConfirmUse?.(option)
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#141A21]/50 p-4 overflow-y-auto"
      onClick={() => {
        if (!busy) {
          onClose?.()
        }
      }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="vehicle-detail-modal-title"
    >
      <div
        className="w-full max-w-[480px] rounded-2xl border border-[#E2E8F0] bg-white p-5 sm:p-7 shadow-2xl my-auto space-y-5"
        onClick={(event) => event.stopPropagation()}
      >
        {/* Header */}
        <div>
          <h2
            id="vehicle-detail-modal-title"
            className="font-display font-bold text-[24px] sm:text-[26px] leading-tight tracking-[-0.01em] text-[#141A21]"
          >
            Detail Armada
          </h2>
          <p className="mt-1 font-mono text-xs font-medium text-[#44474B]">
            {vehicle.vehicle_id}
          </p>
        </div>

        {/* Spesifikasi Kendaraan */}
        <dl className="space-y-2.5 text-[13px]">
          <div className="flex items-start justify-between gap-4">
            <dt className="text-[#44474B] shrink-0">Jenis kendaraan</dt>
            <dd className="font-semibold text-[#141A21] text-right break-words">
              {vehicle.vehicle_type}
            </dd>
          </div>
          <div className="flex items-start justify-between gap-4">
            <dt className="text-[#44474B] shrink-0">Nomor polisi</dt>
            <dd className="font-mono font-semibold text-[#141A21] text-right">
              {vehicle.plate_number}
            </dd>
          </div>
          <div className="flex items-start justify-between gap-4">
            <dt className="text-[#44474B] shrink-0">Mitra sewa</dt>
            <dd className="font-semibold text-[#141A21] text-right break-words">
              {vehicle.vendor_name}
            </dd>
          </div>
          <div className="flex items-start justify-between gap-4">
            <dt className="text-[#44474B] shrink-0">Kapasitas</dt>
            <dd className="font-mono font-semibold text-[#141A21] text-right">
              {formatWeight(vehicle.capacity_kg)}
            </dd>
          </div>
          <div className="flex items-start justify-between gap-4">
            <dt className="text-[#44474B] shrink-0">Box termal</dt>
            <dd className="font-semibold text-[#141A21] text-right">
              {vehicle.has_thermal_box ? 'Ya' : 'Tidak'}
            </dd>
          </div>
          <div className="flex items-start justify-between gap-4">
            <dt className="text-[#44474B] shrink-0">Biaya dasar</dt>
            <dd className="font-mono font-semibold text-[#141A21] text-right">
              {formatRupiah(vehicle.base_fee)} +{' '}
              {formatRupiah(vehicle.per_km_fee)}/km
            </dd>
          </div>
        </dl>

        {/* Blok Perkiraan untuk rencana ini */}
        <div className="rounded-xl bg-[#F1F5F9] p-4 space-y-2.5">
          <p className="text-[13px] font-semibold text-[#141A21]">
            Perkiraan untuk rencana ini
          </p>

          {isReadOnlyOther ? (
            <p className="text-xs leading-relaxed text-[#44474B]">
              Perkiraan biaya dan muatan untuk armada pembanding hanya tersedia
              saat rencana masih berstatus draf yang dapat diubah.
            </p>
          ) : !isAvailable ? (
            <div className="space-y-2 text-[13px]">
              <div className="flex items-center justify-between gap-4">
                <span className="text-[#44474B]">Total biaya</span>
                <span className="font-mono font-semibold text-[#64748B]">-</span>
              </div>
              <div className="flex items-center justify-between gap-4">
                <span className="text-[#44474B]">Biaya per kg</span>
                <span className="font-mono font-semibold text-[#64748B]">-</span>
              </div>
              <div className="flex items-center justify-between gap-4">
                <span className="text-[#44474B]">Muatan terangkut</span>
                <span className="font-mono font-semibold text-[#64748B]">
                  {carriedSummaryText}
                </span>
              </div>
              <p className="pt-1 text-xs leading-relaxed text-[#64748B]">
                Armada ini sedang tidak tersedia pada tanggal rencana pengiriman.
              </p>
            </div>
          ) : !hasEstimate ? (
            <div className="space-y-2 text-[13px]">
              <div className="flex items-center justify-between gap-4">
                <span className="text-[#44474B]">Total biaya</span>
                <span className="font-mono font-semibold text-[#64748B]">-</span>
              </div>
              <div className="flex items-center justify-between gap-4">
                <span className="text-[#44474B]">Biaya per kg</span>
                <span className="font-mono font-semibold text-[#64748B]">-</span>
              </div>
              <div className="flex items-center justify-between gap-4">
                <span className="text-[#44474B]">Muatan terangkut</span>
                <span className="font-mono font-semibold text-[#141A21]">
                  {carriedSummaryText}
                </span>
              </div>
              <p className="pt-1 text-xs leading-relaxed text-[#8C5705]">
                Kapasitas armada ini tidak mencukupi untuk mengangkut muatan
                pada rencana ini.
              </p>
            </div>
          ) : (
            <dl className="space-y-2 text-[13px] tabular-nums">
              <div className="flex items-center justify-between gap-4">
                <dt className="text-[#44474B]">
                  Total biaya ({option.total_distance_km ?? 0} km)
                </dt>
                <dd className="font-mono font-semibold text-[#141A21]">
                  {formatRupiah(option.total_cost)}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-4">
                <dt className="text-[#44474B]">
                  Biaya per kg ({formatWeight(carriedKg)})
                </dt>
                <dd className="font-mono font-semibold text-[#141A21]">
                  {formatRupiah(option.cost_per_kg)}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-4">
                <dt className="text-[#44474B]">Muatan terangkut</dt>
                <dd className="font-mono font-semibold text-[#141A21]">
                  {carriedSummaryText}
                </dd>
              </div>
            </dl>
          )}
        </div>

        {/* Peringatan armada (warnings) */}
        {!isReadOnlyOther && warnings.length > 0 ? (
          <div className="rounded-xl border border-[#E0C68C] bg-[#FFF5DB] p-3.5 space-y-1.5">
            <p className="text-xs font-semibold text-[#6B4005]">
              Peringatan armada
            </p>
            <ul className="space-y-1 text-xs leading-relaxed text-[#6B4005]">
              {warnings.map((warning, idx) => (
                <li key={idx}>• {warning}</li>
              ))}
            </ul>
          </div>
        ) : null}

        {/* Muatan tidak terangkut (unassigned_items) */}
        {hasUnassigned ? (
          <div className="rounded-xl border border-[#AE2D3F]/25 bg-[#FDEAE9] p-3.5 space-y-2">
            <p className="text-xs font-semibold text-[#8C1D2D]">
              Muatan tidak terangkut ({unassignedItems.length})
            </p>
            <div className="space-y-1.5">
              {unassignedItems.map((item, idx) => (
                <div
                  key={`${item.type || 'ITEM'}-${item.id || idx}-${idx}`}
                  className="text-xs leading-snug text-[#8C1D2D]"
                >
                  <span className="font-mono font-semibold">{item.id}</span>
                  {item.reason ? ` — ${item.reason}` : ''}
                </div>
              ))}
            </div>
          </div>
        ) : null}

        {/* Konfirmasi eksplisit bila pengguna ingin memakai armada dengan unassigned_items */}
        {confirmingUnassigned && showUseButton && hasUnassigned ? (
          <div className="rounded-xl border border-[#D9A633] bg-[#FFF5DB] p-3.5 text-xs leading-relaxed text-[#6B4005]">
            <span className="font-semibold">Konfirmasi ganti armada:</span>{' '}
            Dengan memilih {vehicle.vehicle_id} ({vehicle.vehicle_type}),
            sebanyak{' '}
            <span className="font-semibold">
              {unassignedItems.length} muatan di atas tidak akan terangkut
            </span>{' '}
            pada rencana baru. Tetap lanjutkan?
          </div>
        ) : null}

        {/* Footer Tombol */}
        <div
          className={[
            'pt-1 flex items-center justify-end gap-2.5',
            showUseButton ? 'flex-wrap sm:flex-nowrap' : '',
          ].join(' ')}
        >
          {confirmingUnassigned && showUseButton && hasUnassigned ? (
            <>
              <Button
                variant="secondary"
                size="sm"
                disabled={busy}
                onClick={() => setConfirmingUnassigned(false)}
                className="rounded-xl px-4 py-2.5 text-xs font-semibold border-[#E2E8F0]"
              >
                Batal
              </Button>
              <Button
                variant="teal"
                size="sm"
                loading={busy}
                disabled={!canUse}
                onClick={handleUseClick}
                className="rounded-xl px-5 py-2.5 text-xs font-semibold"
              >
                Tetap pakai armada ini
              </Button>
            </>
          ) : (
            <>
              <Button
                variant="secondary"
                size="sm"
                disabled={busy}
                onClick={onClose}
                className="rounded-xl px-5 py-2.5 text-xs font-semibold border-[#E2E8F0]"
              >
                Tutup
              </Button>
              {showUseButton ? (
                <Button
                  variant="teal"
                  size="sm"
                  loading={busy}
                  disabled={!canUse}
                  onClick={handleUseClick}
                  className="rounded-xl px-5 py-2.5 text-xs font-semibold"
                >
                  Pakai armada ini
                </Button>
              ) : null}
            </>
          )}
        </div>
      </div>
    </div>
  )
}
