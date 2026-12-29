import { useCallback, useEffect, useState } from 'react'
import { AlertCircle } from 'lucide-react'
import { useAppData } from '../../context/AppDataContext'
import { useCart } from '../../context/CartContext'
import {
  advanceTime,
  resetDemo,
  simulateTemperature,
} from '../../services/api'
import { formatTemp } from '../../utils/formatters'

const TEMP_PRESETS = [
  { label: 'Optimal', value: 2 },
  { label: 'AC Rusak', value: 10 },
  { label: 'Padam', value: 15 },
]

function getTemperatureMeta(tempC) {
  const num = Number(tempC)
  if (!Number.isFinite(num)) {
    return { label: 'Optimal', isOptimal: true }
  }
  if (num > 10) {
    return { label: 'Kritis', isOptimal: false }
  }
  if (num > 4 || num < 0) {
    return { label: 'Waspada', isOptimal: false }
  }
  return { label: 'Optimal', isOptimal: true }
}

function formatTempDisplay(tempC) {
  const formatted = formatTemp(tempC)
  if (formatted === '-') {
    return '-'
  }
  return formatted.replace('°C', ' °C')
}

/**
 * Format jam simulasi WITA: "Senin, 21 Des 2026 · 11.55 WITA"
 */
function formatDemoWitaClock(isoString) {
  if (!isoString) {
    return '-'
  }
  const date = new Date(isoString)
  if (Number.isNaN(date.getTime())) {
    return '-'
  }
  const datePart = new Intl.DateTimeFormat('id-ID', {
    weekday: 'long',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'Asia/Makassar',
  }).format(date)

  const timePart = new Intl.DateTimeFormat('id-ID', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    timeZone: 'Asia/Makassar',
  })
    .format(date)
    .replace(':', '.')

  return `${datePart} · ${timePart} WITA`
}

/**
 * Modal tengah Kontrol Demo bertema Berry Slate.
 * - variant="hub" (default): 3 kolom (simulasi suhu cold storage, time-warp, reset data demo).
 * - variant="buyer": 2 kolom di Desktop (time-warp, reset data demo) dan 1 kolom di Tablet/Mobile.
 */
export default function DemoControlModal({ variant = 'hub' }) {
  const isBuyerVariant = variant === 'buyer'
  const {
    environment,
    isDemoControlOpen,
    closeDemoControl,
    isResettingDemo,
    setIsResettingDemo,
    notifyDemoReset,
    triggerRefresh,
    showToast,
    handleApiError,
  } = useAppData()
  const { clearCart } = useCart()

  const [tempDraft, setTempDraft] = useState(null)
  const [busyAction, setBusyAction] = useState(null)

  const isBusy = busyAction !== null || isResettingDemo

  const currentCsTemp =
    environment?.cold_storage_simulator?.current_temp_c ?? 2.0
  const displayedTemp =
    tempDraft !== null ? Number(tempDraft) : Number(currentCsTemp)
  const sliderValue = Math.min(15, Math.max(0, displayedTemp))
  const sliderPercent = `${((sliderValue / 15) * 100).toFixed(2)}%`

  const handleClose = useCallback(() => {
    if (isBusy) {
      return
    }
    setTempDraft(null)
    closeDemoControl()
  }, [isBusy, closeDemoControl])

  useEffect(() => {
    if (!isDemoControlOpen) {
      return undefined
    }
    const onKeyDown = (event) => {
      if (event.key === 'Escape') {
        if (isBusy) {
          event.preventDefault()
          return
        }
        handleClose()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [isDemoControlOpen, isBusy, handleClose])

  if (!isDemoControlOpen) {
    return null
  }

  const tempMeta = getTemperatureMeta(displayedTemp)

  const commitTemperature = async (targetTemp) => {
    const parsed = Number(targetTemp)
    if (!Number.isFinite(parsed) || parsed < -5 || parsed > 40) {
      showToast('Suhu harus antara -5 dan 40 °C.', 'error')
      return
    }
    setBusyAction('temp')
    try {
      await simulateTemperature(parsed)
      await triggerRefresh()
      setTempDraft(null)
      showToast(
        `Suhu cold storage disimulasikan menjadi ${formatTempDisplay(parsed)}.`,
        'success'
      )
    } catch (error) {
      setTempDraft(null)
      handleApiError(error)
    } finally {
      setBusyAction(null)
    }
  }

  const handleSliderCommit = () => {
    if (tempDraft === null || isBusy) {
      return
    }
    const parsed = Number(tempDraft)
    if (parsed === Number(currentCsTemp)) {
      setTempDraft(null)
      return
    }
    commitTemperature(parsed)
  }

  const handleAdvanceTime = async (hoursValue) => {
    const parsedHours = Number(hoursValue)
    if (!Number.isFinite(parsedHours) || parsedHours < 1 || parsedHours > 168) {
      showToast('Jumlah jam simulasi harus antara 1 sampai 168 jam.', 'error')
      return
    }
    setBusyAction(`time-${parsedHours}`)
    try {
      await advanceTime(parsedHours)
      await triggerRefresh()
      showToast(
        `Waktu simulasi dimajukan +${parsedHours} jam. Seluruh data diperbarui.`,
        'success'
      )
    } catch (error) {
      handleApiError(error)
    } finally {
      setBusyAction(null)
    }
  }

  const handleResetDemo = async () => {
    setBusyAction('reset')
    setIsResettingDemo(true)
    try {
      const result = await resetDemo()
      clearCart({ resetDeliveryDate: true })
      notifyDemoReset()
      await triggerRefresh()
      setTempDraft(null)
      showToast(
        result?.message || 'Data demo dikembalikan ke kondisi awal.',
        'success'
      )
      closeDemoControl()
    } catch (error) {
      if (error?.status === 403) {
        const detail =
          (typeof error?.detail === 'string' && error.detail.trim()) ||
          (typeof error?.message === 'string' && error.message.trim()) ||
          'Reset data demo dinonaktifkan di server ini.'
        showToast(detail, 'error', 6000)
      } else {
        handleApiError(error, 'Gagal mereset data demo.')
      }
    } finally {
      setIsResettingDemo(false)
      setBusyAction(null)
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-[#141A21]/50 p-3 sm:p-5 lg:p-6"
      onClick={handleClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="demo-control-title"
    >
      <div
        className={[
          'my-auto flex w-full max-w-[520px] max-h-[calc(100dvh-1.5rem)] sm:max-h-[calc(100dvh-2.5rem)] lg:max-h-[calc(100dvh-3rem)] flex-col overflow-hidden rounded-xl border border-[#D8DCE2] bg-white shadow-2xl',
          isBuyerVariant ? 'lg:max-w-[720px]' : 'lg:max-w-[920px]',
        ].join(' ')}
        onClick={(event) => event.stopPropagation()}
      >
        {/* Header Modal (shrink-0 agar judul tidak pernah terpotong di viewport pendek) */}
        <header className="shrink-0 px-5 pt-5 pb-3 sm:px-6 sm:pt-6 sm:pb-3.5 lg:px-8 lg:pt-8 lg:pb-0">
          <h2
            id="demo-control-title"
            className="font-display font-semibold text-[22px] sm:text-[24px] leading-[28px] sm:leading-[30px] tracking-[-0.25px] text-[#141A21]"
          >
            Kontrol Demo
          </h2>
          <p className="mt-1 text-[13px] sm:text-[14px] leading-[19px] sm:leading-[21px] text-[#44474B]">
            Hanya untuk simulasi saat presentasi. Sisa umur simpan diperbarui
            saat jam dimajukan, dan semua keputusan tetap di tangan pengelola.
          </p>
        </header>

        {/* Body Modal Scrollable (aman untuk layar pendek seperti 823x704 maupun mobile) */}
        <div className="flex-1 min-h-0 overflow-y-auto px-5 py-1.5 sm:px-6 sm:py-2 lg:px-8 lg:py-0">
          {/* Grid 3 Kolom (Pengelola) / 2 Kolom (Pembeli) di Desktop (>= lg), 1 Kolom Bertumpuk di Mobile & Tablet */}
          <div
            className={[
              'grid grid-cols-1 gap-3.5 sm:gap-4 items-stretch',
              isBuyerVariant ? 'lg:mt-6 lg:grid-cols-2' : 'lg:mt-6 lg:grid-cols-3',
            ].join(' ')}
          >
            {/* Kolom 1 (khusus Pengelola): Simulasi suhu cold storage */}
            {!isBuyerVariant ? (
            <section className="rounded-lg border border-[#D8DCE2] bg-[#EFF1F4] p-4 sm:p-5 lg:p-6 flex flex-col justify-between">
            <div>
              <h3 className="text-[15px] leading-[22px] font-semibold text-[#141A21]">
                Simulasi suhu cold storage
              </h3>
              <p className="mt-1 text-[13px] leading-[19px] text-[#44474B]">
                Suhu baru berlaku untuk waktu sesudahnya. Majukan jam untuk
                melihat sisa umur berubah.
              </p>

              {/* Kotak Putih Dalam: Suhu saat ini */}
              <div className="mt-4 rounded-lg border border-[#D8DCE2] bg-white p-4">
                <p className="text-[12px] leading-[14px] font-medium tracking-[0.2px] text-[#44474B]">
                  Suhu saat ini
                </p>
                <div className="mt-1 flex items-center justify-between gap-2">
                  <span
                    className={[
                      'font-display font-semibold text-[30px] leading-[36px] tracking-[-0.5px]',
                      tempMeta.isOptimal ? 'text-[#004E5E]' : 'text-[#AE2D3F]',
                    ].join(' ')}
                  >
                    {formatTempDisplay(displayedTemp)}
                  </span>
                  <span
                    className={[
                      'inline-flex items-center rounded px-2 py-0.5 text-[12px] leading-[14px] font-semibold tracking-[0.2px]',
                      tempMeta.isOptimal
                        ? 'bg-[#DBF5FF] text-[#001F27]'
                        : 'bg-[#FFEDEC] text-[#680018]',
                    ].join(' ')}
                  >
                    {tempMeta.label}
                  </span>
                </div>
              </div>

              {/* Slider 0°C – 15°C bertema Teal (#004E5E) */}
              <div className="mt-4">
                <input
                  aria-label="Slider suhu cold storage"
                  type="range"
                  min={0}
                  max={15}
                  step={0.5}
                  value={sliderValue}
                  disabled={isBusy}
                  style={{ '--slider-percent': sliderPercent }}
                  onChange={(event) => setTempDraft(event.target.value)}
                  onPointerUp={handleSliderCommit}
                  onKeyUp={handleSliderCommit}
                  className="berry-slider cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                />
                <div className="mt-1.5 flex items-center justify-between font-mono text-[12px] leading-[16px] font-medium text-[#44474B]">
                  <span>0°C</span>
                  <span>15°C</span>
                </div>
              </div>
            </div>

            {/* 3 Tombol Preset Sejajar */}
            <div className="mt-4 grid grid-cols-3 gap-2">
              {TEMP_PRESETS.map((preset) => {
                const isPresetActive =
                  Math.abs(displayedTemp - preset.value) < 0.01
                return (
                  <button
                    key={preset.label}
                    type="button"
                    disabled={isBusy}
                    onClick={() => {
                      setTempDraft(String(preset.value))
                      commitTemperature(preset.value)
                    }}
                    className={[
                      'rounded-lg px-2 py-2.5 text-[12px] leading-[16px] font-semibold tracking-[0.1px] whitespace-nowrap transition-colors disabled:opacity-50 disabled:cursor-not-allowed',
                      isPresetActive
                        ? 'bg-[#DBF5FF] border border-[#004E5E] text-[#001F27]'
                        : 'bg-white border border-[#D8DCE2] text-[#141A21] hover:bg-[#F7F9FB]',
                    ].join(' ')}
                  >
                    {preset.label}
                  </button>
                )
              })}
            </div>
          </section>
          ) : null}

          {/* Kolom 2: Simulasi waktu (time-warp) */}
          <section className="rounded-lg border border-[#D8DCE2] bg-[#EFF1F4] p-4 sm:p-5 lg:p-6 flex flex-col justify-between">
            <div>
              <h3 className="text-[15px] leading-[22px] font-semibold text-[#141A21]">
                Simulasi waktu (time-warp)
              </h3>
              <p className="mt-1 text-[13px] leading-[19px] text-[#44474B]">
                Majukan jam sistem untuk melihat umur simpan dan perjalanan
                berjalan.
              </p>

              {/* Kotak Putih Dalam: Jam sistem sekarang */}
              <div className="mt-4 rounded-lg border border-[#D8DCE2] bg-white p-4">
                <p className="text-[12px] leading-[14px] font-medium tracking-[0.2px] text-[#44474B]">
                  Jam sistem sekarang
                </p>
                <p className="mt-1 text-[15px] leading-[22px] font-semibold text-[#141A21] break-words">
                  {formatDemoWitaClock(environment?.simulated_now)}
                </p>
              </div>
            </div>

            {/* 3 Tombol Time-warp Sejajar (+4 jam untuk skenario advisory SANGAT_MATANG, +12 jam, +24 jam) */}
            <div className="mt-4 sm:mt-5 lg:mt-6 grid grid-cols-3 gap-2">
              <button
                type="button"
                disabled={isBusy}
                onClick={() => handleAdvanceTime(4)}
                className="rounded-lg border border-[#D8DCE2] bg-white px-2 py-2.5 text-[12px] leading-[16px] font-semibold tracking-[0.1px] text-[#141A21] whitespace-nowrap hover:bg-[#F7F9FB] transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {busyAction === 'time-4' ? 'Proses...' : '+4 jam'}
              </button>
              <button
                type="button"
                disabled={isBusy}
                onClick={() => handleAdvanceTime(12)}
                className="rounded-lg border border-[#D8DCE2] bg-white px-2 py-2.5 text-[12px] leading-[16px] font-semibold tracking-[0.1px] text-[#141A21] whitespace-nowrap hover:bg-[#F7F9FB] transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {busyAction === 'time-12' ? 'Proses...' : '+12 jam'}
              </button>
              <button
                type="button"
                disabled={isBusy}
                onClick={() => handleAdvanceTime(24)}
                className="rounded-lg border border-[#D8DCE2] bg-white px-2 py-2.5 text-[12px] leading-[16px] font-semibold tracking-[0.1px] text-[#141A21] whitespace-nowrap hover:bg-[#F7F9FB] transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {busyAction === 'time-24' ? 'Proses...' : '+24 jam'}
              </button>
            </div>
          </section>

          {/* Kolom 3: Reset Data Demo */}
          <section className="rounded-lg border border-[#D8DCE2] bg-[#EFF1F4] p-4 sm:p-5 lg:p-6 flex flex-col justify-between">
            <div>
              <h3 className="text-[15px] leading-[22px] font-semibold text-[#141A21]">
                Reset Data Demo
              </h3>
              <p className="mt-1 text-[13px] leading-[19px] text-[#44474B]">
                Mengembalikan semua data ke kondisi awal demo.
              </p>

              {/* Kotak Putih Dalam dengan Ikon Seru Merah #AE2D3F */}
              <div className="mt-4 rounded-lg border border-[#D8DCE2] bg-white p-4 flex items-start gap-2.5">
                <AlertCircle
                  aria-hidden="true"
                  className="w-[18px] h-[18px] text-[#AE2D3F] shrink-0 mt-0.5"
                />
                <p className="text-[13px] leading-[19px] text-[#44474B]">
                  {isBuyerVariant
                    ? 'Perubahan waktu dan keputusan selama demo akan kembali ke data awal.'
                    : 'Perubahan suhu, waktu, dan keputusan selama demo akan kembali ke data awal.'}
                </p>
              </div>
            </div>

            {/* Tombol Penuh Outline Merah */}
            <div className="mt-4 sm:mt-5 lg:mt-6">
              <button
                type="button"
                disabled={isBusy}
                onClick={handleResetDemo}
                className="w-full inline-flex items-center justify-center rounded-lg border border-[#AE2D3F] bg-white px-4 py-2.5 text-[12px] leading-[16px] font-semibold tracking-[0.1px] text-[#AE2D3F] hover:bg-[#FDEAE9] transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <span>
                  {busyAction === 'reset' || isResettingDemo
                    ? 'Mereset...'
                    : 'Reset Data Demo'}
                </span>
              </button>
            </div>
          </section>
          </div>
        </div>

        {/* Footer Kanan Bawah: Tombol Solid Teal #004E5E Tutup */}
        <div className="shrink-0 px-5 pt-3 pb-5 sm:px-6 sm:pt-4 sm:pb-6 lg:px-8 lg:pt-6 lg:pb-8 flex justify-end">
          <button
            type="button"
            disabled={isBusy}
            onClick={handleClose}
            className="w-full lg:w-auto min-w-[96px] rounded-lg bg-[#004E5E] hover:bg-[#003A46] px-6 py-3 lg:py-2.5 text-[13px] lg:text-[12px] leading-[16px] font-semibold tracking-[0.1px] text-white transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#004E5E] disabled:opacity-50 disabled:cursor-not-allowed"
          >
            Tutup
          </button>
        </div>
      </div>
    </div>
  )
}
