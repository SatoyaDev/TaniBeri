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
        'rounded-lg px-4 py-2.5 flex items-center gap-2.5 text-sm border',
        isCritical
          ? 'bg-[#FDEAE9] border-[#AE2D3F]/40 text-[#AE2D3F]'
          : 'bg-[#FEF3C7] border-[#E0C68C] text-[#78350F]',
        className,
      ]
        .filter(Boolean)
        .join(' ')}
    >
      <AlertTriangle
        aria-hidden="true"
        className={[
          'w-4 h-4 shrink-0',
          isCritical ? 'text-[#AE2D3F]' : 'text-[#B45309]',
        ].join(' ')}
      />
      <p className="text-[13px] sm:text-sm font-medium leading-snug">
        {message}
      </p>
    </div>
  )
}
