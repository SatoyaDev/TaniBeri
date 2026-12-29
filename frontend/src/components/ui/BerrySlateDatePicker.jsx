import { useEffect, useMemo, useRef, useState } from 'react'
import { Calendar, ChevronLeft, ChevronRight } from 'lucide-react'
import { formatWitaDate } from '../../utils/formatters'

const MONTH_NAMES_ID = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
]

const WEEKDAY_HEADERS_ID = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min']

function parseIsoYmd(ymd) {
  if (!ymd || !/^\d{4}-\d{2}-\d{2}$/.test(ymd)) {
    return null
  }
  const [y, m, d] = ymd.split('-').map(Number)
  return { year: y, month: m - 1, day: d }
}

function toIsoYmd(year, monthIndex, day) {
  const pad = (n) => String(n).padStart(2, '0')
  return `${year}-${pad(monthIndex + 1)}-${pad(day)}`
}

/**
 * Date Picker Popover bergaya Berry Slate (tanggal terpilih #004E5E).
 * Reusable di Checkout Pembeli dan Negosiasi Pre-Order Pengelola.
 */
export default function BerrySlateDatePicker({
  id,
  value,
  minDate,
  recommendedMinDate,
  footerHint,
  disabled = false,
  popoverPosition = 'top',
  triggerClassName = '',
  onChange,
}) {
  const [open, setOpen] = useState(false)
  const containerRef = useRef(null)

  const initialParts = parseIsoYmd(value) ||
    parseIsoYmd(minDate) || { year: 2026, month: 11, day: 23 }
  const [viewYear, setViewYear] = useState(initialParts.year)
  const [viewMonth, setViewMonth] = useState(initialParts.month)

  const handleToggleOpen = () => {
    if (disabled) {
      return
    }
    setOpen((prev) => {
      if (!prev) {
        const nextParts = parseIsoYmd(value) || parseIsoYmd(minDate)
        if (nextParts) {
          setViewYear(nextParts.year)
          setViewMonth(nextParts.month)
        }
      }
      return !prev
    })
  }

  useEffect(() => {
    if (!open) {
      return undefined
    }
    const handleClickOutside = (event) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target)
      ) {
        setOpen(false)
      }
    }
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        setOpen(false)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    window.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('mousedown', handleClickOutside)
      window.removeEventListener('keydown', handleKeyDown)
    }
  }, [open])

  const calendarCells = useMemo(() => {
    const firstDayJs = new Date(Date.UTC(viewYear, viewMonth, 1)).getUTCDay()
    // Konversi Sunday=0..Saturday=6 ke Monday=0..Sunday=6
    const leadingBlanks = (firstDayJs + 6) % 7
    const daysInMonth = new Date(
      Date.UTC(viewYear, viewMonth + 1, 0)
    ).getUTCDate()

    const cells = []
    for (let i = 0; i < leadingBlanks; i += 1) {
      cells.push(null)
    }
    for (let d = 1; d <= daysInMonth; d += 1) {
      cells.push({
        day: d,
        iso: toIsoYmd(viewYear, viewMonth, d),
      })
    }
    return cells
  }, [viewYear, viewMonth])

  const handlePrevMonth = () => {
    if (viewMonth === 0) {
      setViewMonth(11)
      setViewYear((y) => y - 1)
    } else {
      setViewMonth((m) => m - 1)
    }
  }

  const handleNextMonth = () => {
    if (viewMonth === 11) {
      setViewMonth(0)
      setViewYear((y) => y + 1)
    } else {
      setViewMonth((m) => m + 1)
    }
  }

  const formattedDisplay = value ? formatWitaDate(value) : 'Pilih tanggal kirim'
  const positionClasses =
    popoverPosition === 'bottom'
      ? 'left-0 top-full mt-2 w-full sm:w-[300px]'
      : popoverPosition === 'bottom-mobile'
        ? 'left-0 top-full mt-2 w-full md:left-auto md:right-0 md:w-[320px] lg:top-auto lg:bottom-full lg:mt-0 lg:mb-2 lg:w-[300px]'
        : popoverPosition === 'top-mobile'
          ? 'left-0 bottom-full mb-2 w-full md:w-[300px] md:bottom-auto md:top-full md:mb-0 md:mt-2'
          : 'left-0 sm:left-auto sm:right-0 bottom-full mb-2 w-[300px]'

  return (
    <div ref={containerRef} className="relative">
      <button
        id={id}
        type="button"
        disabled={disabled}
        onClick={handleToggleOpen}
        aria-expanded={open}
        aria-haspopup="dialog"
        className={[
          'w-full h-11 rounded-xl border border-[#D8DCE2] bg-white px-3.5 text-sm text-[#141A21] flex items-center justify-between gap-2 hover:border-[#94A3B8] focus:outline-none focus:border-[#004E5E] transition-colors disabled:opacity-60 disabled:cursor-not-allowed',
          triggerClassName,
        ]
          .filter(Boolean)
          .join(' ')}
      >
        <span className="font-mono text-[13.5px] tabular-nums">
          {formattedDisplay}
        </span>
        <Calendar className="w-4 h-4 text-[#44474B] shrink-0" />
      </button>

      {open ? (
        <div
          role="dialog"
          aria-label="Pilih tanggal pengiriman"
          className={[
            'absolute z-40 rounded-2xl border border-[#D8DCE2] bg-white p-4 shadow-[0_12px_32px_rgba(15,23,42,0.16)]',
            positionClasses,
          ].join(' ')}
        >
          {/* Header Bulan */}
          <div className="flex items-center justify-between gap-2 mb-3">
            <button
              type="button"
              onClick={handlePrevMonth}
              aria-label="Bulan sebelumnya"
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[#44474B] hover:bg-[#EFF1F4] hover:text-[#141A21] transition-colors"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="text-sm font-bold text-[#141A21]">
              {MONTH_NAMES_ID[viewMonth]} {viewYear}
            </span>
            <button
              type="button"
              onClick={handleNextMonth}
              aria-label="Bulan berikutnya"
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[#44474B] hover:bg-[#EFF1F4] hover:text-[#141A21] transition-colors"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          {/* Nama Hari */}
          <div className="grid grid-cols-7 gap-1 mb-1.5 text-center">
            {WEEKDAY_HEADERS_ID.map((wd) => (
              <span
                key={wd}
                className="text-[11px] font-semibold text-[#6B7280] py-1"
              >
                {wd}
              </span>
            ))}
          </div>

          {/* Grid Tanggal */}
          <div className="grid grid-cols-7 gap-1 text-center">
            {calendarCells.map((cell, idx) => {
              if (!cell) {
                return <span key={`empty-${idx}`} className="h-8 w-8" />
              }
              const isPast = Boolean(minDate && cell.iso < minDate)
              const isBeforeRecommended = Boolean(
                !isPast && recommendedMinDate && cell.iso < recommendedMinDate
              )
              const isSelected = cell.iso === value

              return (
                <button
                  key={cell.iso}
                  type="button"
                  disabled={isPast}
                  onClick={() => {
                    onChange(cell.iso)
                    setOpen(false)
                  }}
                  className={[
                    'h-8 w-full rounded-lg font-mono text-xs tabular-nums transition-colors flex items-center justify-center',
                    isSelected
                      ? 'bg-[#004E5E] text-white font-semibold shadow-sm'
                      : isPast
                        ? 'text-[#B6BCC6] cursor-not-allowed'
                        : isBeforeRecommended
                          ? 'text-[#94A3B8] hover:bg-[#EFF1F4]'
                          : 'text-[#141A21] font-medium hover:bg-[#E0F4F8] hover:text-[#004E5E]',
                  ].join(' ')}
                >
                  {cell.day}
                </button>
              )
            })}
          </div>

          {/* Footer Hint */}
          {footerHint ? (
            <p className="mt-3 pt-2.5 border-t border-[#F1F5F9] text-center text-[11px] text-[#6B7280]">
              {footerHint}
            </p>
          ) : null}
        </div>
      ) : null}
    </div>
  )
}
