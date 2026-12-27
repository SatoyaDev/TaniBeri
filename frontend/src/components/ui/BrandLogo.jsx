/**
 * Ikon brand stroberi ColdChain OS (#AE2D3F) sesuai desain Berry Slate Figma.
 */
export function BerryMark({ className = 'w-5 h-5' }) {
  return (
    <svg
      viewBox="0 0 24 26"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className={className}
    >
      {/* Tangkai & kelopak kecil di atas */}
      <path
        d="M12 1.8C12 1.8 11.4 4.1 12 5.4"
        stroke="#004E5E"
        strokeWidth="1.7"
        strokeLinecap="round"
      />
      <path
        d="M12 5.4C10.3 4.3 8.1 4.4 6.8 5.8C8.3 6.5 10.1 6.7 12 6.2C13.9 6.7 15.7 6.5 17.2 5.8C15.9 4.4 13.7 4.3 12 5.4Z"
        fill="#004E5E"
      />
      {/* Tubuh stroberi Berry (#AE2D3F) */}
      <path
        d="M12 6.1C7.4 6.1 4.4 9.1 5.1 13.9C5.8 18.6 9.3 23.6 12 24.4C14.7 23.6 18.2 18.6 18.9 13.9C19.6 9.1 16.6 6.1 12 6.1Z"
        fill="#AE2D3F"
      />
      {/* Biji halus stroberi */}
      <circle cx="9.2" cy="11.2" r="0.85" fill="#FDEAE9" fillOpacity="0.88" />
      <circle cx="14.8" cy="11.2" r="0.85" fill="#FDEAE9" fillOpacity="0.88" />
      <circle cx="12" cy="13.5" r="0.85" fill="#FDEAE9" fillOpacity="0.88" />
      <circle cx="9.6" cy="16.2" r="0.85" fill="#FDEAE9" fillOpacity="0.88" />
      <circle cx="14.4" cy="16.2" r="0.85" fill="#FDEAE9" fillOpacity="0.88" />
      <circle cx="12" cy="19.3" r="0.8" fill="#FDEAE9" fillOpacity="0.88" />
    </svg>
  )
}

/**
 * Lockup logo satu baris: BerryMark + ColdChain OS.
 */
export default function BrandLogo({
  iconClassName = 'w-[20px] h-[22px]',
  textClassName = 'text-[16px] font-bold tracking-[-0.015em] text-[var(--text-primary)]',
  className = '',
}) {
  return (
    <span className={`inline-flex items-center gap-2 select-none ${className}`}>
      <BerryMark className={iconClassName} />
      <span className={textClassName}>ColdChain OS</span>
    </span>
  )
}
