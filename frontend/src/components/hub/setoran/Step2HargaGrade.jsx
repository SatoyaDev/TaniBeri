import { useEffect, useMemo, useRef, useState } from 'react'
import { AlertTriangle, Check } from 'lucide-react'
import { previewBatchPrice } from '../../../services/api'
import {
  MATURITY_LABELS,
  formatRupiah,
  formatWeight,
  roundWeight,
} from '../../../utils/formatters'
import Button from '../../ui/Button'

function parseRupiahDigits(rawValue) {
  const digits = String(rawValue ?? '').replace(/\D/g, '')
  if (!digits) {
    return null
  }
  const num = Number(digits)
  return Number.isSafeInteger(num) ? num : null
}

function formatInputNumber(rawValue) {
  const num = parseRupiahDigits(rawValue)
  if (num === null) {
    return ''
  }
  return num.toLocaleString('id-ID')
}

function getShortMaturityLabel(maturityLevel) {
  if (maturityLevel === 'SIAP_EKSPOR') {
    return 'Cukup Matang'
  }
  return MATURITY_LABELS[maturityLevel] || maturityLevel || '-'
}

function buildBreakdownSummary(preview) {
  if (!preview?.breakdown) {
    return 'Tekan "Hitung Rekomendasi Harga" untuk menghitung rekomendasi harga dari harga pasar acuan dan prakiraan penjualan.'
  }
  const b = preview.breakdown
  const marketRef = formatRupiah(preview.market_reference_price_per_kg)
  const pPremPct = Math.round(Number(b.p_premium || 0) * 100)
  const pFlashPct = Math.round(Number(b.p_flash || 0) * 100)
  const pSusutPct = Math.round(Number(b.p_susut || 0) * 100)
  const cLog = formatRupiah(b.c_logistik_per_kg)
  const cOps = formatRupiah(b.c_operasional_per_kg)
  const escSteps = Number(b.escalation_steps || 0)
  const escSuffix =
    escSteps > 0 && b.adjusted_market_price_per_kg
      ? ` (harga pasar disesuaikan menjadi ${formatRupiah(b.adjusted_market_price_per_kg)})`
      : ''

  return `Dihitung dari harga pasar acuan ${marketRef}, prakiraan penjualan premium ${pPremPct}% (exponential smoothing), flash sale ${pFlashPct}%, susut ${pSusutPct}%, dikurangi biaya logistik ${cLog} dan operasional ${cOps}. Kenaikan bertahap: ${escSteps} langkah${escSuffix}.`
}

/**
 * Input angka rupiah dengan prefix "Rp" dan tipografi Chivo Mono.
 */
function RupiahInput({
  id,
  value,
  onChange,
  onBlur,
  placeholder = '0',
  hasError = false,
  disabled = false,
}) {
  return (
    <div
      className={[
        'flex items-center h-[42px] rounded-lg border bg-white px-3.5 focus-within:border-[#004E5E] transition-colors',
        hasError ? 'border-[#AE2D3F]' : 'border-[#D8DCE2]',
        disabled ? 'opacity-60 bg-[#EFF1F4]/60' : '',
      ].join(' ')}
    >
      <span className="font-mono text-[13.5px] font-medium text-[#141A21] select-none">
        Rp
      </span>
      <input
        id={id}
        type="text"
        inputMode="numeric"
        value={formatInputNumber(value)}
        placeholder={placeholder}
        disabled={disabled}
        onChange={(event) => {
          const digits = event.target.value.replace(/\D/g, '')
          onChange(digits)
        }}
        onBlur={onBlur}
        className="w-full bg-transparent font-mono text-[13.5px] text-[#141A21] placeholder:text-[#44474B]/50 focus:outline-none"
      />
    </div>
  )
}

/**
 * Langkah 2 Input Setoran: Penentuan Harga per Grade (Berry Slate).
 */
export default function Step2HargaGrade({
  grades,
  activeGrade,
  onSelectGrade,
  draftRows,
  pricingByGrade,
  onUpdateGradePricing,
  submitting,
  onBack,
  onContinue,
  showToast,
  handleApiError,
  mobileSubStep = 1,
  onChangeMobileSubStep,
}) {
  const [loadingPreviewGrade, setLoadingPreviewGrade] = useState(null)
  const [selectedFarmerKeyByGrade, setSelectedFarmerKeyByGrade] = useState({})
  const [sentWhatsAppByGrade, setSentWhatsAppByGrade] = useState({})
  const [isMobileViewport, setIsMobileViewport] = useState(
    () =>
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(max-width: 767px)').matches
  )
  const finalPriceDebounceRef = useRef(null)
  const mobileAutoPreviewTimerRef = useRef(null)
  const runPricePreviewRef = useRef(null)
  const requestSeqRef = useRef(0)

  useEffect(() => {
    if (
      typeof window === 'undefined' ||
      typeof window.matchMedia !== 'function'
    ) {
      return undefined
    }
    const mq = window.matchMedia('(max-width: 767px)')
    const onChange = (event) => setIsMobileViewport(event.matches)
    mq.addEventListener('change', onChange)
    return () => mq.removeEventListener('change', onChange)
  }, [])

  const currentPricing = pricingByGrade[activeGrade]
  const prodCost = parseRupiahDigits(currentPricing?.production_cost_per_kg)
  const farmerMargin = parseRupiahDigits(currentPricing?.farmer_margin_per_kg)
  const floorPrice =
    prodCost !== null && farmerMargin !== null ? prodCost + farmerMargin : null
  const finalPrice = parseRupiahDigits(currentPricing?.final_price_per_kg)

  // Daftar petani unik pada grade aktif lengkap dengan ringkasan kg & kematangan
  const uniqueFarmersForActiveGrade = useMemo(() => {
    const seen = new Map()
    draftRows
      .filter((row) => row.grade === activeGrade)
      .forEach((row) => {
        const name = String(row.farmer_name || '').trim()
        const phone = String(row.farmer_phone || '').trim()
        const key = `${name.toLowerCase()}__${phone}`
        const rowKg = roundWeight(row.weight_kg || 0)
        const matLabel = getShortMaturityLabel(row.maturity_level)

        if (!seen.has(key)) {
          seen.set(key, {
            key,
            farmer_name: name,
            farmer_phone: phone,
            total_kg: rowKg,
            maturities: [matLabel],
          })
        } else {
          const existing = seen.get(key)
          existing.total_kg = roundWeight(existing.total_kg + rowKg)
          if (!existing.maturities.includes(matLabel)) {
            existing.maturities.push(matLabel)
          }
        }
      })
    return Array.from(seen.values())
  }, [draftRows, activeGrade])

  const getUniqueFarmersForGrade = (grade) => {
    const seen = new Map()
    draftRows
      .filter((row) => row.grade === grade)
      .forEach((row) => {
        const name = String(row.farmer_name || '').trim()
        const phone = String(row.farmer_phone || '').trim()
        const key = `${name.toLowerCase()}__${phone}`
        if (!seen.has(key)) {
          seen.set(key, { key, farmer_name: name, farmer_phone: phone })
        }
      })
    return Array.from(seen.values())
  }

  useEffect(() => {
    return () => {
      if (finalPriceDebounceRef.current) {
        window.clearTimeout(finalPriceDebounceRef.current)
      }
      if (mobileAutoPreviewTimerRef.current) {
        window.clearTimeout(mobileAutoPreviewTimerRef.current)
      }
    }
  }, [])

  // Memanggil price-preview tanpa farmer_* (rekomendasi + jadwal) lalu per petani untuk WA (§6.2)
  const runPricePreview = async (
    grade,
    {
      productionCost,
      margin,
      finalPriceOverride = null,
      resetFinalToRecommended = false,
    }
  ) => {
    const seq = ++requestSeqRef.current
    setLoadingPreviewGrade(grade)

    try {
      const basePayload = {
        grade,
        production_cost_per_kg: productionCost,
        farmer_margin_per_kg: margin,
      }
      if (finalPriceOverride !== null && finalPriceOverride !== undefined) {
        basePayload.final_price_per_kg = finalPriceOverride
      }

      const basePreview = await previewBatchPrice(basePayload)
      if (seq !== requestSeqRef.current) {
        return
      }

      const effectiveFinal = resetFinalToRecommended
        ? basePreview.recommended_price_per_kg
        : (finalPriceOverride ?? basePreview.final_price_per_kg)

      // Panggil per petani unik di grade terkait agar masing-masing punya tautan wa.me sendiri
      const farmers = getUniqueFarmersForGrade(grade)
      const farmerResults = await Promise.all(
        farmers.map(async (farmer) => {
          const res = await previewBatchPrice({
            grade,
            production_cost_per_kg: productionCost,
            farmer_margin_per_kg: margin,
            final_price_per_kg: effectiveFinal,
            farmer_name: farmer.farmer_name,
            farmer_phone: farmer.farmer_phone,
          })
          return {
            key: farmer.key,
            farmer_name: farmer.farmer_name,
            farmer_phone: farmer.farmer_phone,
            draft_message: res.farmer_whatsapp_draft_message,
            whatsapp_url: res.farmer_whatsapp_url,
          }
        })
      )

      if (seq !== requestSeqRef.current) {
        return
      }

      onUpdateGradePricing(grade, (prev) => ({
        ...prev,
        preview: basePreview,
        previewFloorKey: `${productionCost}|${margin}`,
        final_price_per_kg: String(effectiveFinal),
        farmerPreviews: farmerResults,
      }))
    } catch (error) {
      handleApiError(error)
    } finally {
      if (seq === requestSeqRef.current) {
        setLoadingPreviewGrade(null)
      }
    }
  }

  useEffect(() => {
    runPricePreviewRef.current = runPricePreview
  })

  // Auto price-preview khusus mobile saat masuk Langkah 2 / ganti grade / ubah biaya & margin
  useEffect(() => {
    if (!isMobileViewport) {
      return undefined
    }
    if (!prodCost || prodCost <= 0 || !farmerMargin || farmerMargin <= 0) {
      return undefined
    }
    const expectedFloorKey = `${prodCost}|${farmerMargin}`
    if (
      currentPricing?.preview &&
      currentPricing?.previewFloorKey === expectedFloorKey
    ) {
      return undefined
    }

    const delayMs = currentPricing?.preview ? 350 : 50
    mobileAutoPreviewTimerRef.current = window.setTimeout(() => {
      if (runPricePreviewRef.current) {
        runPricePreviewRef.current(activeGrade, {
          productionCost: prodCost,
          margin: farmerMargin,
          resetFinalToRecommended: true,
        })
      }
    }, delayMs)

    return () => {
      if (mobileAutoPreviewTimerRef.current) {
        window.clearTimeout(mobileAutoPreviewTimerRef.current)
      }
    }
  }, [
    isMobileViewport,
    activeGrade,
    prodCost,
    farmerMargin,
    currentPricing?.preview,
    currentPricing?.previewFloorKey,
  ])

  const handleCalculatePreview = () => {
    if (!prodCost || prodCost <= 0 || !farmerMargin || farmerMargin <= 0) {
      showToast(
        'Biaya produksi dan margin petani per kg harus berupa angka bulat lebih dari 0.',
        'error'
      )
      return
    }
    runPricePreview(activeGrade, {
      productionCost: prodCost,
      margin: farmerMargin,
      resetFinalToRecommended: true,
    })
  }

  const handleFloorFieldChange = (field, rawDigits) => {
    if (finalPriceDebounceRef.current) {
      window.clearTimeout(finalPriceDebounceRef.current)
    }
    onUpdateGradePricing(activeGrade, (prev) => ({
      ...prev,
      [field]: rawDigits,
      confirmed: false,
    }))
  }

  const handleFinalPriceChange = (rawDigits) => {
    if (finalPriceDebounceRef.current) {
      window.clearTimeout(finalPriceDebounceRef.current)
    }

    onUpdateGradePricing(activeGrade, (prev) => ({
      ...prev,
      final_price_per_kg: rawDigits,
    }))

    const nextFinal = parseRupiahDigits(rawDigits)
    const isFloorSynced =
      currentPricing?.preview &&
      currentPricing?.previewFloorKey === `${prodCost}|${farmerMargin}`

    if (
      isFloorSynced &&
      floorPrice !== null &&
      nextFinal !== null &&
      nextFinal >= floorPrice
    ) {
      const targetGrade = activeGrade
      const targetProd = prodCost
      const targetMargin = farmerMargin
      finalPriceDebounceRef.current = window.setTimeout(() => {
        runPricePreview(targetGrade, {
          productionCost: targetProd,
          margin: targetMargin,
          finalPriceOverride: nextFinal,
          resetFinalToRecommended: false,
        })
      }, 300)
    }
  }

  const handleFinalPriceBlur = () => {
    if (
      floorPrice !== null &&
      finalPrice !== null &&
      finalPrice < floorPrice
    ) {
      showToast(
        `Harga jual tidak boleh di bawah harga dasar petani (${formatRupiah(floorPrice)}).`,
        'error'
      )
    }
  }

  const markFarmerWhatsAppSent = (grade, farmerKey) => {
    setSentWhatsAppByGrade((prev) => ({
      ...prev,
      [`${grade}__${farmerKey}`]: true,
    }))
  }

  const getGradeValidationIssue = (grade) => {
    const g = pricingByGrade[grade]
    if (!g) {
      return `Lengkapi data harga untuk Grade ${grade}.`
    }
    const pCost = parseRupiahDigits(g.production_cost_per_kg)
    const fMargin = parseRupiahDigits(g.farmer_margin_per_kg)
    const fPrice = parseRupiahDigits(g.final_price_per_kg)
    if (!pCost || pCost <= 0 || !fMargin || fMargin <= 0) {
      return `Lengkapi biaya produksi dan margin petani untuk Grade ${grade}.`
    }
    if (!g.preview) {
      return `Hitung rekomendasi harga terlebih dahulu untuk Grade ${grade}.`
    }
    if (g.previewFloorKey !== `${pCost}|${fMargin}`) {
      return `Biaya produksi atau margin Grade ${grade} berubah — hitung ulang rekomendasi harga terlebih dahulu.`
    }
    if (!fPrice || fPrice <= 0) {
      return `Masukkan harga final per kg yang valid untuk Grade ${grade}.`
    }
    const gFloor = pCost + fMargin
    if (fPrice < gFloor) {
      return `Harga final Grade ${grade} tidak boleh di bawah harga dasar petani (${formatRupiah(gFloor)}).`
    }
    if (g.confirmed !== true) {
      return `Menunggu persetujuan petani untuk Grade ${grade}.`
    }
    return null
  }

  const isGradeReady = (grade) => getGradeValidationIssue(grade) === null
  const allGradesReady = grades.length > 0 && grades.every(isGradeReady)

  const isActivePreviewStale =
    Boolean(currentPricing?.preview) &&
    currentPricing?.previewFloorKey !== `${prodCost}|${farmerMargin}`

  const isFinalBelowFloor =
    floorPrice !== null && finalPrice !== null && finalPrice < floorPrice

  const canConfirmActiveGrade =
    Boolean(currentPricing?.preview) &&
    !isActivePreviewStale &&
    !isFinalBelowFloor &&
    finalPrice !== null &&
    finalPrice > 0

  const activePreview = currentPricing?.preview
  const activeFarmerPreviews = currentPricing?.farmerPreviews || []
  const selectedFarmerKey =
    selectedFarmerKeyByGrade[activeGrade] ||
    activeFarmerPreviews[0]?.key ||
    uniqueFarmersForActiveGrade[0]?.key ||
    ''
  const activeFarmerPreview =
    activeFarmerPreviews.find((f) => f.key === selectedFarmerKey) ||
    activeFarmerPreviews[0] ||
    null

  const warningsList =
    !isFinalBelowFloor && Array.isArray(activePreview?.warnings)
      ? activePreview.warnings
      : []

  const flashSaleSchedule = Array.isArray(activePreview?.flash_sale_schedule)
    ? activePreview.flash_sale_schedule
    : []

  const isActiveGradeReady = isGradeReady(activeGrade)
  const activeGradeIssue = getGradeValidationIssue(activeGrade)
  const otherUnreadyGrades = grades.filter(
    (grade) => grade !== activeGrade && !isGradeReady(grade)
  )
  const nextUnreadyGrade = otherUnreadyGrades[0] || null

  const continueHelperMessage = (() => {
    if (allGradesReady) {
      return 'Semua harga sudah disetujui petani. Saat ditekan, setoran tersimpan dan sistem mulai menganalisis alokasi.'
    }
    if (activeGradeIssue && otherUnreadyGrades.length > 0) {
      const othersLabel = otherUnreadyGrades
        .map((g) => `Grade ${g}`)
        .join(', ')
      return `${activeGradeIssue} (${othersLabel} juga belum selesai.)`
    }
    if (activeGradeIssue) {
      return activeGradeIssue
    }
    if (nextUnreadyGrade) {
      return getGradeValidationIssue(nextUnreadyGrade)
    }
    return 'Tombol "Lanjutkan" aktif setelah petani menyetujui. Saat ditekan, setoran tersimpan dan sistem mulai menganalisis alokasi.'
  })()

  const handleMobileGoTo2b = () => {
    if (!prodCost || prodCost <= 0 || !farmerMargin || farmerMargin <= 0) {
      showToast(
        'Biaya produksi dan margin petani per kg harus berupa angka bulat lebih dari 0.',
        'error'
      )
      return
    }
    if (!activePreview || isActivePreviewStale) {
      runPricePreview(activeGrade, {
        productionCost: prodCost,
        margin: farmerMargin,
        resetFinalToRecommended: true,
      })
      return
    }
    if (onChangeMobileSubStep) {
      onChangeMobileSubStep(2)
    }
  }

  const handleMobileGoTo2c = () => {
    if (isFinalBelowFloor && floorPrice !== null) {
      showToast(
        `Harga jual tidak boleh di bawah harga dasar petani (${formatRupiah(floorPrice)}).`,
        'error'
      )
      return
    }
    if (!finalPrice || finalPrice <= 0) {
      showToast('Masukkan harga final per kg terlebih dahulu.', 'error')
      return
    }
    if (onChangeMobileSubStep) {
      onChangeMobileSubStep(3)
    }
  }

  // Sub-komponen kartu petani per baris untuk Kartu 4
  const renderFarmerRows = () => (
    <div className="space-y-2.5">
      <p className="text-[12px] font-medium text-[#44474B]">
        Petani pada Grade {activeGrade} ({uniqueFarmersForActiveGrade.length})
      </p>
      <div className="space-y-2.5">
        {uniqueFarmersForActiveGrade.map((farmer) => {
          const farmerPreview = activeFarmerPreviews.find(
            (p) => p.key === farmer.key
          )
          const isSent = Boolean(
            sentWhatsAppByGrade[`${activeGrade}__${farmer.key}`]
          )
          const isSelected = farmer.key === selectedFarmerKey
          const waDisabled = isFinalBelowFloor || !farmerPreview?.whatsapp_url

          return (
            <div
              key={farmer.key}
              onClick={() =>
                setSelectedFarmerKeyByGrade((prev) => ({
                  ...prev,
                  [activeGrade]: farmer.key,
                }))
              }
              className={[
                'rounded-xl border bg-white p-3.5 flex flex-wrap items-center justify-between gap-3 transition-colors cursor-pointer',
                isSelected
                  ? 'border-[#004E5E]/40 bg-white'
                  : 'border-[#D8DCE2] hover:border-[#B8C0CC]',
              ].join(' ')}
            >
              <div className="min-w-0">
                <p className="text-[14px] font-semibold text-[#141A21] leading-snug truncate">
                  {farmer.farmer_name}
                </p>
                <p className="mt-0.5 text-[12px] text-[#44474B]">
                  <span className="font-mono">
                    {formatWeight(farmer.total_kg)}
                  </span>{' '}
                  · {farmer.maturities.join(', ')}
                </p>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <span
                  className={[
                    'inline-flex items-center rounded-md px-2.5 py-1 text-[11px] font-medium whitespace-nowrap',
                    isSent
                      ? 'bg-[#DBF5FF] text-[#004E5E] font-semibold'
                      : 'bg-[#EFF1F4] text-[#44474B]',
                  ].join(' ')}
                >
                  {isSent ? 'Sudah dikirim' : 'Belum dikirim'}
                </span>

                {waDisabled ? (
                  <button
                    type="button"
                    disabled
                    onClick={(event) => event.stopPropagation()}
                    className="rounded-lg border border-[#D8DCE2] bg-white px-3 py-1.5 text-[12px] font-medium text-[#004E5E] opacity-50 cursor-not-allowed whitespace-nowrap"
                  >
                    Kirim via WhatsApp
                  </button>
                ) : (
                  <a
                    href={farmerPreview.whatsapp_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={(event) => {
                      event.stopPropagation()
                      markFarmerWhatsAppSent(activeGrade, farmer.key)
                    }}
                    className="rounded-lg border border-[#D8DCE2] bg-white px-3 py-1.5 text-[12px] font-medium text-[#004E5E] hover:bg-[#EFF1F4] transition-colors whitespace-nowrap"
                  >
                    Kirim via WhatsApp
                  </a>
                )}
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )

  return (
    <>
      {/* Tampilan Mobile (< md) — 3 Sub-Langkah (2a, 2b, 2c) */}
      <div className="md:hidden space-y-4 pb-28">
        {/* Tab Grade Mobile */}
        <div className="flex flex-wrap items-center gap-2">
          {['A', 'B'].map((grade) => {
            const countForGrade = draftRows.filter(
              (row) => row.grade === grade
            ).length
            const isEmptyGrade = countForGrade === 0
            const isActive = !isEmptyGrade && grade === activeGrade
            const isConfirmed = !isEmptyGrade && isGradeReady(grade)
            return (
              <button
                key={`mobile-tab-${grade}`}
                type="button"
                disabled={isEmptyGrade}
                onClick={() => {
                  if (!isEmptyGrade) {
                    onSelectGrade(grade)
                  }
                }}
                className={[
                  'px-4 py-2 rounded-lg text-[13px] inline-flex items-center gap-1.5 border transition-colors',
                  isActive
                    ? 'bg-[#004E5E] text-white border-[#004E5E] font-semibold'
                    : isEmptyGrade
                      ? 'bg-white text-[#44474B]/75 border-[#D8DCE2] font-semibold cursor-not-allowed'
                      : 'bg-white text-[#44474B] border-[#D8DCE2] font-medium',
                ].join(' ')}
              >
                <span>
                  {isEmptyGrade
                    ? `Grade ${grade} (0 setoran)`
                    : `Grade ${grade}`}
                </span>
                {isConfirmed ? (
                  <Check className="w-3.5 h-3.5" aria-hidden="true" />
                ) : null}
              </button>
            )
          })}
        </div>

        {/* Sub-langkah 2a: Harga Dasar & Rekomendasi */}
        {mobileSubStep === 1 ? (
          <>
            <section className="rounded-xl border border-[#D8DCE2] bg-white p-5 space-y-4">
              <h2 className="text-[15.5px] font-semibold text-[#141A21]">
                1. Harga dasar petani (hard floor)
              </h2>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label
                    htmlFor={`mobile-prod-cost-${activeGrade}`}
                    className="block text-xs text-[#44474B]"
                  >
                    Biaya produksi / kg
                  </label>
                  <RupiahInput
                    id={`mobile-prod-cost-${activeGrade}`}
                    value={currentPricing?.production_cost_per_kg ?? ''}
                    onChange={(val) =>
                      handleFloorFieldChange('production_cost_per_kg', val)
                    }
                    placeholder="28.000"
                  />
                </div>

                <div className="space-y-1">
                  <label
                    htmlFor={`mobile-farmer-margin-${activeGrade}`}
                    className="block text-xs text-[#44474B]"
                  >
                    Margin petani / kg
                  </label>
                  <RupiahInput
                    id={`mobile-farmer-margin-${activeGrade}`}
                    value={currentPricing?.farmer_margin_per_kg ?? ''}
                    onChange={(val) =>
                      handleFloorFieldChange('farmer_margin_per_kg', val)
                    }
                    placeholder="7.000"
                  />
                </div>
              </div>

              <div className="rounded-lg bg-[#EFF1F4] p-4 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-xs text-[#44474B]">
                    Harga dasar = biaya + margin
                  </p>
                  <p className="mt-0.5 text-xl font-bold tracking-tight text-[#141A21]">
                    {floorPrice !== null
                      ? `${formatRupiah(floorPrice)} / kg`
                      : '—'}
                  </p>
                </div>
                <span className="inline-flex items-center rounded-md bg-[#DBF5FF] px-2.5 py-1 text-[11px] font-semibold text-[#004E5E]">
                  Harga dasar terlindungi
                </span>
              </div>
            </section>

            <section className="rounded-xl border border-[#D8DCE2] bg-white p-5 space-y-3.5">
              <h2 className="text-[15.5px] font-semibold text-[#141A21]">
                2. Rekomendasi harga
              </h2>

              <div className="rounded-lg bg-[#EFF1F4] p-4">
                <p className="text-xs text-[#44474B]">
                  Rekomendasi harga premium
                </p>
                <p className="mt-0.5 text-xl font-bold tracking-tight text-[#141A21]">
                  {activePreview
                    ? `${formatRupiah(activePreview.recommended_price_per_kg)} / kg`
                    : '—'}
                </p>
              </div>

              <div className="rounded-lg bg-[#EFF1F4] p-4 space-y-1">
                <p className="text-xs font-semibold text-[#141A21]">
                  Dasar perhitungan
                </p>
                <p className="text-xs leading-relaxed text-[#44474B]">
                  {buildBreakdownSummary(activePreview)}
                </p>
              </div>
            </section>

            <div className="fixed bottom-0 inset-x-0 z-30 md:hidden border-t border-[#D8DCE2] bg-white px-4 py-3">
              <Button
                variant="primary"
                fullWidth
                loading={loadingPreviewGrade === activeGrade}
                disabled={
                  submitting ||
                  !prodCost ||
                  prodCost <= 0 ||
                  !farmerMargin ||
                  farmerMargin <= 0
                }
                onClick={handleMobileGoTo2b}
                className="rounded-lg py-3 text-sm font-medium"
              >
                Lanjut: Harga Final
              </Button>
            </div>
          </>
        ) : null}

        {/* Sub-langkah 2b: Harga Final & Diskon */}
        {mobileSubStep === 2 ? (
          <>
            <section className="rounded-xl border border-[#D8DCE2] bg-white p-5 space-y-4">
              <h2 className="text-[15.5px] font-semibold text-[#141A21]">
                3. Harga final
              </h2>

              <div className="space-y-1.5">
                <label
                  htmlFor={`mobile-final-price-${activeGrade}`}
                  className="block text-xs text-[#44474B]"
                >
                  Harga final / kg (bebas, tidak boleh di bawah harga dasar{' '}
                  {floorPrice !== null ? formatRupiah(floorPrice) : 'Rp0'})
                </label>
                <RupiahInput
                  id={`mobile-final-price-${activeGrade}`}
                  value={currentPricing?.final_price_per_kg ?? ''}
                  onChange={handleFinalPriceChange}
                  onBlur={handleFinalPriceBlur}
                  placeholder="55.000"
                  hasError={isFinalBelowFloor}
                  disabled={!activePreview}
                />
              </div>

              {isFinalBelowFloor ? (
                <div className="rounded-lg border border-[#AE2D3F]/40 bg-[#FDEAE9] px-3.5 py-2.5 flex items-start gap-2 text-xs text-[#AE2D3F]">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>
                    <strong>Peringatan:</strong> Harga jual tidak boleh di bawah
                    harga dasar petani ({formatRupiah(floorPrice)}).
                  </span>
                </div>
              ) : warningsList.length > 0 ? (
                <div className="rounded-lg border border-[#E0C68C] bg-[#FEF3C7] px-3.5 py-2.5 space-y-1.5 text-xs text-[#78350F]">
                  {warningsList.map((warningText, idx) => (
                    <div key={idx} className="flex items-start gap-2">
                      <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-[#B45309]" />
                      <span>
                        <strong>Peringatan:</strong> {warningText}
                      </span>
                    </div>
                  ))}
                </div>
              ) : null}

              <div className="space-y-2">
                <p className="text-xs font-medium text-[#141A21]">
                  Jadwal diskon flash sale (disetujui petani sekali di muka,
                  tidak pernah di bawah harga dasar)
                </p>

                <div className="overflow-hidden rounded-lg border border-[#D8DCE2]">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-[#EFF1F4] text-[#44474B] border-b border-[#D8DCE2]">
                        <th className="px-3 py-2 font-medium">Sisa umur ≤</th>
                        <th className="px-3 py-2 font-medium">Diskon</th>
                        <th className="px-3 py-2 font-medium">Harga / kg</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#EFF1F4]">
                      {flashSaleSchedule.length === 0 ? (
                        <tr>
                          <td
                            colSpan={3}
                            className="px-3 py-4 text-center text-[#44474B]"
                          >
                            Menyiapkan jadwal diskon flash sale...
                          </td>
                        </tr>
                      ) : (
                        flashSaleSchedule.map((tier) => (
                          <tr key={tier.max_hours} className="bg-white">
                            <td className="px-3 py-2.5 font-mono text-[#141A21]">
                              {tier.max_hours} jam
                            </td>
                            <td className="px-3 py-2.5 font-mono text-[#44474B]">
                              {tier.discount_percent}%
                            </td>
                            <td className="px-3 py-2.5 font-mono font-semibold text-[#141A21]">
                              {formatRupiah(tier.price_per_kg)}
                              {tier.is_at_floor_price ? ' (dasar)' : ''}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </section>

            <div className="fixed bottom-0 inset-x-0 z-30 md:hidden border-t border-[#D8DCE2] bg-white px-4 py-3">
              <Button
                variant="primary"
                fullWidth
                disabled={
                  submitting ||
                  isFinalBelowFloor ||
                  !finalPrice ||
                  loadingPreviewGrade === activeGrade
                }
                onClick={handleMobileGoTo2c}
                className="rounded-lg py-3 text-sm font-medium"
              >
                Lanjut: Persetujuan Petani
              </Button>
            </div>
          </>
        ) : null}

        {/* Sub-langkah 2c: Persetujuan Petani */}
        {mobileSubStep === 3 ? (
          <>
            <section className="rounded-xl border border-[#D8DCE2] bg-white p-5 space-y-4">
              <div>
                <h2 className="text-[15.5px] font-semibold text-[#141A21]">
                  4. Persetujuan petani
                </h2>
                <p className="mt-1 text-xs text-[#44474B]">
                  Satu harga untuk semua petani Grade {activeGrade}
                  {finalPrice ? ` (${formatRupiah(finalPrice)}/kg)` : ''}. Pesan
                  WhatsApp dikirim ke tiap petani.
                </p>
              </div>

              <div className="rounded-lg bg-[#EFF1F4] p-4 space-y-1">
                <p className="text-xs font-semibold text-[#141A21]">
                  Pratinjau pesan WhatsApp
                  {activeFarmerPreview
                    ? ` (contoh untuk ${activeFarmerPreview.farmer_name})`
                    : ''}
                </p>
                <p className="text-xs leading-relaxed text-[#44474B]">
                  {activeFarmerPreview?.draft_message ||
                    'Menyiapkan draf pesan WhatsApp ke petani...'}
                </p>
              </div>

              {renderFarmerRows()}

              <label className="flex items-start gap-2.5 cursor-pointer select-none pt-1">
                <input
                  type="checkbox"
                  checked={Boolean(currentPricing?.confirmed)}
                  disabled={!canConfirmActiveGrade}
                  onChange={(event) =>
                    onUpdateGradePricing(activeGrade, (prev) => ({
                      ...prev,
                      confirmed: event.target.checked,
                    }))
                  }
                  className="mt-0.5 h-4 w-4 rounded border border-[#D8DCE2] accent-[#AE2D3F] cursor-pointer disabled:opacity-50 shrink-0"
                />
                <span className="text-xs font-medium leading-snug text-[#141A21]">
                  Semua petani Grade {activeGrade} sudah menyetujui harga dan
                  jadwal diskon
                </span>
              </label>

              <div className="space-y-1">
                <label
                  htmlFor={`mobile-confirm-notes-${activeGrade}`}
                  className="block text-xs text-[#44474B]"
                >
                  Catatan persetujuan (opsional)
                </label>
                <input
                  id={`mobile-confirm-notes-${activeGrade}`}
                  type="text"
                  value={currentPricing?.confirmation_notes ?? ''}
                  placeholder="Disetujui petani via WA."
                  onChange={(event) =>
                    onUpdateGradePricing(activeGrade, (prev) => ({
                      ...prev,
                      confirmation_notes: event.target.value,
                    }))
                  }
                  className="w-full h-[40px] rounded-lg border border-[#D8DCE2] bg-white px-3 text-sm text-[#141A21] placeholder:text-[#44474B]/60 focus:outline-none focus:border-[#004E5E]"
                />
              </div>
            </section>

            <div className="fixed bottom-0 inset-x-0 z-30 md:hidden border-t border-[#D8DCE2] bg-white px-4 py-3 space-y-2">
              {!allGradesReady && !(isActiveGradeReady && nextUnreadyGrade) ? (
                <p className="text-[11px] leading-snug text-[#44474B] text-center">
                  {continueHelperMessage}
                </p>
              ) : null}
              {isActiveGradeReady && nextUnreadyGrade ? (
                <Button
                  variant="primary"
                  fullWidth
                  disabled={submitting}
                  onClick={() => {
                    onSelectGrade(nextUnreadyGrade)
                    if (onChangeMobileSubStep) {
                      onChangeMobileSubStep(1)
                    }
                  }}
                  className="rounded-lg py-3 text-sm font-medium"
                >
                  Lanjut ke Grade {nextUnreadyGrade}
                </Button>
              ) : (
                <Button
                  variant="primary"
                  fullWidth
                  loading={submitting}
                  disabled={!allGradesReady || submitting}
                  onClick={onContinue}
                  className="rounded-lg py-3 text-sm font-medium"
                >
                  Lanjutkan
                </Button>
              )}
            </div>
          </>
        ) : null}
      </div>

      {/* Tampilan Tablet & Desktop (>= md) persis Input Setoran 2 — Harga per Grade (Berry Slate) */}
      <div className="hidden md:block space-y-5">
        {/* Tab Grade kiri atas: aktif solid Teal #004E5E, tidak aktif putih border #D8DCE2 */}
        <div className="flex flex-wrap items-center gap-2.5">
          {['A', 'B'].map((grade) => {
            const countForGrade = draftRows.filter(
              (row) => row.grade === grade
            ).length
            const isEmptyGrade = countForGrade === 0
            const isActive = !isEmptyGrade && grade === activeGrade
            const isConfirmed = !isEmptyGrade && isGradeReady(grade)
            return (
              <button
                key={grade}
                type="button"
                disabled={isEmptyGrade}
                onClick={() => {
                  if (!isEmptyGrade) {
                    onSelectGrade(grade)
                  }
                }}
                className={[
                  'min-w-[96px] px-5 py-2 rounded-lg text-[13px] inline-flex items-center justify-center gap-1.5 border transition-colors',
                  isActive
                    ? 'bg-[#004E5E] text-white border-[#004E5E] font-semibold'
                    : isEmptyGrade
                      ? 'bg-white text-[#44474B]/75 border-[#D8DCE2] font-semibold cursor-not-allowed'
                      : 'bg-white text-[#44474B] border-[#D8DCE2] hover:bg-[#EFF1F4] font-medium',
                ].join(' ')}
              >
                <span>
                  {isEmptyGrade
                    ? `Grade ${grade} (0 setoran)`
                    : `Grade ${grade}`}
                </span>
                {isConfirmed ? (
                  <Check className="w-3.5 h-3.5" aria-hidden="true" />
                ) : null}
              </button>
            )
          })}
        </div>

        {/* Grid 2 Kolom Asimetris (5 kolom kiri, 7 kolom kanan) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* KOLOM KIRI (5 kolom): Kartu 1 & Kartu 2 */}
          <div className="lg:col-span-5 space-y-5">
            {/* Kartu 1: Harga dasar petani (hard floor) */}
            <section className="rounded-xl border border-[#D8DCE2] bg-white p-6 space-y-4">
              <h2 className="text-[16px] font-semibold text-[#141A21]">
                1. Harga dasar petani (hard floor)
              </h2>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="space-y-1.5">
                  <label
                    htmlFor={`prod-cost-${activeGrade}`}
                    className="block text-[12px] font-medium text-[#44474B]"
                  >
                    Biaya produksi / kg
                  </label>
                  <RupiahInput
                    id={`prod-cost-${activeGrade}`}
                    value={currentPricing?.production_cost_per_kg ?? ''}
                    onChange={(val) =>
                      handleFloorFieldChange('production_cost_per_kg', val)
                    }
                    placeholder="28.000"
                  />
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor={`farmer-margin-${activeGrade}`}
                    className="block text-[12px] font-medium text-[#44474B]"
                  >
                    Margin petani / kg
                  </label>
                  <RupiahInput
                    id={`farmer-margin-${activeGrade}`}
                    value={currentPricing?.farmer_margin_per_kg ?? ''}
                    onChange={(val) =>
                      handleFloorFieldChange('farmer_margin_per_kg', val)
                    }
                    placeholder="7.000"
                  />
                </div>
              </div>

              {/* Kotak ringkasan harga dasar */}
              <div className="rounded-lg bg-[#EFF1F4] p-4 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-[12px] text-[#44474B]">
                    Harga dasar = biaya + margin
                  </p>
                  <p className="mt-0.5 text-[22px] font-bold text-[#141A21] tracking-tight leading-tight">
                    {floorPrice !== null
                      ? `${formatRupiah(floorPrice)} / kg`
                      : '—'}
                  </p>
                </div>
                <span className="inline-flex items-center rounded-md bg-[#DBF5FF] px-2.5 py-1 text-[11.5px] font-semibold text-[#004E5E]">
                  Harga dasar terlindungi
                </span>
              </div>

              <Button
                variant="primary"
                fullWidth
                loading={loadingPreviewGrade === activeGrade}
                disabled={submitting}
                onClick={handleCalculatePreview}
                className="rounded-lg py-2.5 text-[13.5px] font-medium"
              >
                Hitung Rekomendasi Harga
              </Button>

              {isActivePreviewStale ? (
                <p className="text-[12px] text-[#78350F] bg-[#FEF3C7] border border-[#E0C68C] rounded-lg px-3 py-2">
                  Biaya produksi atau margin berubah. Klik &ldquo;Hitung
                  Rekomendasi Harga&rdquo; untuk memperbarui rekomendasi dan
                  jadwal diskon.
                </p>
              ) : null}
            </section>

            {/* Kartu 2: Rekomendasi harga */}
            <section className="rounded-xl border border-[#D8DCE2] bg-white p-6 space-y-4">
              <h2 className="text-[16px] font-semibold text-[#141A21]">
                2. Rekomendasi harga
              </h2>

              <div className="rounded-lg bg-[#EFF1F4] p-4">
                <p className="text-[12px] text-[#44474B]">
                  Rekomendasi harga premium
                </p>
                <p className="mt-1 text-[22px] font-bold text-[#141A21] tracking-tight leading-tight">
                  {activePreview
                    ? `${formatRupiah(activePreview.recommended_price_per_kg)} / kg`
                    : '—'}
                </p>
              </div>

              <div className="rounded-lg bg-[#EFF1F4] p-4 space-y-1.5">
                <p className="text-[12.5px] font-semibold text-[#141A21]">
                  Dasar perhitungan
                </p>
                <p className="text-[12.5px] leading-relaxed text-[#44474B]">
                  {buildBreakdownSummary(activePreview)}
                </p>
              </div>
            </section>
          </div>

          {/* KOLOM KANAN (7 kolom): Kartu 3 & Kartu 4 */}
          <div className="lg:col-span-7 space-y-5">
            {/* Kartu 3: Harga final */}
            <section className="rounded-xl border border-[#D8DCE2] bg-white p-6 space-y-4">
              <h2 className="text-[16px] font-semibold text-[#141A21]">
                3. Harga final
              </h2>

              <div className="space-y-1.5">
                <label
                  htmlFor={`final-price-${activeGrade}`}
                  className="block text-[12px] text-[#44474B]"
                >
                  Harga final / kg (bebas, tidak boleh di bawah harga dasar{' '}
                  {floorPrice !== null ? formatRupiah(floorPrice) : 'Rp0'})
                </label>
                <RupiahInput
                  id={`final-price-${activeGrade}`}
                  value={currentPricing?.final_price_per_kg ?? ''}
                  onChange={handleFinalPriceChange}
                  onBlur={handleFinalPriceBlur}
                  placeholder="55.000"
                  hasError={isFinalBelowFloor}
                  disabled={!activePreview}
                />
              </div>

              {/* Kotak peringatan (merah bila < floor, amber bila menyimpang dari rekomendasi) */}
              {isFinalBelowFloor ? (
                <div className="rounded-lg border border-[#AE2D3F]/40 bg-[#FDEAE9] px-3.5 py-2.5 flex items-center gap-2 text-[12.5px] text-[#AE2D3F]">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>
                    <strong>Peringatan:</strong> Harga jual tidak boleh di bawah
                    harga dasar petani ({formatRupiah(floorPrice)}).
                  </span>
                </div>
              ) : warningsList.length > 0 ? (
                <div className="rounded-lg border border-[#E0C68C] bg-[#FEF3C7] px-3.5 py-2.5 space-y-1 text-[12.5px] text-[#78350F]">
                  {warningsList.map((warningText, idx) => (
                    <div key={idx} className="flex items-center gap-2">
                      <AlertTriangle className="w-4 h-4 shrink-0 text-[#B45309]" />
                      <span>
                        <strong>Peringatan:</strong> {warningText}
                      </span>
                    </div>
                  ))}
                </div>
              ) : null}

              {/* Tabel Jadwal Diskon Flash Sale */}
              <div className="space-y-2.5 pt-0.5">
                <p className="text-[12.5px] font-medium text-[#141A21]">
                  Jadwal diskon flash sale (disetujui petani sekali di muka,
                  tidak pernah di bawah harga dasar)
                </p>

                <div className="overflow-x-auto rounded-lg border border-[#D8DCE2]">
                  <table className="w-full text-left border-collapse text-[12.5px]">
                    <thead>
                      <tr className="bg-[#EFF1F4] text-[#44474B] border-b border-[#D8DCE2]">
                        <th className="px-3.5 py-2.5 font-medium">
                          Sisa umur ≤
                        </th>
                        <th className="px-3.5 py-2.5 font-medium">Diskon</th>
                        <th className="px-3.5 py-2.5 font-medium">
                          Harga / kg
                        </th>
                        <th className="px-3.5 py-2.5 font-medium">
                          Keterangan
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#EFF1F4]">
                      {flashSaleSchedule.length === 0 ? (
                        <tr>
                          <td
                            colSpan={4}
                            className="px-3.5 py-5 text-center text-[#44474B]"
                          >
                            Hitung rekomendasi harga terlebih dahulu untuk
                            melihat jadwal diskon flash sale.
                          </td>
                        </tr>
                      ) : (
                        flashSaleSchedule.map((tier) => (
                          <tr key={tier.max_hours} className="bg-white">
                            <td className="px-3.5 py-2.5 font-mono text-[#141A21]">
                              {tier.max_hours} jam
                            </td>
                            <td className="px-3.5 py-2.5 font-mono text-[#44474B]">
                              {tier.discount_percent}%
                            </td>
                            <td className="px-3.5 py-2.5 font-mono font-semibold text-[#141A21]">
                              {formatRupiah(tier.price_per_kg)}
                            </td>
                            <td className="px-3.5 py-2.5 text-[#44474B]">
                              {tier.is_at_floor_price ? 'Di harga dasar' : '—'}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </section>

            {/* Kartu 4: Persetujuan petani */}
            <section className="rounded-xl border border-[#D8DCE2] bg-white p-6 space-y-4">
              <div>
                <h2 className="text-[16px] font-semibold text-[#141A21]">
                  4. Persetujuan petani
                </h2>
                <p className="mt-1 text-[12.5px] text-[#44474B]">
                  Satu harga untuk semua petani Grade {activeGrade}
                  {finalPrice ? ` (${formatRupiah(finalPrice)}/kg)` : ''}. Pesan
                  WhatsApp dikirim ke tiap petani.
                </p>
              </div>

              {/* Kotak Pratinjau Pesan WhatsApp */}
              <div className="rounded-lg bg-[#EFF1F4] p-4 space-y-1.5">
                <p className="text-[12px] font-semibold text-[#141A21]">
                  Pratinjau pesan WhatsApp
                  {activeFarmerPreview
                    ? ` (contoh untuk ${activeFarmerPreview.farmer_name})`
                    : ''}
                </p>
                <p className="text-[12.5px] leading-relaxed text-[#44474B]">
                  {activeFarmerPreview?.draft_message ||
                    'Klik "Hitung Rekomendasi Harga" untuk menyiapkan draf pesan WhatsApp ke petani.'}
                </p>
              </div>

              {/* Daftar Petani per Baris Kartu Putih */}
              {renderFarmerRows()}

              {/* Checkbox Konfirmasi */}
              <label className="flex items-center gap-2.5 cursor-pointer select-none pt-1">
                <input
                  type="checkbox"
                  checked={Boolean(currentPricing?.confirmed)}
                  disabled={!canConfirmActiveGrade}
                  onChange={(event) =>
                    onUpdateGradePricing(activeGrade, (prev) => ({
                      ...prev,
                      confirmed: event.target.checked,
                    }))
                  }
                  className="h-4 w-4 rounded border border-[#D8DCE2] accent-[#AE2D3F] cursor-pointer disabled:opacity-50"
                />
                <span className="text-[13px] font-medium text-[#141A21]">
                  Semua petani Grade {activeGrade} sudah menyetujui harga dan
                  jadwal diskon
                </span>
              </label>

              {/* Catatan persetujuan (opsional) */}
              <div className="space-y-1.5">
                <label
                  htmlFor={`confirm-notes-${activeGrade}`}
                  className="block text-[12px] text-[#44474B]"
                >
                  Catatan persetujuan (opsional)
                </label>
                <input
                  id={`confirm-notes-${activeGrade}`}
                  type="text"
                  value={currentPricing?.confirmation_notes ?? ''}
                  placeholder="Disetujui petani via WA."
                  onChange={(event) =>
                    onUpdateGradePricing(activeGrade, (prev) => ({
                      ...prev,
                      confirmation_notes: event.target.value,
                    }))
                  }
                  className="w-full h-[40px] rounded-lg border border-[#D8DCE2] bg-white px-3.5 text-[13.5px] text-[#141A21] placeholder:text-[#44474B]/60 focus:outline-none focus:border-[#004E5E]"
                />
              </div>
            </section>
          </div>
        </div>

        {/* Footer Navigasi Langkah 2 */}
        <div className="flex flex-wrap items-center justify-between gap-4 pt-1">
          <p className="text-[12.5px] text-[#44474B]">
            {continueHelperMessage}
            {isActiveGradeReady && nextUnreadyGrade ? (
              <button
                type="button"
                onClick={() => onSelectGrade(nextUnreadyGrade)}
                className="ml-1.5 underline font-semibold text-[#004E5E]"
              >
                Buka tab Grade {nextUnreadyGrade}
              </button>
            ) : null}
          </p>

          <div className="flex items-center gap-3 shrink-0 ml-auto">
            <Button
              variant="secondary"
              disabled={submitting}
              onClick={onBack}
              className="rounded-lg px-5 py-2.5 text-[13.5px] font-medium"
            >
              Kembali
            </Button>
            <Button
              variant="primary"
              loading={submitting}
              disabled={!allGradesReady || submitting}
              onClick={onContinue}
              className="rounded-lg px-6 py-2.5 text-[13.5px] font-medium"
            >
              Lanjutkan
            </Button>
          </div>
        </div>
      </div>
    </>
  )
}
