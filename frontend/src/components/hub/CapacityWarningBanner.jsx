import { AlertTriangle } from 'lucide-react'

function isCriticalCapacityMessage(message) {
  const normalized = String(message || '').toLowerCase()
  if (normalized.includes('hampir penuh')) {
    return false
  }
  return (
    normalized.includes('100%') ||
    normalized.includes('sudah penuh') ||
    normalized.includes('kapasitas penuh') ||
    normalized.includes('penuh:') ||
    normalized.includes('sisa 0 kg') ||
    normalized.includes('tidak tersisa') ||
    normalized.includes('kritis')
  )
}

/**
 * Banner peringatan kapasitas cold storage dari field top-level `capacity_warning`
 * pada respons GET /api/environment (§5.8). Teks ditampilkan apa adanya tanpa diurai.
 */
export default function CapacityWarningBanner({ message, className = '' }) {
  if (typeof message !== 'string' || !message.trim()) {
    return null
  }

  const isCritical = isCriticalCapacityMessage(message)

  return (
    <div
      role="alert"
      className={[
        'rounded-lg px-4 py-3 flex items-start gap-3 text-[13px] border',
        isCritical
          ? 'bg-[#FCEBED] border-[#AE2D3F] text-[#AE2D3F]'
          : 'bg-[#FFF5DB] border-[#8C5705] text-[#8C5705]',
        className,
      ]
        .filter(Boolean)
        .join(' ')}
    >
      <AlertTriangle
        aria-hidden="true"
        className={[
          'w-4 h-4 shrink-0 mt-0.5',
          isCritical ? 'text-[#AE2D3F]' : 'text-[#8C5705]',
        ].join(' ')}
      />
      <p className="text-[13px] font-semibold leading-snug">
        {message}
      </p>
    </div>
  )
}
