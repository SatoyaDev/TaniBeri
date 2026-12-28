/**
 * Kartu info Pembayaran Disimulasikan bertema Berry Slate sesuai desain Figma.
 */
export default function SimulatedPaymentBar({
  compact = false,
  className = '',
}) {
  if (compact) {
    return (
      <div
        className={[
          'rounded-2xl border border-[#E2E8F0] bg-white px-4 py-3.5 space-y-0.5',
          className,
        ]
          .filter(Boolean)
          .join(' ')}
      >
        <p className="text-[13px] font-bold text-[#141A21]">
          Pembayaran disimulasikan
        </p>
        <p className="text-xs leading-relaxed text-[#44474B]">
          Tidak ada transaksi uang sungguhan.
        </p>
      </div>
    )
  }

  return (
    <section
      aria-label="Informasi simulasi pembayaran"
      className={[
        'rounded-[12px] lg:rounded-2xl border border-[#D8DCE2] lg:border-[#E2E8F0] bg-white p-4 md:px-6 md:py-4 lg:p-5 space-y-2 md:space-y-[7px] lg:space-y-1 lg:shadow-[0_1px_2px_rgba(15,23,42,0.03)]',
        className,
      ]
        .filter(Boolean)
        .join(' ')}
    >
      <h2 className="text-[12px] md:text-[15px] font-semibold lg:font-bold text-[#141A21]">
        Pembayaran disimulasikan
      </h2>
      <p className="text-[12px] md:text-[13px] leading-relaxed text-[#44474B]">
        Tidak ada transaksi uang sungguhan.
      </p>
    </section>
  )
}
