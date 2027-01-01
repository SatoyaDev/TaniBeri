import { Link } from 'react-router-dom'
import { Loader2 } from 'lucide-react'

/**
 * Tombol dasar Berry Slate:
 * - primary: solid Berry (#AE2D3F, hover #932333)
 * - teal: solid Teal (#004E5E, hover #003A46)
 * - secondary / outline: putih dengan border slate (#D8DCE2), teks primer (#141A21)
 * - danger-outline: putih dengan border Berry (#AE2D3F), teks Berry (#AE2D3F), hover #FDEAE9
 */
export default function Button({
  children,
  variant = 'primary',
  size = 'md',
  fullWidth = false,
  to,
  href,
  target,
  rel,
  type = 'button',
  disabled = false,
  loading = false,
  loadingText = 'Memproses...',
  className = '',
  onClick,
  ...rest
}) {
  const isDisabled = disabled || loading

  const baseClasses = [
    'inline-flex items-center justify-center gap-2 font-medium transition-colors select-none',
    'rounded-[var(--radius-md)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--teal)]',
    size === 'sm' ? 'px-3.5 py-2 text-xs' : 'px-4 py-2.5 text-sm',
    fullWidth ? 'w-full' : '',
    isDisabled ? 'opacity-50 cursor-not-allowed' : '',
  ]

  const variantClasses =
    variant === 'teal'
      ? 'bg-[var(--teal)] text-white border border-[var(--teal)] hover:bg-[var(--teal-hover)] hover:border-[var(--teal-hover)]'
      : variant === 'danger-outline'
        ? 'bg-[var(--bg-surface)] text-[var(--berry)] border border-[var(--berry)] hover:bg-[var(--berry-soft)]'
        : variant === 'secondary'
          ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] border border-[var(--border)] hover:bg-[var(--bg-page)]'
          : variant === 'outline'
            ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] border border-[var(--border)] hover:bg-[var(--bg-page)]'
            : 'bg-[var(--berry)] text-white border border-[var(--berry)] hover:bg-[var(--berry-hover)] hover:border-[var(--berry-hover)]'

  const combined = [...baseClasses, variantClasses, className]
    .filter(Boolean)
    .join(' ')

  if (to && !isDisabled) {
    return (
      <Link to={to} className={combined} onClick={onClick} {...rest}>
        {children}
      </Link>
    )
  }

  if (href && !isDisabled) {
    return (
      <a
        href={href}
        target={target}
        rel={rel || (target === '_blank' ? 'noopener noreferrer' : undefined)}
        className={combined}
        onClick={onClick}
        {...rest}
      >
        {children}
      </a>
    )
  }

  return (
    <button
      type={type}
      disabled={isDisabled}
      onClick={onClick}
      className={combined}
      {...rest}
    >
      {loading ? (
        <>
          <Loader2
            aria-hidden="true"
            className="w-3.5 h-3.5 animate-spin shrink-0"
          />
          <span>{loadingText}</span>
        </>
      ) : (
        children
      )}
    </button>
  )
}
