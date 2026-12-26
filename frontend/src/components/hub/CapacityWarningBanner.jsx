import { AlertTriangle } from 'lucide-react'

/**
 * Banner peringatan kapasitas cold storage dari field top-level `capacity_warning`
 * pada respons GET /api/environment (§5.8). Teks ditampilkan apa adanya tanpa diurai.
 */
export default function CapacityWarningBanner({ message, className = '' }) {
  if (typeof message !== 'string' || !message.trim()) {
    return null
  }

  return (
    <div
      role="alert"
      className={[
        'rounded-xl border border-[#AE2D3F]/30 bg-[#FDEAE9] px-4 py-3 flex items-start sm:items-center gap-3',
        className,
      ]
        .filter(Boolean)
        .join(' ')}
    >
      <span className="inline-flex items-center gap-1.5 rounded-md bg-[#AE2D3F] px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wide text-white shrink-0 mt-0.5 sm:mt-0">
        <AlertTriangle aria-hidden="true" className="w-3.5 h-3.5" />
        Peringatan Kapasitas
      </span>
      <p className="text-xs sm:text-sm leading-relaxed text-[#141A21]">
        {message}
      </p>
    </div>
  )
}
