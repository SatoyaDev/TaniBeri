import { useEffect, useState } from 'react'
import { AlertTriangle, Check, ChevronLeft } from 'lucide-react'
import { useAppData } from '../../../context/AppDataContext'
import { getBatchWeightLogs } from '../../../services/api'
import {
  MATURITY_LABELS,
  canRecordOfflineSale as canRecordOfflineSaleForBatch,
  formatHours,
  formatRupiah,
  formatTemp,
  formatWeight,
  roundHalfUp,
} from '../../../utils/formatters'
import Button from '../../ui/Button'

function formatSignedRupiah(amount) {
  if (amount === null || amount === undefined) {
    return '—'
  }
  const numeric = Number(amount)
  if (!Number.isFinite(numeric)) {
    return '—'
  }
  const rounded = roundHalfUp(numeric)
  if (rounded > 0) {
    return `+${formatRupiah(rounded)}`
  }
  if (rounded < 0) {
    return formatRupiah(rounded)
  }
  return 'Rp0'
}

const SHRINKAGE_REASON_LABELS = {
  PENYUSUTAN_ALAMI: 'Penyusutan alami',
  RUSAK_SORTIR: 'Rusak sortir',
  KOREKSI_TIMBANG: 'Koreksi timbang',
}

const ROUTE_LABELS = {
  COLD_STORAGE: 'Cold Storage',
  LANGSUNG_JUAL: 'Jual Langsung',
  EKSPOR: 'Ekspor',
}

function isExportBatch(batch) {
  return (
    batch.storage_route === 'EKSPOR' ||
    batch.status === 'DIALOKASIKAN_EKSPOR' ||
    batch.status === 'DALAM_PENGIRIMAN_KE_ARMADA_EKSPOR' ||
    batch.status === 'DISERAHKAN_KE_ARMADA_EKSPOR'
  )
}

function formatTempWithSpace(celsius) {
  const formatted = formatTemp(celsius)
  if (formatted === '-') {
    return '-'
  }
  return formatted.replace('°C', ' °C')
}

function getCategoryMetaLabel(batch) {
  if (batch.status === 'MENUNGGU_KEPUTUSAN_ALOKASI') {
    return 'Menunggu Alokasi'
  }
  if (isExportBatch(batch)) {
    return 'Ekspor'
  }
  if (batch.category === 'FLASH_SALE') {
    return 'Flash Sale'
  }
  if (batch.category === 'PREMIUM') {
    return 'Premium'
  }
  return String(batch.status || '-').replace(/_/g, ' ')
}

function getMaturityMetaLabel(maturityLevel) {
  if (maturityLevel === 'SIAP_EKSPOR') {
    return 'Siap Ekspor'
  }
  return MATURITY_LABELS[maturityLevel] || maturityLevel || '-'
}

function getManagerDecisionLabel(batch) {
  const routeLabel = ROUTE_LABELS[batch.storage_route] || batch.storage_route
  if (batch.status === 'MENUNGGU_KEPUTUSAN_ALOKASI' || !routeLabel) {
    return 'Menunggu keputusan'
  }
  if (
    batch.routing_decision_status === 'DIUBAH' ||
    batch.routing_decision_status === 'DIUBAH_PENGELOLA'
  ) {
    return `Diubah pengelola: ${routeLabel}`
  }
  return `Disetujui: ${routeLabel}`
}

/**
 * Halaman Detail Batch bertema Berry Slate (inline di dalam `/hub/stok` tanpa mengubah rute URL).
 * Menampilkan 4 kartu bertumpuk: Umur simpan dua fase, Harga dan jadwal flash sale,
 * Keputusan alokasi, dan Riwayat timbang ulang.
 */
export default function BatchDetailModal({
  batch,
  onClose,
  onOpenOfflineSale,
  hasActiveAdvisory = false,
  disableEscapeClose = false,
  handleApiError,
}) {
  const { refreshTrigger } = useAppData()
  const [weightLogs, setWeightLogs] = useState([])
  const [loadingLogs, setLoadingLogs] = useState(false)

  useEffect(() => {
    if (disableEscapeClose) {
      return undefined
    }
    const onKeyDown = (event) => {
      if (event.key === 'Escape') {
        onClose()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [onClose, disableEscapeClose])

  useEffect(() => {
    if (!batch?.batch_id) {
      return undefined
    }
    let cancelled = false

    async function loadLogs() {
      setLoadingLogs(true)
      try {
        const logs = await getBatchWeightLogs(batch.batch_id)
        if (!cancelled) {
          setWeightLogs(Array.isArray(logs) ? logs : [])
        }
      } catch (error) {
        if (!cancelled) {
          handleApiError(error, 'Gagal memuat riwayat timbang ulang batch.')
        }
      } finally {
        if (!cancelled) {
          setLoadingLogs(false)
        }
      }
    }

    loadLogs()
    return () => {
      cancelled = true
    }
  }, [batch?.batch_id, handleApiError, refreshTrigger])

  if (!batch) {
    return null
  }

  const phase1 = batch.monitoring_phase_1_outside
  const phase2 = batch.monitoring_phase_2_cold_storage
  const schedule = Array.isArray(batch.flash_sale_schedule)
    ? [...batch.flash_sale_schedule].sort(
        (a, b) => Number(b.max_hours) - Number(a.max_hours)
      )
    : []
  const isExport = isExportBatch(batch)
  const isPendingAlloc = batch.status === 'MENUNGGU_KEPUTUSAN_ALOKASI'
  const isManualPrice = batch.price_source === 'MANUAL'
  const canRecordOfflineSale = canRecordOfflineSaleForBatch(batch)
  const hasUpperBound =
    batch.upper_bound_price_per_kg !== null &&
    batch.upper_bound_price_per_kg !== undefined &&
    Number.isFinite(Number(batch.upper_bound_price_per_kg))
  const hasHubMargin =
    batch.hub_net_margin_per_kg !== null &&
    batch.hub_net_margin_per_kg !== undefined &&
    Number.isFinite(Number(batch.hub_net_margin_per_kg))
  const hubMargin = hasHubMargin ? Number(batch.hub_net_margin_per_kg) : null
  const isNegativeMargin = hubMargin !== null && hubMargin < 0

  const totalKg = Number(batch.weight_kg || 0)
  const availableKg = Number(batch.available_kg || 0)
  const weightSummary =
    !isExport && !isPendingAlloc && availableKg > 0 && availableKg < totalKg
      ? `${formatWeight(availableKg)} bebas`
      : formatWeight(availableKg > 0 ? availableKg : totalKg)

  const rec = batch.routing_recommendation
  const recommendedRouteLabel = rec?.recommended_route
    ? ROUTE_LABELS[rec.recommended_route] || rec.recommended_route
    : '—'

  return (
    <div className="space-y-4 md:space-y-6">
      {/* Header Halaman Detail Batch */}
      <header className="space-y-2 md:space-y-2.5">
        <button
          type="button"
          onClick={onClose}
          className="inline-flex items-center gap-1 text-sm font-medium text-[#004E5E] hover:underline"
        >
          <ChevronLeft className="w-4 h-4" aria-hidden="true" />
          <span>Kembali ke Stok</span>
        </button>

        <h1 className="font-display font-semibold text-[26px] md:text-[30px] lg:text-[34px] leading-[1.15] md:leading-[1.1] tracking-[-0.01em] text-[#141A21]">
          Detail {batch.batch_id}
        </h1>

        <p className="text-[13px] md:text-[13.5px] text-[#44474B]">
          {batch.farmer_name} · {getMaturityMetaLabel(batch.maturity_level)} ·
          Grade {batch.grade} · {weightSummary} · {getCategoryMetaLabel(batch)}
        </p>

        {!isExport ? (
          <div className="pt-0.5">
            <span className="inline-flex items-center gap-1 rounded-md bg-[#DBF5FF] px-3 py-1 text-[11.5px] font-semibold text-[#004E5E]">
              <Check className="w-3.5 h-3.5" aria-hidden="true" />
              Harga Dasar Petani Terlindungi
            </span>
          </div>
        ) : null}
      </header>

      {/* 4 Kartu Putih Bertumpuk */}
      <div className="space-y-4 md:space-y-5">
        {/* Kartu 1: Umur simpan dua fase */}
        <section className="rounded-xl border border-[#D8DCE2] bg-white p-4 md:p-6 space-y-3">
          <h2 className="text-[16px] font-semibold text-[#141A21]">
            Umur simpan dua fase
          </h2>

          {/* Fase 1 */}
          <div className="space-y-2">
            <h3 className="text-[13px] font-semibold text-[#004E5E]">
              Fase 1 · di luar cold storage
            </h3>
            {phase1 ? (
              <dl className="space-y-2 text-[13.5px]">
                <div className="flex items-center justify-between gap-4">
                  <dt className="text-[#44474B]">
                    {phase1.source === 'STATIC_FALLBACK'
                      ? 'Fallback statis'
                      : 'BMKG'}{' '}
                    {formatTempWithSpace(phase1.ambient_temp_c)} ·{' '}
                    {phase1.humidity_percent}%
                  </dt>
                  <dd className="font-mono font-semibold text-[#141A21] shrink-0">
                    {formatHours(phase1.hours_outside)}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-4">
                  <dt className="text-[#44474B]">Perkiraan setelah fase 1</dt>
                  <dd className="font-mono font-semibold text-[#141A21] shrink-0">
                    {formatHours(
                      phase1.estimated_shelf_life_after_phase_1_hours
                    )}
                  </dd>
                </div>
              </dl>
            ) : (
              <p className="text-[13px] text-[#44474B]">
                Belum ada data fase 1 untuk batch ini.
              </p>
            )}
          </div>

          {/* Fase 2 */}
          <div className="space-y-2 pt-1">
            <h3 className="text-[13px] font-semibold text-[#004E5E]">
              Fase 2 · di cold storage
            </h3>
            {phase2 ? (
              <dl className="space-y-2 text-[13.5px]">
                <div className="flex items-center justify-between gap-4">
                  <dt className="text-[#44474B]">
                    {phase2.cold_storage_partner}
                  </dt>
                  <dd className="font-mono font-semibold text-[#141A21] shrink-0">
                    {formatTemp(phase2.storage_temp_c)} ·{' '}
                    {formatHours(phase2.hours_in_storage)}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-4">
                  <dt className="text-[#44474B]">Sisa umur sekarang</dt>
                  <dd className="font-mono font-semibold text-[#141A21] shrink-0">
                    {formatHours(phase2.remaining_shelf_life_hours)}
                  </dd>
                </div>
              </dl>
            ) : (
              <p className="text-[13px] text-[#44474B]">
                Belum ada data: batch belum masuk cold storage.
              </p>
            )}
          </div>
        </section>

        {/* Kartu 2: Harga dan jadwal flash sale */}
        <section className="rounded-xl border border-[#D8DCE2] bg-white p-4 md:p-6 space-y-3.5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-[16px] font-semibold text-[#141A21]">
              Harga dan jadwal flash sale
            </h2>
            {!isExport && isManualPrice ? (
              <span className="inline-flex items-center rounded-md bg-[#EFF1F4] px-2.5 py-0.5 text-[11px] font-semibold text-[#44474B] shrink-0">
                Harga Manual
              </span>
            ) : null}
          </div>

          {isExport ? (
            <div className="space-y-3">
              <p className="text-[13px] text-[#44474B]">
                Batch ekspor tidak dijual lewat katalog.
              </p>
              <dl className="space-y-2 text-[13.5px]">
                <div className="flex items-center justify-between gap-4">
                  <dt className="text-[#44474B]">Harga ekspor</dt>
                  <dd className="font-mono font-semibold text-[#141A21] shrink-0">
                    {formatRupiah(batch.recommended_price_per_kg)}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-4">
                  <dt className="text-[#44474B]">Harga dasar petani</dt>
                  <dd className="font-mono font-semibold text-[#141A21] shrink-0">
                    {formatRupiah(batch.floor_price_per_kg)}
                  </dd>
                </div>
                {hubMargin !== null ? (
                  <div className="flex items-center justify-between gap-4">
                    <dt className="text-[#44474B]">
                      Proyeksi margin kas / kg setoran
                    </dt>
                    <dd
                      className={[
                        'font-mono font-semibold shrink-0',
                        isNegativeMargin
                          ? 'text-[#AE2D3F]'
                          : hubMargin > 0
                            ? 'text-[#1E7E34]'
                            : 'text-[#141A21]',
                      ].join(' ')}
                    >
                      {formatSignedRupiah(hubMargin)}
                    </dd>
                  </div>
                ) : null}
              </dl>
              <p className="text-[12px] leading-relaxed text-[#44474B]">
                Margin ekspor dihitung dari harga ekspor dikurangi harga dasar
                petani dan estimasi biaya logistik.
              </p>
            </div>
          ) : (
            <>
              <dl className="space-y-2.5 text-[13.5px]">
                <div className="flex items-center justify-between gap-4">
                  <dt className="text-[#44474B]">Harga jual normal</dt>
                  <dd className="font-mono font-semibold text-[#141A21] shrink-0">
                    {formatRupiah(batch.normal_price_per_kg)}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-4">
                  <dt className="text-[#44474B]">Harga berlaku sekarang</dt>
                  <dd className="font-mono font-semibold text-[#141A21] shrink-0">
                    {formatRupiah(batch.recommended_price_per_kg)}
                  </dd>
                </div>
                {hasUpperBound ? (
                  <div className="flex items-center justify-between gap-4">
                    <dt className="text-[#44474B]">Harga aman minimum</dt>
                    <dd className="font-mono font-semibold text-[#004E5E] shrink-0">
                      {formatRupiah(batch.upper_bound_price_per_kg)}
                    </dd>
                  </div>
                ) : null}
                <div className="flex items-center justify-between gap-4">
                  <dt className="text-[#44474B]">Harga dasar petani</dt>
                  <dd className="font-mono font-semibold text-[#141A21] shrink-0">
                    {formatRupiah(batch.floor_price_per_kg)}
                  </dd>
                </div>
                {hubMargin !== null ? (
                  <div
                    title="Proyeksi margin kas kelompok per kg setoran setelah hak petani penuh, biaya logistik/operasional/simpan, dan prakiraan porsi flash sale serta susut."
                    className="flex items-center justify-between gap-4 pt-1 border-t border-[#EFF1F4]"
                  >
                    <dt className="text-[#44474B]">
                      Proyeksi margin kas / kg setoran
                    </dt>
                    <dd
                      className={[
                        'font-mono font-semibold shrink-0',
                        isNegativeMargin
                          ? 'text-[#AE2D3F]'
                          : hubMargin > 0
                            ? 'text-[#1E7E34]'
                            : 'text-[#141A21]',
                      ].join(' ')}
                    >
                      {formatSignedRupiah(hubMargin)}
                    </dd>
                  </div>
                ) : null}
              </dl>

              {isNegativeMargin ? (
                <div className="rounded-lg border border-[#E0C68C] bg-[#FEF3C7] px-3.5 py-2.5 flex items-start gap-2 text-[12px] font-medium text-[#78350F] leading-snug">
                  <AlertTriangle
                    aria-hidden="true"
                    className="w-4 h-4 shrink-0 text-[#B45309] mt-0.5"
                  />
                  <span>
                    Proyeksi margin kas hub negatif (
                    {formatSignedRupiah(hubMargin)} / kg setoran) setelah
                    memperhitungkan hak petani penuh, biaya, dan prakiraan susut
                    atau diskon flash sale.
                  </span>
                </div>
              ) : (
                <p className="text-[12px] leading-relaxed text-[#44474B]">
                  Proyeksi margin kas per kg setoran memperhitungkan hak petani
                  penuh untuk seluruh setoran, biaya logistik/operasional/simpan,
                  serta prakiraan porsi flash sale dan susut.
                </p>
              )}

              {schedule.length > 0 ? (
                <div className="pt-2 border-t border-[#EFF1F4] space-y-2">
                  <h3 className="text-[12.5px] font-semibold text-[#141A21]">
                    Jadwal flash sale otomatis ({schedule.length} tier)
                  </h3>
                  <dl className="space-y-2 text-[13px]">
                    {schedule.map((tier) => (
                      <div
                        key={tier.max_hours}
                        className="flex items-center justify-between gap-4"
                      >
                        <dt className="text-[#44474B]">
                          ≤ {tier.max_hours} jam · diskon{' '}
                          {tier.discount_percent}%
                        </dt>
                        <dd className="font-mono font-semibold text-[#141A21] shrink-0">
                          {formatRupiah(tier.price_per_kg)}
                          {tier.is_at_floor_price ? ' (harga dasar)' : ''}
                        </dd>
                      </div>
                    ))}
                  </dl>
                </div>
              ) : null}

              <p className="text-[12px] leading-relaxed text-[#44474B]">
                {isManualPrice
                  ? 'Harga manual aktif: harga jual bersifat tetap dan tidak turun otomatis mengikuti jadwal flash sale. Hak petani tetap dibayar sebesar harga dasar untuk seluruh setoran.'
                  : 'Diskon tidak pernah di bawah harga dasar. Hak petani tetap dibayar sebesar harga dasar untuk seluruh setoran tanpa perlu konfirmasi ulang.'}
              </p>
            </>
          )}
        </section>

        {/* Kartu 3: Keputusan alokasi */}
        <section className="rounded-xl border border-[#D8DCE2] bg-white p-4 md:p-6 space-y-3">
          <h2 className="text-[16px] font-semibold text-[#141A21]">
            Keputusan alokasi
          </h2>

          <p className="inline-flex items-center gap-1.5 text-[12.5px] font-semibold text-[#004E5E]">
            <span aria-hidden="true">✦</span>
            <span>AI merekomendasikan, Anda memutuskan</span>
          </p>

          <dl className="space-y-2 text-[13.5px]">
            <div className="flex items-center justify-between gap-4">
              <dt className="text-[#44474B]">Rekomendasi AI</dt>
              <dd className="font-semibold text-[#141A21] text-right">
                {recommendedRouteLabel}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-4">
              <dt className="text-[#44474B]">Keputusan pengelola</dt>
              <dd className="font-semibold text-[#141A21] text-right">
                {getManagerDecisionLabel(batch)}
              </dd>
            </div>
          </dl>

          <p className="text-[13px] leading-relaxed text-[#44474B] pt-0.5">
            Alasan AI:{' '}
            {rec?.analysis_status === 'MENUNGGU'
              ? 'AI sedang menganalisis ringkasan dan rekomendasi alokasi...'
              : rec?.summary || batch.routing_note || '—'}
          </p>
        </section>

        {/* Kartu 4: Riwayat timbang ulang */}
        <section className="rounded-xl border border-[#D8DCE2] bg-white p-4 md:p-6 space-y-3">
          <h2 className="text-[16px] font-semibold text-[#141A21]">
            Riwayat timbang ulang
          </h2>

          {loadingLogs ? (
            <p className="text-[13px] text-[#44474B]">
              Memuat riwayat timbang ulang...
            </p>
          ) : weightLogs.length === 0 ? (
            <p className="text-[13px] text-[#44474B]">
              Belum ada timbang ulang.
            </p>
          ) : (
            <ul className="space-y-2.5 text-[13px] md:text-[13.5px]">
              {weightLogs.map((log) => (
                <li
                  key={log.log_id}
                  className="flex items-start md:items-center justify-between gap-3"
                >
                  <span className="text-[#44474B] min-w-0 break-words">
                    {log.order_id ? (
                      <>
                        <span className="font-mono">{log.order_id}</span> ·{' '}
                      </>
                    ) : (
                      ''
                    )}
                    {SHRINKAGE_REASON_LABELS[log.reason] || log.reason}
                  </span>
                  <span className="font-mono font-semibold text-[#141A21] shrink-0 whitespace-nowrap">
                    {formatWeight(log.expected_kg)} →{' '}
                    {formatWeight(log.actual_kg)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {/* Aksi opsional Catat Penjualan Offline untuk batch HUB tanpa banner advisory */}
      {canRecordOfflineSale && !hasActiveAdvisory && onOpenOfflineSale ? (
        <div className="flex justify-end">
          <Button
            variant="secondary"
            size="sm"
            onClick={() => onOpenOfflineSale(batch)}
            className="rounded-lg px-4 py-2 text-[13px] font-medium"
          >
            Catat Penjualan Offline
          </Button>
        </div>
      ) : null}
    </div>
  )
}
