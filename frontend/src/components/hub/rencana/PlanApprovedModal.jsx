import { useEffect } from 'react'
import { ArrowRight, CheckCircle2, Truck } from 'lucide-react'
import { formatRupiah, formatWitaDate } from '../../../utils/formatters'
import Button from '../../ui/Button'

/**
 * Kartu konfirmasi tengah layar setelah pengelola menyetujui rencana pengiriman.
 * Seluruh styling warna dipusatkan memakai token tema CSS agar mudah di-retheme.
 */
export default function PlanApprovedModal({ plan, onClose }) {
  useEffect(() => {
    if (!plan) {
      return undefined
    }
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        onClose()
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [plan, onClose])

  if (!plan) {
    return null
  }

  const vehicle = plan.vehicle || null
  const vehicleTitle = vehicle
    ? [vehicle.vehicle_type, vehicle.vendor_name].filter(Boolean).join(' · ')
    : 'Armada terjadwal'
  const plateNumber = vehicle?.plate_number || null
  const stopsCount = Array.isArray(plan.stops) ? plan.stops.length : 0
  const totalCost = plan.metrics?.total_cost

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="plan-approved-modal-title"
      aria-describedby="plan-approved-modal-desc"
      onClick={onClose}
      className="tb-modal-backdrop fixed inset-0 z-[58] flex items-center justify-center bg-[var(--text-primary)]/55 backdrop-blur-[2px] p-4 overflow-y-auto"
    >
      <div
        onClick={(event) => event.stopPropagation()}
        className="tb-modal-card w-full max-w-[440px] max-h-[calc(100dvh-2rem)] overflow-y-auto rounded-2xl border border-[var(--border)] bg-[var(--bg-surface)] p-6 sm:p-7 shadow-2xl my-auto text-center space-y-5"
      >
        <div className="space-y-3">
          <div className="mx-auto inline-flex h-14 w-14 items-center justify-center rounded-full bg-[var(--info-bg)] text-[var(--teal)] ring-8 ring-[var(--info-bg)]/55">
            <CheckCircle2 aria-hidden="true" className="w-7 h-7" strokeWidth={2.25} />
          </div>

          <div className="space-y-1.5">
            <h2
              id="plan-approved-modal-title"
              className="font-display font-bold text-[24px] leading-tight tracking-[-0.01em] text-[var(--text-primary)]"
            >
              Rencana Pengiriman Disetujui
            </h2>
            <p
              id="plan-approved-modal-desc"
              className="text-[13px] leading-relaxed text-[var(--text-secondary)]"
            >
              Rencana siap dijalankan. Tandai pesanan muatan hub sebagai Siap
              Dikirim di halaman Operasional sebelum armada diberangkatkan.
            </p>
          </div>
        </div>

        {/* Ringkasan singkat rencana & armada */}
        <div className="rounded-xl border border-[var(--border)] bg-[var(--bg-subtle)] p-4 text-left space-y-2.5">
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="text-[var(--text-secondary)]">Kode rencana</span>
            <span className="font-mono font-semibold text-[var(--text-primary)]">
              {plan.recommendation_id}
            </span>
          </div>

          {plan.trip_date ? (
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="text-[var(--text-secondary)]">Tanggal kirim</span>
              <span className="font-medium text-[var(--text-primary)]">
                {formatWitaDate(plan.trip_date)}
              </span>
            </div>
          ) : null}

          <div className="flex items-start justify-between gap-3 text-xs pt-2 border-t border-[var(--border)]/80">
            <span className="inline-flex items-center gap-1.5 text-[var(--text-secondary)] shrink-0">
              <Truck aria-hidden="true" className="w-3.5 h-3.5 text-[var(--teal)]" />
              <span>Armada</span>
            </span>
            <span className="font-medium text-[var(--text-primary)] text-right leading-snug">
              {vehicleTitle}
              {plateNumber ? (
                <span className="block font-mono text-[11px] text-[var(--text-secondary)]">
                  {plateNumber}
                </span>
              ) : null}
            </span>
          </div>

          <div className="flex items-center justify-between gap-2 text-xs pt-2 border-t border-[var(--border)]/80">
            <span className="text-[var(--text-secondary)]">Rute &amp; biaya</span>
            <span className="font-mono font-semibold text-[var(--text-primary)]">
              {stopsCount} stop
              {totalCost !== null && totalCost !== undefined
                ? ` · ${formatRupiah(totalCost)}`
                : ''}
            </span>
          </div>
        </div>

        {/* Tombol Tutup & Pintas Lihat Operasional */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-0.5">
          <Button
            type="button"
            variant="secondary"
            fullWidth
            onClick={onClose}
            className="rounded-xl py-2.5 text-[13px] font-semibold"
          >
            Tutup
          </Button>
          <Button
            variant="primary"
            fullWidth
            to="/hub/operasional"
            onClick={onClose}
            className="rounded-xl py-2.5 text-[13px] font-semibold"
          >
            <span>Lihat Operasional</span>
            <ArrowRight aria-hidden="true" className="w-4 h-4" />
          </Button>
        </div>
      </div>
    </div>
  )
}
