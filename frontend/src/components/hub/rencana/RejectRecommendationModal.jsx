import { useEffect, useState } from 'react'
import { Loader2 } from 'lucide-react'
import { rejectRecommendation } from '../../../services/api'
import Button from '../../ui/Button'

const DEFAULT_QUICK_REASONS = [
  'Biaya terlalu mahal',
  'Jadwal berangkat tidak cocok',
  'Urutan pemberhentian kurang sesuai',
  'Kapasitas atau jenis kendaraan kurang sesuai',
]

/**
 * Modal penolakan rencana pengiriman AI (tema Berry Slate).
 * Mengirim alasan cepat atau alasan kustom (1–300 karakter) ke endpoint reject.
 */
export default function RejectRecommendationModal({
  recommendation,
  onClose,
  onRejected,
  showToast,
  handleApiError,
}) {
  const quickReasons =
    Array.isArray(recommendation?.quick_reject_reasons) &&
    recommendation.quick_reject_reasons.length > 0
      ? recommendation.quick_reject_reasons
      : DEFAULT_QUICK_REASONS

  const [selectedQuickReason, setSelectedQuickReason] = useState(
    quickReasons[0] || ''
  )
  const [customReason, setCustomReason] = useState('')
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    const onKeyDown = (event) => {
      if (event.key === 'Escape' && !submitting) {
        onClose()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [onClose, submitting])

  if (!recommendation) {
    return null
  }

  const trimmedCustom = customReason.trim()
  const finalReason = trimmedCustom || selectedQuickReason.trim()
  const isReasonValid = finalReason.length >= 1 && finalReason.length <= 300

  const handleSelectQuick = (reason) => {
    if (submitting) {
      return
    }
    setSelectedQuickReason(reason)
    setCustomReason('')
  }

  const handleCustomChange = (event) => {
    const value = String(event.target.value || '').slice(0, 300)
    setCustomReason(value)
    if (value.trim().length > 0) {
      setSelectedQuickReason('')
    }
  }

  const handleSubmit = async (event) => {
    event.preventDefault()

    if (!isReasonValid) {
      showToast(
        'Pilih salah satu alasan cepat atau tulis alasan Anda (1–300 karakter).',
        'error'
      )
      return
    }

    setSubmitting(true)
    try {
      const updatedRec = await rejectRecommendation(
        recommendation.recommendation_id,
        finalReason
      )
      await onRejected(updatedRec)
      if (updatedRec?.status === 'DIREVISI_AI') {
        showToast(
          `Rencana ${recommendation.recommendation_id} telah direvisi AI berdasarkan alasan Anda.`,
          'success'
        )
      } else if (updatedRec?.status === 'DITOLAK' && updatedRec?.cargo_held) {
        showToast(
          `Rencana ${recommendation.recommendation_id} ditolak dan muatan ditahan. Gunakan tombol Susun Ulang untuk menyusun rencana baru.`,
          'info',
          6500
        )
      } else if (updatedRec?.status === 'DITOLAK') {
        showToast(
          `Rencana ${recommendation.recommendation_id} ditolak. Anda dapat menyusun ulang rencana jika diperlukan.`,
          'info',
          6000
        )
      } else {
        showToast(
          `Penolakan rencana ${recommendation.recommendation_id} berhasil dicatat.`,
          'info'
        )
      }
      onClose()
    } catch (error) {
      handleApiError(error)
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#141A21]/50 p-4 overflow-y-auto"
      onClick={() => {
        if (!submitting) {
          onClose()
        }
      }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="reject-plan-modal-title"
    >
      <div
        className="w-full max-w-lg rounded-2xl border border-[#E2E8F0] bg-white p-6 sm:p-7 shadow-2xl my-auto"
        onClick={(event) => event.stopPropagation()}
      >
        <form onSubmit={handleSubmit} className="space-y-5">
          {/* Header */}
          <div>
            <h2
              id="reject-plan-modal-title"
              className="font-display font-bold text-[26px] leading-tight tracking-[-0.01em] text-[#141A21]"
            >
              Tolak Rencana
            </h2>
            <p className="mt-1 font-mono text-xs text-[#44474B]">
              {recommendation.recommendation_id} · pilih satu alasan
            </p>
          </div>

          {/* Daftar Opsi Radio Alasan Cepat */}
          <div
            className="space-y-3"
            role="radiogroup"
            aria-label="Alasan cepat penolakan"
          >
            {quickReasons.map((reason) => {
              const isSelected = selectedQuickReason === reason
              return (
                <button
                  key={reason}
                  type="button"
                  role="radio"
                  aria-checked={isSelected}
                  disabled={submitting}
                  onClick={() => handleSelectQuick(reason)}
                  className="w-full flex items-center gap-3 py-1 text-left text-sm text-[#141A21] hover:text-[#0F172A] transition-colors disabled:opacity-50"
                >
                  <span
                    aria-hidden="true"
                    className={[
                      'w-[18px] h-[18px] rounded-full shrink-0 transition-colors',
                      isSelected
                        ? 'border-[5px] border-[#AE2D3F] bg-white'
                        : 'border border-[#94A3B8] bg-white',
                    ].join(' ')}
                  />
                  <span className={isSelected ? 'font-medium' : 'font-normal'}>
                    {reason}
                  </span>
                </button>
              )
            })}
          </div>

          {/* Input Alasan Lain */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="reject-custom-reason"
                className="block text-xs font-medium text-[#44474B]"
              >
                Atau tulis alasan lain (maks. 300 karakter)
              </label>
              {customReason.length > 0 ? (
                <span className="font-mono text-[11px] text-[#44474B]">
                  {customReason.length}/300
                </span>
              ) : null}
            </div>
            <input
              id="reject-custom-reason"
              type="text"
              maxLength={300}
              disabled={submitting}
              value={customReason}
              onChange={handleCustomChange}
              placeholder="Tulis alasan di sini"
              className="w-full h-11 rounded-xl border border-[#E2E8F0] bg-white px-3.5 text-sm text-[#141A21] placeholder:text-[#94A3B8] focus:outline-none focus:border-[#004E5E] disabled:bg-[#F1F5F9] disabled:opacity-60"
            />
          </div>

          {/* Indikator proses panjang agen AI (~45 detik) */}
          {submitting ? (
            <div
              role="status"
              aria-live="polite"
              className="rounded-xl border border-[#BAE6FD] bg-[#F0F9FF] px-3.5 py-3 flex items-start gap-2.5 text-xs leading-relaxed text-[#004E5E]"
            >
              <Loader2
                aria-hidden="true"
                className="w-4 h-4 shrink-0 mt-0.5 animate-spin text-[#004E5E]"
              />
              <span>
                Agen AI sedang mengevaluasi alasan Anda dan menyusun alternatif
                rute. Proses ini dapat memakan waktu hingga ~45 detik.
              </span>
            </div>
          ) : null}

          {/* Footer Tombol */}
          <div className="pt-1 flex items-center justify-end gap-2.5">
            <Button
              variant="secondary"
              size="sm"
              disabled={submitting}
              onClick={onClose}
              className="rounded-xl px-5 py-2.5 text-xs font-semibold border-[#E2E8F0]"
            >
              Batal
            </Button>
            <Button
              type="submit"
              variant="primary"
              size="sm"
              loading={submitting}
              disabled={submitting || !isReasonValid}
              className="rounded-xl px-5 py-2.5 text-xs font-semibold"
            >
              {submitting ? 'Memproses AI...' : 'Kirim Penolakan'}
            </Button>
          </div>
        </form>
      </div>
    </div>
  )
}
