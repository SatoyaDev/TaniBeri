import { useEffect } from 'react'
import { AlertTriangle } from 'lucide-react'
import { formatWeight } from '../../../utils/formatters'
import Button from '../../ui/Button'

/**
 * Menghitung total berat pesanan (kg) dari seluruh batch_items,
 * memakai actual_kg jika sudah ditimbang ulang.
 */
function getTaskTotalKg(task) {
  const items = Array.isArray(task?.batch_items) ? task.batch_items : []
  const total = items.reduce((sum, item) => {
    const kg =
      item.actual_kg !== null && item.actual_kg !== undefined
        ? Number(item.actual_kg)
        : Number(item.expected_kg || 0)
    return sum + (Number.isFinite(kg) ? kg : 0)
  }, 0)
  return Math.round((total + Number.EPSILON) * 100) / 100
}

/**
 * Sheet/Modal Konfirmasi Keberangkatan Pengiriman (tema Berry Slate).
 */
export default function DispatchConfirmSheet({
  group,
  loading = false,
  onConfirm,
  onClose,
}) {
  useEffect(() => {
    const onKeyDown = (event) => {
      if (event.key === 'Escape' && !loading) {
        onClose()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [onClose, loading])

  if (!group) {
    return null
  }

  const tasks = Array.isArray(group.tasks) ? group.tasks : []

  return (
    <div
      className="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-[#141A21]/50 md:p-4 overflow-y-auto"
      onClick={() => {
        if (!loading) {
          onClose()
        }
      }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="dispatch-confirm-sheet-title"
    >
      <div
        className="w-full md:max-w-lg max-h-[90vh] overflow-y-auto rounded-t-3xl md:rounded-2xl border border-[#E2E8F0] bg-white px-5 pt-3 pb-6 md:p-7 shadow-2xl md:my-auto"
        onClick={(event) => event.stopPropagation()}
      >
        {/* Drag handle mobile */}
        <div
          aria-hidden="true"
          className="mx-auto mb-4 h-1 w-10 rounded-full bg-[#CBD5E1] md:hidden"
        />

        <div className="space-y-5">
          {/* Judul & subteks */}
          <div className="space-y-1.5">
            <h2
              id="dispatch-confirm-sheet-title"
              className="font-display font-bold text-[24px] leading-tight tracking-[-0.01em] text-[#141A21]"
            >
              Konfirmasi: pesanan sudah dikirim?
            </h2>
            <p className="text-xs sm:text-sm leading-relaxed text-[#44474B]">
              {tasks.length} pesanan akan ditandai Sedang Dikirim dan pembeli
              melihat statusnya menjadi Dikirim.
            </p>
          </div>

          {/* Daftar ringkas pesanan dalam rencana terpilih */}
          <div className="space-y-2.5">
            {tasks.map((task) => {
              const totalKg = getTaskTotalKg(task)
              return (
                <div
                  key={`confirm-dispatch-${task.order_id}`}
                  className="rounded-xl border border-[#E2E8F0] bg-[#F1F5F9] px-4 py-3 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0 space-y-0.5">
                    <p className="font-mono text-xs sm:text-sm font-semibold text-[#141A21] truncate">
                      {task.order_id} · {formatWeight(totalKg)}
                    </p>
                    <p className="text-xs text-[#44474B] truncate">
                      {task.destination_name}
                    </p>
                  </div>
                  <span className="text-xs font-semibold text-[#004E5E] shrink-0">
                    Siap dikirim
                  </span>
                </div>
              )
            })}
          </div>

          {/* Kotak peringatan amber */}
          <div className="rounded-xl border border-[#FCD34D] bg-[#FEF3C7] p-3.5 flex items-start gap-2.5 text-[#92400E]">
            <AlertTriangle
              className="w-4 h-4 shrink-0 mt-0.5 text-[#B45309]"
              aria-hidden="true"
            />
            <p className="text-xs leading-relaxed">
              <span className="font-semibold">Peringatan:</span> Pastikan truk
              benar-benar sudah berangkat membawa semua pesanan ini.
            </p>
          </div>

          {/* Footer tombol */}
          <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2.5 pt-1">
            <Button
              type="button"
              variant="secondary"
              disabled={loading}
              onClick={onClose}
              className="w-full sm:w-auto rounded-xl px-5 py-2.5 text-xs font-semibold border-[#E2E8F0]"
            >
              Batal
            </Button>
            <Button
              type="button"
              variant="primary"
              loading={loading}
              disabled={loading || group.trip_status !== 'DISETUJUI'}
              onClick={onConfirm}
              className="w-full sm:w-auto rounded-xl px-5 py-2.5 text-xs font-semibold"
            >
              Ya, Pesanan Sudah Dikirim
            </Button>
          </div>
        </div>
      </div>
    </div>
  )
}
