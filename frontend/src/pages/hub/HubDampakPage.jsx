import { useEffect, useState } from 'react'
import { useAppData } from '../../context/AppDataContext'
import { getFarmerStatements, getImpactSummary } from '../../services/api'
import { formatRupiah, formatWeight } from '../../utils/formatters'

function formatPercentNumber(value) {
  const num = Number(value)
  if (!Number.isFinite(num)) {
    return '0'
  }
  return num.toLocaleString('id-ID', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 1,
  })
}

/**
 * Halaman Pengelola Hub – Kas Kelompok & Dampak (`/hub/dampak`, Berry Slate).
 * 100% hanya-baca (BR-27): mencatat kas kelompok tani, dampak susut pangan,
 * perbandingan harga petani, biaya logistik, dan nota hak per petani dari pesanan SELESAI.
 */
export default function HubDampakPage() {
  const { refreshTrigger, handleApiError } = useAppData()

  const [summary, setSummary] = useState(null)
  const [statements, setStatements] = useState([])
  const [pageLoading, setPageLoading] = useState(true)

  useEffect(() => {
    let cancelled = false

    async function loadImpactData() {
      try {
        const [summaryData, statementsData] = await Promise.all([
          getImpactSummary(),
          getFarmerStatements(),
        ])
        if (cancelled) {
          return
        }
        setSummary(summaryData || null)
        setStatements(Array.isArray(statementsData) ? statementsData : [])
      } catch (error) {
        if (!cancelled) {
          handleApiError(error, 'Gagal memuat ringkasan kas kelompok & dampak.')
        }
      } finally {
        if (!cancelled) {
          setPageLoading(false)
        }
      }
    }

    loadImpactData()
    return () => {
      cancelled = true
    }
  }, [handleApiError, refreshTrigger])

  // KPI 1: Kas kelompok tani (mendukung nilai 0 / negatif, null-safe)
  const kasNetRaw = summary?.kas_kelompok_tani?.net
  const hasKasNet =
    kasNetRaw !== null &&
    kasNetRaw !== undefined &&
    Number.isFinite(Number(kasNetRaw))
  const kasNetValue = pageLoading
    ? '...'
    : formatRupiah(hasKasNet ? kasNetRaw : 0)
  const kasSubtext = pageLoading
    ? 'Memuat kas kelompok...'
    : 'Setelah hak petani & logistik'

  // KPI 2: Susut pangan terhindar
  const foodLossAvoidedRaw = summary?.food_loss_avoided_kg
  const hasFoodLossAvoided =
    foodLossAvoidedRaw !== null &&
    foodLossAvoidedRaw !== undefined &&
    Number.isFinite(Number(foodLossAvoidedRaw))
  const foodLossAvoidedValue = pageLoading
    ? '...'
    : formatWeight(hasFoodLossAvoided ? foodLossAvoidedRaw : 0)
  const foodLossSubtext = pageLoading
    ? 'Memuat data susut pangan...'
    : `Dibanding baseline susut ${formatPercentNumber(summary?.baseline_food_loss_rate_percent ?? 0)}%`

  // KPI 3: Harga petani vs baseline (nullable saat sold_kg = 0)
  const hasPriceUplift =
    summary?.farmer_price_uplift_percent !== null &&
    summary?.farmer_price_uplift_percent !== undefined
  const upliftNumber = hasPriceUplift
    ? Number(summary.farmer_price_uplift_percent)
    : null
  const farmerPriceUpliftValue = pageLoading
    ? '...'
    : !hasPriceUplift || !Number.isFinite(upliftNumber)
      ? '—'
      : `${upliftNumber > 0 ? '+' : ''}${formatPercentNumber(upliftNumber)}%`

  const hasAvgFarmerPrice =
    summary?.avg_farmer_price_per_kg !== null &&
    summary?.avg_farmer_price_per_kg !== undefined &&
    Number.isFinite(Number(summary.avg_farmer_price_per_kg))
  const farmerPriceSubtext = pageLoading
    ? 'Memuat harga petani...'
    : !hasAvgFarmerPrice
      ? 'Belum ada pesanan selesai'
      : `${formatRupiah(summary.avg_farmer_price_per_kg)} vs ${formatRupiah(summary.baseline_farmer_price_per_kg ?? 0)} / kg`

  // KPI 4: Biaya logistik per kg & penghematan vs perjalanan terpisah (nullable)
  const hasLogisticsCostPerKg =
    summary?.logistics_cost_per_kg !== null &&
    summary?.logistics_cost_per_kg !== undefined &&
    Number.isFinite(Number(summary.logistics_cost_per_kg))
  const logisticsCostValue = pageLoading
    ? '...'
    : !hasLogisticsCostPerKg
      ? '—'
      : formatRupiah(summary.logistics_cost_per_kg)

  const savingsRaw = summary?.savings_vs_separate_trips_percent
  const hasSavingsPercent =
    savingsRaw !== null &&
    savingsRaw !== undefined &&
    Number.isFinite(Number(savingsRaw))
  const logisticsSubtext = pageLoading
    ? 'Memuat biaya logistik...'
    : hasSavingsPercent
      ? `Hemat vs terpisah: ${formatPercentNumber(savingsRaw)}%`
      : 'Rata-rata rencana selesai'

  return (
    <div className="space-y-7">
      {/* Header & Badge Info */}
      <header className="space-y-2.5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <h1 className="font-display font-bold text-[30px] lg:text-[34px] leading-[1.1] tracking-[-0.01em] text-[#141A21]">
            Kas Kelompok &amp; Dampak
          </h1>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <span className="inline-flex items-center rounded-lg border border-[#E2E8F0] bg-white px-3 py-1.5 text-xs font-medium text-[#44474B]">
              Hanya baca
            </span>
            <span className="inline-flex items-center rounded-lg border border-[#E2E8F0] bg-white px-3 py-1.5 text-xs font-medium text-[#44474B]">
              Estimasi berdasarkan data simulasi
            </span>
          </div>
        </div>

        <p className="text-sm leading-relaxed text-[#44474B]">
          Hub dikelola kelompok tani. Halaman ini hanya mencatat hak tiap petani
          dan dampak dari pesanan yang sudah Terselesaikan; bukan fitur
          pembayaran atau pembagian kas.
        </p>
      </header>

      {/* 4 Kartu KPI */}
      <section
        aria-label="Ringkasan Kas Kelompok dan Dampak"
        className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4"
      >
        <div className="rounded-2xl border border-[#E2E8F0] bg-white p-5 flex flex-col justify-between">
          <p className="text-xs font-medium text-[#44474B]">
            Kas kelompok tani
          </p>
          <p className="mt-2 font-display font-bold text-[32px] leading-tight tracking-[-0.01em] text-[#0F172A] tabular-nums">
            {kasNetValue}
          </p>
          <p className="mt-1.5 text-xs text-[#44474B]">{kasSubtext}</p>
        </div>

        <div className="rounded-2xl border border-[#E2E8F0] bg-white p-5 flex flex-col justify-between">
          <p className="text-xs font-medium text-[#44474B]">
            Susut pangan terhindar
          </p>
          <p className="mt-2 font-display font-bold text-[32px] leading-tight tracking-[-0.01em] text-[#004E5E] tabular-nums">
            {foodLossAvoidedValue}
          </p>
          <p className="mt-1.5 text-xs text-[#44474B]">{foodLossSubtext}</p>
        </div>

        <div className="rounded-2xl border border-[#E2E8F0] bg-white p-5 flex flex-col justify-between">
          <p className="text-xs font-medium text-[#44474B]">
            Harga petani vs baseline
          </p>
          <p className="mt-2 font-display font-bold text-[32px] leading-tight tracking-[-0.01em] text-[#AE2D3F] tabular-nums">
            {farmerPriceUpliftValue}
          </p>
          <p className="mt-1.5 text-xs text-[#44474B]">{farmerPriceSubtext}</p>
        </div>

        <div className="rounded-2xl border border-[#E2E8F0] bg-white p-5 flex flex-col justify-between">
          <p className="text-xs font-medium text-[#44474B]">
            Biaya logistik per kg
          </p>
          <p className="mt-2 font-display font-bold text-[32px] leading-tight tracking-[-0.01em] text-[#0F172A] tabular-nums">
            {logisticsCostValue}
          </p>
          <p className="mt-1.5 text-xs text-[#44474B]">{logisticsSubtext}</p>
        </div>
      </section>

      {/* Bagian Nota per petani */}
      <section aria-label="Nota per petani" className="space-y-4">
        <h2 className="font-display font-bold text-[22px] leading-snug text-[#141A21]">
          Nota per petani
        </h2>

        {pageLoading ? (
          <div className="rounded-2xl border border-[#E2E8F0] bg-white p-6 text-sm text-[#44474B]">
            Memuat daftar nota per petani...
          </div>
        ) : statements.length === 0 ? (
          <div className="rounded-2xl border border-[#E2E8F0] bg-white p-6 space-y-1.5">
            <h3 className="font-display font-semibold text-lg text-[#141A21]">
              Belum ada nota petani tercatat
            </h3>
            <p className="text-sm text-[#44474B] leading-relaxed">
              Nota petani akan muncul secara otomatis setelah terdapat setoran
              batch dan penjualan online pada pesanan berstatus Terselesaikan.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-start">
            {statements.map((statement) => {
              const lines = Array.isArray(statement.lines)
                ? statement.lines
                : []

              return (
                <article
                  key={statement.farmer_name}
                  className="bg-white border border-[#E2E8F0] rounded-2xl p-6 space-y-4"
                >
                  <div>
                    <h3 className="font-display font-semibold text-[20px] leading-snug text-[#141A21]">
                      Nota: {statement.farmer_name}
                    </h3>
                    <p className="mt-0.5 text-xs text-[#44474B]">
                      Dari pesanan Terselesaikan
                    </p>
                  </div>

                  {/* Tabel rincian batch */}
                  <div className="rounded-xl border border-[#E2E8F0] overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="bg-[#F1F5F9] border-b border-[#E2E8F0] text-xs font-medium text-[#44474B]">
                          <th className="px-4 py-2.5">Batch</th>
                          <th className="px-4 py-2.5">Kg terjual</th>
                          <th className="px-4 py-2.5">Harga dasar</th>
                          <th className="px-4 py-2.5">Subtotal</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E2E8F0] bg-white font-mono text-[13px] text-[#141A21]">
                        {lines.length === 0 ? (
                          <tr>
                            <td
                              colSpan={4}
                              className="px-4 py-4 font-sans text-xs text-[#44474B]"
                            >
                              Belum ada penjualan selesai.
                            </td>
                          </tr>
                        ) : (
                          lines.map((line) => (
                            <tr key={line.batch_id}>
                              <td className="px-4 py-3 font-semibold whitespace-nowrap">
                                {line.batch_id}
                              </td>
                              <td className="px-4 py-3 whitespace-nowrap">
                                {formatWeight(line.sold_kg)}
                              </td>
                              <td className="px-4 py-3 whitespace-nowrap">
                                {formatRupiah(line.floor_price_per_kg)}
                              </td>
                              <td className="px-4 py-3 whitespace-nowrap">
                                {formatRupiah(line.amount)}
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>

                  {/* Kotak Total hak petani */}
                  <div className="bg-slate-100 border border-slate-200 rounded-xl px-4 py-3.5 flex justify-between items-center gap-3">
                    <span className="text-sm font-semibold text-[#141A21]">
                      Total hak petani
                    </span>
                    <span className="font-display font-bold text-[22px] leading-tight tracking-tight text-[#141A21] tabular-nums">
                      {formatRupiah(statement.farmer_payable_amount ?? 0)}
                    </span>
                  </div>

                  {/* Catatan kaki */}
                  <p className="text-xs leading-relaxed text-[#44474B]">
                    Pencatatan hak petani berdasarkan harga dasar. Pembagian kas
                    ditentukan kelompok tani.
                  </p>
                </article>
              )
            })}
          </div>
        )}
      </section>
    </div>
  )
}
