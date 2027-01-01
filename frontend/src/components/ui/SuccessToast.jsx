import { useEffect } from 'react'
import { ArrowRight, CheckCircle2 } from 'lucide-react'
import { useAppData } from '../../context/AppDataContext'
import { useSuccessToast } from '../../context/SuccessToastContext'
import Button from './Button'

/**
 * Kartu konfirmasi sukses global di tengah layar, seragam dengan PlanApprovedModal.jsx.
 * Seluruh warna dipusatkan memakai token CSS di index.css agar mudah di-retheme.
 */
export default function SuccessToast() {
  const { activeFeedback, dismissSuccessToast } = useSuccessToast()
  const { isResettingDemo } = useAppData()

  const isVisible = Boolean(activeFeedback) && !isResettingDemo

  useEffect(() => {
    if (!isVisible || !activeFeedback) {
      return undefined
    }
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        dismissSuccessToast(activeFeedback.id)
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [isVisible, activeFeedback, dismissSuccessToast])

  if (!isVisible || !activeFeedback) {
    return null
  }

  const handleClose = () => {
    dismissSuccessToast(activeFeedback.id)
  }

  const hasDetails =
    Array.isArray(activeFeedback.details) && activeFeedback.details.length > 0
  const action = activeFeedback.action

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="success-feedback-modal-title"
      aria-describedby={
        activeFeedback.description ? 'success-feedback-modal-desc' : undefined
      }
      onClick={handleClose}
      className="tb-modal-backdrop fixed inset-0 z-[65] flex items-center justify-center bg-[var(--text-primary)]/55 backdrop-blur-[2px] p-4 overflow-y-auto"
    >
      <div
        onClick={(event) => event.stopPropagation()}
        className="tb-modal-card w-full max-w-[440px] max-h-[calc(100dvh-2rem)] overflow-y-auto rounded-2xl border border-[var(--border)] bg-[var(--bg-surface)] p-6 sm:p-7 shadow-2xl my-auto text-center space-y-5"
      >
        <div className="space-y-3">
          <div className="mx-auto inline-flex h-14 w-14 items-center justify-center rounded-full bg-[var(--info-bg)] text-[var(--teal)] ring-8 ring-[var(--info-bg)]/55">
            <CheckCircle2
              aria-hidden="true"
              className="w-7 h-7"
              strokeWidth={2.25}
            />
          </div>

          <div className="space-y-1.5">
            {activeFeedback.title ? (
              <h2
                id="success-feedback-modal-title"
                className="font-display font-bold text-[22px] sm:text-[24px] leading-tight tracking-[-0.01em] text-[var(--text-primary)]"
              >
                {activeFeedback.title}
              </h2>
            ) : null}

            {activeFeedback.description ? (
              <p
                id="success-feedback-modal-desc"
                className="text-[13px] leading-relaxed text-[var(--text-secondary)] break-words"
              >
                {activeFeedback.description}
              </p>
            ) : null}
          </div>
        </div>

        {/* Kotak ringkasan detail opsional */}
        {hasDetails ? (
          <div className="rounded-xl border border-[var(--border)] bg-[var(--bg-subtle)] p-4 text-left space-y-2.5">
            {activeFeedback.details.map((row, index) => (
              <div
                key={`${row.label || 'detail'}-${index}`}
                className={[
                  'flex items-start justify-between gap-3 text-xs',
                  row.divider && index > 0
                    ? 'pt-2 border-t border-[var(--border)]/80'
                    : '',
                ]
                  .filter(Boolean)
                  .join(' ')}
              >
                <span
                  className={[
                    'shrink-0',
                    row.monoLabel
                      ? 'font-mono font-semibold text-[var(--text-primary)]'
                      : 'text-[var(--text-secondary)]',
                  ].join(' ')}
                >
                  {row.label}
                </span>
                <span
                  className={[
                    'text-right leading-snug break-words min-w-0',
                    row.mono
                      ? 'font-mono font-semibold text-[var(--text-primary)]'
                      : row.accent
                        ? 'font-semibold text-[var(--teal)]'
                        : 'font-medium text-[var(--text-primary)]',
                  ].join(' ')}
                >
                  {row.value}
                  {row.subvalue ? (
                    <span className="block font-mono text-[11px] font-normal text-[var(--text-secondary)]">
                      {row.subvalue}
                    </span>
                  ) : null}
                </span>
              </div>
            ))}
          </div>
        ) : null}

        {/* Tombol aksi bawah */}
        {action ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-0.5">
            <Button
              type="button"
              variant="secondary"
              fullWidth
              onClick={handleClose}
              className="rounded-xl py-2.5 text-[13px] font-semibold"
            >
              {activeFeedback.dismissLabel}
            </Button>
            <Button
              variant="primary"
              fullWidth
              to={action.to}
              onClick={() => {
                if (typeof action.onClick === 'function') {
                  action.onClick()
                }
                handleClose()
              }}
              className="rounded-xl py-2.5 text-[13px] font-semibold"
            >
              <span>{action.label}</span>
              {action.showArrow ? (
                <ArrowRight aria-hidden="true" className="w-4 h-4" />
              ) : null}
            </Button>
          </div>
        ) : (
          <div className="pt-0.5">
            <Button
              type="button"
              variant="primary"
              fullWidth
              onClick={handleClose}
              className="rounded-xl py-2.5 text-[13px] font-semibold"
            >
              {activeFeedback.dismissLabel}
            </Button>
          </div>
        )}
      </div>
    </div>
  )
}
