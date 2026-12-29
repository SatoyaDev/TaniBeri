import { useEffect } from 'react'
import { Loader2 } from 'lucide-react'
import { useAppData } from '../../context/AppDataContext'

/**
 * Full-screen blocking overlay saat proses Reset Data Demo berjalan.
 * Diposisikan di z-[55] (di atas DemoControlModal z-50, di bawah ErrorToast z-[60])
 * untuk mengunci interaksi layar, scroll body, dan tombol keyboard.
 */
export default function ResetDemoOverlay() {
  const { isResettingDemo } = useAppData()

  useEffect(() => {
    if (!isResettingDemo) {
      return undefined
    }

    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'

    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur()
    }

    const blockKeyboard = (event) => {
      if (
        event.key === 'Escape' ||
        event.key === 'Tab' ||
        event.key === 'Enter' ||
        event.key === ' '
      ) {
        event.preventDefault()
        event.stopPropagation()
      }
    }

    window.addEventListener('keydown', blockKeyboard, true)
    return () => {
      document.body.style.overflow = previousOverflow
      window.removeEventListener('keydown', blockKeyboard, true)
    }
  }, [isResettingDemo])

  if (!isResettingDemo) {
    return null
  }

  return (
    <div
      role="alertdialog"
      aria-modal="true"
      aria-busy="true"
      aria-labelledby="reset-demo-overlay-title"
      aria-describedby="reset-demo-overlay-desc"
      onClick={(event) => {
        event.preventDefault()
        event.stopPropagation()
      }}
      className="fixed inset-0 z-[55] flex items-center justify-center bg-[#141A21]/55 backdrop-blur-[2px] p-4 select-none cursor-wait"
    >
      <div className="w-full max-w-[380px] rounded-xl border border-[#D8DCE2] bg-white p-6 sm:p-7 shadow-2xl text-center">
        <div
          role="status"
          aria-label="Proses reset data demo sedang berjalan"
          className="mx-auto mb-4 flex items-center justify-center"
        >
          <Loader2
            aria-hidden="true"
            className="w-9 h-9 text-[#004E5E] animate-spin"
          />
        </div>

        <h2
          id="reset-demo-overlay-title"
          className="font-display font-semibold text-[22px] leading-[28px] tracking-[-0.2px] text-[#141A21]"
        >
          Mereset Data Demo...
        </h2>

        <p
          id="reset-demo-overlay-desc"
          className="mt-1.5 text-[13px] leading-[19px] text-[#44474B]"
        >
          Mengembalikan stok, pesanan, dan simulasi ke kondisi awal.
        </p>
      </div>
    </div>
  )
}
