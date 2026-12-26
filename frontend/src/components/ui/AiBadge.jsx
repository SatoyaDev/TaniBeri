/**
 * Pill penanda AI bertema Berry Slate:
 * bg #DBF5FF, teks #004E5E dengan ikon bintang empat sisi (✦).
 */
export default function AiBadge({
  text = 'AI merekomendasikan, Anda memutuskan',
  className = '',
}) {
  return (
    <div
      className={[
        'inline-flex items-center gap-1.5 rounded-[var(--radius-md)] bg-[var(--info-bg)] px-3 py-1.5 text-xs font-medium text-[var(--teal)]',
        className,
      ]
        .filter(Boolean)
        .join(' ')}
    >
      <span aria-hidden="true" className="text-[11px] leading-none">
        ✦
      </span>
      <span>{text}</span>
    </div>
  )
}
