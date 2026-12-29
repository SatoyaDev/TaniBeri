import { ArrowLeft } from 'lucide-react'

/**
 * Tombol kembali berbasis riwayat halaman internal per peran (Berry Slate).
 * Tidak merender DOM apa pun bila riwayat kosong agar tata letak awal tidak bergeser.
 */
export default function RoleBackButton({ canGoBack, onBack, className = '' }) {
  if (!canGoBack) {
    return null
  }

  return (
    <button
      type="button"
      onClick={onBack}
      aria-label="Kembali ke halaman sebelumnya"
      className={[
        'inline-flex items-center gap-1.5 text-[13px] font-medium leading-[18px] text-[#44474B] hover:text-[#141A21] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#004E5E] rounded-[6px]',
        className,
      ]
        .filter(Boolean)
        .join(' ')}
    >
      <ArrowLeft className="w-4 h-4 shrink-0" aria-hidden="true" />
      <span>Kembali</span>
    </button>
  )
}
