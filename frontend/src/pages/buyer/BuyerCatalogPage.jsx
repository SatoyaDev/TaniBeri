import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ArrowRight, Check, ChevronDown, Minus, Plus, X } from 'lucide-react'
import { useAppData } from '../../context/AppDataContext'
import { useCart } from '../../context/CartContext'
import { getCatalog, getEnvironment } from '../../services/api'
import {
  addDaysWita,
  formatHours,
  formatRupiah,
  formatWeight,
  formatWitaDate,
} from '../../utils/formatters'
import {
  formatCatalogDisplayTitle,
  roundKgValue,
} from '../../components/buyer/buyerHelpers'

function getDefaultQtyForProduct(product) {
  const avail = Number(product?.available_stock_kg || 0)
  if (avail <= 0) {
    return '0'
  }
  return String(avail < 5 ? roundKgValue(avail) : 5)
}

function getCardDescription(product) {
  const pid = product?.product_id
  if (pid === 'CAT-PREM-A') {
    return 'Ukuran besar dan bentuk mulus. Daya simpan panjang (> 96 jam).'
  }
  if (pid === 'CAT-PREM-B') {
    return 'Daya simpan panjang (> 96 jam).'
  }
  if (pid === 'CAT-FLASH-A') {
    return 'Harga lebih hemat karena sisa umur lebih singkat; cocok dipakai hari ini.'
  }
  if (pid === 'CAT-FLASH-B') {
    return 'Harga lebih hemat karena sisa umur lebih singkat.'
  }
  if (product?.tier === 'FLASH_SALE') {
    return 'Harga lebih hemat karena sisa umur lebih singkat; cocok dipakai hari ini.'
  }
  return 'Ukuran besar dan bentuk mulus. Daya simpan panjang (> 96 jam).'
}

function getFreshnessColorClass(product) {
  if (product?.tier === 'PREMIUM') {
    return 'text-[#004E5E]'
  }
  const hours = Number(product?.min_remaining_shelf_life_hours)
  if (Number.isFinite(hours) && hours <= 48) {
    return 'text-[#AE2D3F]'
  }
  return 'text-[#B45309]'
}

/**
 * Visual produk editorial Berry Slate untuk tiap SKU stroberi Bedugul
 * (memakai image_url bila tersedia, dengan ilustrasi studio lembut sebagai fallback rapi).
 */
function ProductCardArtwork({ product }) {
  const [imgFailed, setImgFailed] = useState(false)
  const pid = product?.product_id || ''

  if (product?.image_url && !imgFailed) {
    return (
      <img
        src={product.image_url}
        alt={formatCatalogDisplayTitle(product)}
        onError={() => setImgFailed(true)}
        className="w-full aspect-[16/10] rounded-xl object-cover bg-[#F3EFEA]"
      />
    )
  }

  // Palet latar studio hangat unik per varian SKU
  const variant =
    pid === 'CAT-PREM-A'
      ? 'crate'
      : pid === 'CAT-PREM-B'
        ? 'bowl'
        : pid === 'CAT-FLASH-A'
          ? 'basket'
          : 'scattered'

  return (
    <div className="relative w-full aspect-[16/10] rounded-xl overflow-hidden bg-gradient-to-br from-[#F4EFEA] via-[#EDE6DF] to-[#E2D8CE] border border-[#E8E2DA] flex items-center justify-center">
      {/* Cahaya jendela studio halus */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute -top-8 -left-8 w-28 h-28 rounded-full bg-white/55 blur-xl"
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-10 right-2 w-32 h-20 rounded-full bg-[#C7B8A6]/30 blur-lg"
      />

      {variant === 'crate' ? (
        <svg
          viewBox="0 0 240 150"
          fill="none"
          aria-hidden="true"
          className="w-full h-full"
        >
          {/* Permukaan meja */}
          <rect x="0" y="102" width="240" height="48" fill="#E6DDD3" />
          <ellipse cx="120" cy="126" rx="76" ry="12" fill="#BFAEA0" fillOpacity="0.4" />
          {/* Tumpukan stroberi di atas peti */}
          <g>
            {[
              [74, 62, 13],
              [94, 54, 15],
              [116, 52, 16],
              [138, 55, 15],
              [158, 61, 13],
              [84, 70, 14],
              [106, 68, 15],
              [128, 67, 15],
              [149, 70, 14],
            ].map(([cx, cy, r], i) => (
              <g key={`crate-berry-${i}`}>
                <ellipse cx={cx} cy={cy} rx={r * 0.86} ry={r} fill={i % 2 === 0 ? '#B5293B' : '#C83447'} />
                <path
                  d={`M${cx - 6} ${cy - r + 2} Q${cx} ${cy - r - 4} ${cx + 6} ${cy - r + 2} Q${cx} ${cy - r + 5} ${cx - 6} ${cy - r + 2}Z`}
                  fill="#2D5A3D"
                />
                <circle cx={cx - 3} cy={cy - 1} r="1" fill="#FDEAE9" fillOpacity="0.8" />
                <circle cx={cx + 3} cy={cy + 2} r="1" fill="#FDEAE9" fillOpacity="0.8" />
              </g>
            ))}
          </g>
          {/* Peti kayu pedesaan */}
          <rect x="52" y="74" width="136" height="48" rx="4" fill="#B08968" />
          <rect x="52" y="74" width="136" height="14" rx="2" fill="#C19A78" />
          <rect x="52" y="92" width="136" height="14" fill="#A67E5D" />
          <rect x="52" y="110" width="136" height="12" rx="2" fill="#9B7252" />
          <line x1="52" y1="90" x2="188" y2="90" stroke="#7A563B" strokeWidth="1.5" />
          <line x1="52" y1="108" x2="188" y2="108" stroke="#7A563B" strokeWidth="1.5" />
          <text
            x="120"
            y="102"
            textAnchor="middle"
            fill="#4B311E"
            fontSize="7.5"
            fontWeight="700"
            letterSpacing="1.1"
          >
            BEDUGUL GRADE A
          </text>
        </svg>
      ) : variant === 'bowl' ? (
        <svg
          viewBox="0 0 240 150"
          fill="none"
          aria-hidden="true"
          className="w-full h-full"
        >
          <rect x="0" y="98" width="240" height="52" fill="#E8E3DC" />
          <ellipse cx="120" cy="118" rx="68" ry="11" fill="#B8B0A6" fillOpacity="0.45" />
          {/* Stroberi dalam mangkuk */}
          {[
            [86, 66, 13],
            [106, 58, 15],
            [126, 56, 15],
            [146, 63, 14],
            [96, 74, 14],
            [118, 72, 15],
            [138, 74, 14],
          ].map(([cx, cy, r], i) => (
            <g key={`bowl-berry-${i}`}>
              <ellipse cx={cx} cy={cy} rx={r * 0.85} ry={r} fill={i % 2 === 0 ? '#AE2D3F' : '#C63649'} />
              <path
                d={`M${cx - 5} ${cy - r + 2} Q${cx} ${cy - r - 4} ${cx + 5} ${cy - r + 2} Q${cx} ${cy - r + 5} ${cx - 5} ${cy - r + 2}Z`}
                fill="#2F5D40"
              />
              <circle cx={cx - 2.5} cy={cy} r="1" fill="#FDEAE9" fillOpacity="0.8" />
              <circle cx={cx + 3} cy={cy + 3} r="1" fill="#FDEAE9" fillOpacity="0.8" />
            </g>
          ))}
          {/* Mangkuk keramik putih hangat */}
          <path
            d="M58 78 C58 108 82 119 120 119 C158 119 182 108 182 78 Z"
            fill="#F9F7F4"
            stroke="#DED8D0"
            strokeWidth="1.5"
          />
          <ellipse cx="120" cy="78" rx="62" ry="7" fill="#EFECE6" stroke="#DED8D0" strokeWidth="1" />
        </svg>
      ) : variant === 'basket' ? (
        <svg
          viewBox="0 0 240 150"
          fill="none"
          aria-hidden="true"
          className="w-full h-full"
        >
          <rect x="0" y="102" width="240" height="48" fill="#E8E1D7" />
          <ellipse cx="120" cy="124" rx="78" ry="13" fill="#C4B6A5" fillOpacity="0.45" />
          {/* Piring/tatakan kayu */}
          <ellipse cx="120" cy="116" rx="70" ry="12" fill="#F2ECE4" stroke="#DDD3C5" strokeWidth="1.5" />
          {/* Stroberi di atas kantong kertas kraft */}
          {[
            [98, 56, 13],
            [118, 48, 15],
            [138, 54, 14],
            [108, 66, 14],
            [129, 66, 14],
          ].map(([cx, cy, r], i) => (
            <g key={`bag-berry-${i}`}>
              <ellipse cx={cx} cy={cy} rx={r * 0.85} ry={r} fill={i % 2 === 0 ? '#B5293B' : '#CA384B'} />
              <path
                d={`M${cx - 5} ${cy - r + 2} Q${cx} ${cy - r - 4} ${cx + 5} ${cy - r + 2} Q${cx} ${cy - r + 4} ${cx - 5} ${cy - r + 2}Z`}
                fill="#2E5C3E"
              />
              <circle cx={cx - 2} cy={cy} r="1" fill="#FDEAE9" fillOpacity="0.8" />
            </g>
          ))}
          {/* Kantong kertas kraft */}
          <path d="M84 72 L156 72 L150 112 L90 112 Z" fill="#C49A6C" />
          <path d="M82 68 L158 68 L156 78 L84 78 Z" fill="#D4AE82" />
          {/* Stroberi tersebar di depan */}
          <ellipse cx="78" cy="108" rx="9" ry="10" fill="#AE2D3F" />
          <ellipse cx="164" cy="106" rx="9" ry="10" fill="#C43447" />
        </svg>
      ) : (
        <svg
          viewBox="0 0 240 150"
          fill="none"
          aria-hidden="true"
          className="w-full h-full"
        >
          <rect x="0" y="0" width="240" height="150" fill="#ECE6DE" />
          <path d="M0 95 L240 65 L240 150 L0 150 Z" fill="#E3DBD0" fillOpacity="0.55" />
          {/* Stroberi tersebar rapi di permukaan terang */}
          {[
            [56, 52, 12, -18],
            [96, 44, 13, 12],
            [138, 48, 12, -8],
            [180, 42, 13, 22],
            [76, 86, 14, 15],
            [120, 80, 14, -14],
            [162, 84, 13, 10],
            [196, 94, 12, -20],
            [52, 114, 12, 8],
            [102, 118, 13, -10],
            [148, 116, 13, 16],
          ].map(([cx, cy, r, rot], i) => (
            <g key={`scat-berry-${i}`} transform={`translate(${cx}, ${cy}) rotate(${rot})`}>
              <ellipse cx="2" cy="4" rx={r * 0.8} ry={r * 0.6} fill="#9C8E80" fillOpacity="0.25" />
              <path
                d={`M0 ${-r * 0.85} C${r * 0.8} ${-r * 0.85} ${r * 0.95} ${r * 0.1} 0 ${r} C${-r * 0.95} ${r * 0.1} ${-r * 0.8} ${-r * 0.85} 0 ${-r * 0.85}Z`}
                fill={i % 2 === 0 ? '#AE2D3F' : '#C93649'}
              />
              <path
                d={`M-5 ${-r * 0.8} Q0 ${-r * 1.25} 5 ${-r * 0.8} Q0 ${-r * 0.55} -5 ${-r * 0.8}Z`}
                fill="#2D5A3D"
              />
              <circle cx="-2.5" cy="-1" r="0.9" fill="#FDEAE9" fillOpacity="0.85" />
              <circle cx="2.5" cy="2" r="0.9" fill="#FDEAE9" fillOpacity="0.85" />
            </g>
          ))}
        </svg>
      )}
    </div>
  )
}

/**
 * Halaman E-Katalog Pembeli (rute /pembeli/katalog) bertema Berry Slate.
 */
export default function BuyerCatalogPage() {
  const navigate = useNavigate()
  const { environment, refreshTrigger, showToast, handleApiError } = useAppData()
  const {
    selectedDeliveryDate,
    setSelectedDeliveryDate,
    addItem,
    syncCatalogPricesAndStock,
  } = useCart()

  const [todayStr, setTodayStr] = useState(() =>
    environment?.simulated_now ? addDaysWita(environment.simulated_now, 0) : ''
  )
  const [products, setProducts] = useState([])
  const [loadingCatalog, setLoadingCatalog] = useState(true)
  const [catalogDateError, setCatalogDateError] = useState(null)
  const [qtyInputs, setQtyInputs] = useState({})
  const [useAutoDeliveryDate, setUseAutoDeliveryDate] = useState(true)

  // State Popup Tengah Layar (+ Keranjang) — tidak auto-dismiss
  const [addedPopup, setAddedPopup] = useState(null)

  // Sinkronisasi environment & katalog berdasarkan tanggal kirim
  useEffect(() => {
    let cancelled = false

    async function syncEnvironmentAndCatalog() {
      setLoadingCatalog(true)
      setCatalogDateError(null)
      try {
        const envData = await getEnvironment()
        if (cancelled) {
          return
        }
        const simNow = envData?.simulated_now
        const currentToday = simNow ? addDaysWita(simNow, 0) : ''
        setTodayStr(currentToday)

        const defaultDate = simNow ? addDaysWita(simNow, 2) : ''
        const dateToQuery = useAutoDeliveryDate
          ? selectedDeliveryDate &&
            (!currentToday || selectedDeliveryDate >= currentToday)
            ? selectedDeliveryDate
            : defaultDate
          : selectedDeliveryDate || defaultDate

        if (
          useAutoDeliveryDate &&
          dateToQuery &&
          dateToQuery !== selectedDeliveryDate
        ) {
          setSelectedDeliveryDate(dateToQuery)
        }

        const catalogData = await getCatalog(
          !useAutoDeliveryDate && dateToQuery
            ? { delivery_date: dateToQuery }
            : {}
        )
        if (cancelled) {
          return
        }

        const list = Array.isArray(catalogData) ? catalogData : []
        setProducts(list)
        syncCatalogPricesAndStock(list)
        setQtyInputs((prev) => {
          const next = {}
          list.forEach((prod) => {
            const avail = Number(prod.available_stock_kg || 0)
            const prevNum = Number(prev[prod.product_id])
            if (avail <= 0) {
              next[prod.product_id] = '0'
            } else if (
              prev[prod.product_id] !== undefined &&
              Number.isFinite(prevNum) &&
              prevNum > 0 &&
              prevNum <= avail
            ) {
              next[prod.product_id] = prev[prod.product_id]
            } else {
              next[prod.product_id] = getDefaultQtyForProduct(prod)
            }
          })
          return next
        })
      } catch (error) {
        if (!cancelled) {
          const detail = handleApiError(
            error,
            'Gagal memuat data katalog stroberi.'
          )
          if (error?.status === 400) {
            setCatalogDateError(detail)
          }
        }
      } finally {
        if (!cancelled) {
          setLoadingCatalog(false)
        }
      }
    }

    syncEnvironmentAndCatalog()
    return () => {
      cancelled = true
    }
  }, [
    refreshTrigger,
    selectedDeliveryDate,
    useAutoDeliveryDate,
    setSelectedDeliveryDate,
    syncCatalogPricesAndStock,
    handleApiError,
  ])

  const dateFilterOptions = useMemo(() => {
    if (!todayStr) {
      return []
    }
    const opts = []
    for (let offset = 0; offset <= 7; offset += 1) {
      const dateStr = addDaysWita(todayStr, offset)
      if (!dateStr) {
        continue
      }
      const suffix =
        offset === 0 ? ' (Hari ini)' : offset === 1 ? ' (Besok)' : ''
      opts.push({
        value: dateStr,
        label: `${formatWitaDate(dateStr)}${suffix}`,
      })
    }
    if (
      selectedDeliveryDate &&
      !opts.some((opt) => opt.value === selectedDeliveryDate)
    ) {
      opts.push({
        value: selectedDeliveryDate,
        label: formatWitaDate(selectedDeliveryDate),
      })
    }
    return opts
  }, [todayStr, selectedDeliveryDate])

  const handleFilterDateChange = (event) => {
    const nextVal = event.target.value
    setCatalogDateError(null)
    if (!nextVal || nextVal === 'AUTO') {
      setUseAutoDeliveryDate(true)
      return
    }
    setUseAutoDeliveryDate(false)
    setSelectedDeliveryDate(nextVal)
  }

  const handleResetToValidDate = () => {
    setCatalogDateError(null)
    setUseAutoDeliveryDate(true)
    if (todayStr) {
      setSelectedDeliveryDate(addDaysWita(todayStr, 2))
    }
  }

  const isLeadTimeUnmetForProduct = (product) => {
    if (useAutoDeliveryDate || !selectedDeliveryDate || !todayStr) {
      return false
    }
    const leadDays = Number(product?.min_lead_time_days || 0)
    if (leadDays <= 0) {
      return false
    }
    const earliest = addDaysWita(todayStr, leadDays)
    return Boolean(earliest) && selectedDeliveryDate < earliest
  }

  const handleStepQty = (product, delta) => {
    const avail = Number(product.available_stock_kg || 0)
    if (avail <= 0) {
      return
    }
    const current = Number(qtyInputs[product.product_id])
    const base = Number.isFinite(current) && current > 0 ? current : 0
    const nextRaw = roundKgValue(base + delta)
    const minVal = avail < 1 ? avail : 1
    const clamped = Math.min(avail, Math.max(minVal, nextRaw))
    setQtyInputs((prev) => ({
      ...prev,
      [product.product_id]: String(clamped),
    }))
  }

  const handleQtyInputChange = (productId, rawValue) => {
    setQtyInputs((prev) => ({
      ...prev,
      [productId]: rawValue,
    }))
  }

  const handleAddToCart = (product) => {
    const avail = Number(product.available_stock_kg || 0)
    const canPreOrder = product.preorder_allowed ?? product.tier === 'PREMIUM'
    if (avail <= 0) {
      showToast(
        canPreOrder
          ? 'Stok tidak tersedia untuk tanggal kirim ini. Ajukan lewat Pre-Order.'
          : 'Stok Flash Sale habis untuk tanggal kirim ini.',
        'error'
      )
      return
    }

    const parsedQty = roundKgValue(qtyInputs[product.product_id])
    if (parsedQty <= 0) {
      showToast('Masukkan jumlah berat (kg) yang valid lebih dari 0.', 'error')
      return
    }

    if (parsedQty > avail) {
      showToast(
        canPreOrder
          ? `Jumlah melebihi stok tersedia (${formatWeight(
              avail
            )}). Kurangi jumlah atau ajukan Pre-Order.`
          : `Jumlah melebihi stok Flash Sale tersedia (${formatWeight(
              avail
            )}). Kurangi jumlah pesanan.`,
        'error'
      )
      return
    }

    addItem(product, parsedQty)
    setAddedPopup({
      title: formatCatalogDisplayTitle(product),
      qty: parsedQty,
      pricePerKg: product.price_per_kg,
    })
  }

  const handleGoToCartFromPopup = () => {
    setAddedPopup(null)
    if (typeof window !== 'undefined' && window.innerWidth < 768) {
      navigate('/pembeli/checkout?view=cart')
      return
    }
    navigate('/pembeli/checkout')
  }

  return (
    <>
      <div className="space-y-7">
        {/* Header Halaman + Pemilih Tanggal Kirim Ringkas */}
        <header className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div className="space-y-1.5">
            <h1 className="font-display font-bold text-[32px] sm:text-[38px] leading-[1.1] tracking-[-0.015em] text-[#141A21]">
              E-Katalog Stroberi Bedugul
            </h1>
            <p className="text-xs sm:text-[14px] leading-relaxed text-[#44474B] max-w-xl">
              Stok dihitung untuk tanggal kirim paling awal tiap produk:
              <br className="hidden sm:inline" /> Premium minimal H+2, Flash
              Sale bisa hari ini.
            </p>
          </div>

          <div className="relative inline-flex items-center self-start md:self-auto rounded-lg border border-[#CCD1D9] bg-white px-3.5 py-2.5 text-[13px] text-[#1A1F26] hover:border-[#94A3B8] focus-within:border-[#004E5E] transition-colors">
            <span className="pointer-events-none select-none whitespace-nowrap">
              Tanggal kirim:{' '}
              <span className="font-medium">
                {useAutoDeliveryDate
                  ? 'Otomatis per produk'
                  : dateFilterOptions.find(
                      (opt) => opt.value === selectedDeliveryDate
                    )?.label || formatWitaDate(selectedDeliveryDate)}
              </span>
            </span>
            <ChevronDown
              aria-hidden="true"
              className="pointer-events-none ml-2 w-4 h-4 text-[#44474B] shrink-0"
            />
            <select
              id="catalog-delivery-date-select"
              aria-label="Tanggal kirim"
              value={useAutoDeliveryDate ? 'AUTO' : selectedDeliveryDate}
              onChange={handleFilterDateChange}
              className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
            >
              <option value="AUTO">Otomatis per produk</option>
              {dateFilterOptions.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
        </header>

        {catalogDateError ? (
          <div
            role="alert"
            className="rounded-xl border border-[#AE2D3F]/30 bg-[#FDF2F4] px-4 py-3 flex items-center justify-between gap-3 text-xs sm:text-sm text-[#AE2D3F]"
          >
            <span className="font-medium">{catalogDateError}</span>
            <button
              type="button"
              onClick={handleResetToValidDate}
              className="font-semibold underline shrink-0"
            >
              Kembali ke tanggal valid
            </button>
          </div>
        ) : null}

        {/* Grid 4 Kartu Produk Berry Slate */}
        {loadingCatalog && products.length === 0 ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {[1, 2, 3, 4].map((idx) => (
              <div
                key={idx}
                className="rounded-2xl border border-[#E2E8F0] bg-white p-4 space-y-3 animate-pulse"
              >
                <div className="w-full aspect-[16/10] rounded-xl bg-[#EFF1F4]" />
                <div className="h-5 w-16 rounded-md bg-[#EFF1F4]" />
                <div className="h-4 w-4/5 rounded bg-[#EFF1F4]" />
                <div className="h-6 w-2/3 rounded bg-[#EFF1F4]" />
                <div className="h-10 w-full rounded-xl bg-[#EFF1F4]" />
              </div>
            ))}
          </div>
        ) : (
          <section
            aria-label="Daftar produk stroberi"
            className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5"
          >
            {products.map((product) => {
              const availKg = Number(product.available_stock_kg || 0)
              const isOutOfStock = availKg <= 0
              const isPremium = product.tier === 'PREMIUM'
              const canPreOrder = product.preorder_allowed ?? isPremium
              const leadTimeUnmet = isLeadTimeUnmetForProduct(product)
              const displayTitle = formatCatalogDisplayTitle(product)
              const shelfLifeText =
                product.min_remaining_shelf_life_hours !== null &&
                product.min_remaining_shelf_life_hours !== undefined
                  ? formatHours(
                      Math.round(product.min_remaining_shelf_life_hours)
                    )
                  : '-'

              return (
                <article
                  key={product.product_id}
                  className="rounded-2xl border border-[#E2E8F0] bg-white p-4 flex flex-col justify-between shadow-[0_1px_2px_rgba(15,23,42,0.03)] hover:border-[#CBD5E1] transition-colors"
                >
                  <div>
                    {/* Foto / Visual Produk */}
                    <ProductCardArtwork product={product} />

                    {/* Pill Kategori */}
                    <div className="mt-3.5">
                      <span
                        className={[
                          'inline-flex items-center rounded px-2 py-0.5 text-[12px] leading-[14px] font-medium tracking-[0.2px]',
                          isPremium
                            ? 'bg-[#E4F0F4] text-[#2E4152]'
                            : 'bg-[#FFEDEC] text-[#680018]',
                        ].join(' ')}
                      >
                        {isPremium ? 'Premium' : 'Flash sale'}
                      </span>
                    </div>

                    {/* Nama Produk & Harga */}
                    <h2 className="mt-2.5 text-[15px] font-bold leading-snug text-[#141A21]">
                      {displayTitle}
                    </h2>
                    <p className="mt-1 font-mono text-[17px] font-semibold tracking-tight text-[#141A21] tabular-nums">
                      {formatRupiah(product.price_per_kg)} / kg
                    </p>

                    {/* Divider halus + Stok & Kesegaran */}
                    <div className="mt-3 pt-2.5 border-t border-[#F1F5F9]">
                      {isOutOfStock ? (
                        <p className="text-[13px] font-semibold text-[#AE2D3F] leading-snug">
                          {useAutoDeliveryDate && !leadTimeUnmet
                            ? 'Stok habis'
                            : 'Stok habis untuk tanggal ini'}
                        </p>
                      ) : (
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="font-mono text-[#44474B] tabular-nums">
                            Stok {formatWeight(availKg)}
                          </span>
                          <span
                            className={[
                              'font-medium tabular-nums',
                              getFreshnessColorClass(product),
                            ].join(' ')}
                          >
                            Segar ± {shelfLifeText}
                          </span>
                        </div>
                      )}
                    </div>

                    {/* Deskripsi Singkat */}
                    <p className="mt-2 text-xs leading-relaxed text-[#44474B] min-h-[2.75rem]">
                      {getCardDescription(product)}
                    </p>
                  </div>

                  {/* Kontrol Jumlah (bila tersedia) + CTA Penuh */}
                  <div className="mt-4 space-y-2.5">
                    {!isOutOfStock ? (
                      <div className="flex items-center justify-between rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-1.5 py-1">
                        <span className="pl-2 text-[11px] font-medium text-[#64748B]">
                          Jumlah
                        </span>
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => handleStepQty(product, -1)}
                            aria-label={`Kurangi jumlah ${displayTitle}`}
                            className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-white border border-[#E2E8F0] text-[#141A21] hover:bg-[#EFF1F4] transition-colors"
                          >
                            <Minus className="w-3.5 h-3.5" />
                          </button>
                          <div className="flex items-center px-1">
                            <input
                              type="number"
                              min="0.01"
                              step="0.01"
                              inputMode="decimal"
                              aria-label={`Jumlah kg ${displayTitle}`}
                              value={qtyInputs[product.product_id] ?? ''}
                              onChange={(e) =>
                                handleQtyInputChange(
                                  product.product_id,
                                  e.target.value
                                )
                              }
                              className="w-10 bg-transparent text-center font-mono text-xs font-semibold text-[#141A21] focus:outline-none tabular-nums"
                            />
                            <span className="font-mono text-[11px] text-[#64748B]">
                              kg
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleStepQty(product, 1)}
                            aria-label={`Tambah jumlah ${displayTitle}`}
                            className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-white border border-[#E2E8F0] text-[#141A21] hover:bg-[#EFF1F4] transition-colors"
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ) : null}

                    {isOutOfStock ? (
                      canPreOrder ? (
                        <Link
                          to="/pembeli/checkout?mode=PRE_ORDER"
                          className="w-full inline-flex items-center justify-center rounded-xl bg-[#004E5E] hover:bg-[#003A46] px-4 py-2.5 text-[13px] font-semibold text-white transition-colors"
                        >
                          Ajukan Pre-Order
                        </Link>
                      ) : (
                        <button
                          type="button"
                          disabled
                          className="w-full inline-flex items-center justify-center rounded-xl bg-[#EFF1F4] px-4 py-2.5 text-[13px] font-semibold text-[#94A3B8] cursor-not-allowed"
                        >
                          Stok habis
                        </button>
                      )
                    ) : (
                      <button
                        type="button"
                        onClick={() => handleAddToCart(product)}
                        className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#AE2D3F] hover:bg-[#932333] px-4 py-2.5 text-[13px] font-semibold text-white transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#AE2D3F]"
                      >
                        <span>+ Keranjang</span>
                      </button>
                    )}
                  </div>
                </article>
              )
            })}
          </section>
        )}

        {/* Banner Bawah Pre-Order */}
        <section className="rounded-2xl border border-[#E2E8F0] bg-white p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
          <div className="space-y-1">
            <h2 className="text-[15px] sm:text-base font-bold text-[#141A21]">
              Butuh jumlah besar atau stok tidak cukup?
            </h2>
            <p className="text-xs sm:text-[13.5px] leading-relaxed text-[#44474B]">
              Ajukan Pre-Order, lalu negosiasi harga dan jadwal langsung dengan
              pengelola hub lewat WhatsApp.
            </p>
          </div>

          <Link
            to="/pembeli/checkout?mode=PRE_ORDER"
            className="inline-flex items-center justify-center rounded-xl bg-[#004E5E] hover:bg-[#003A46] px-6 py-2.5 text-[13px] font-semibold text-white transition-colors shrink-0"
          >
            Ajukan Pre-Order
          </Link>
        </section>
      </div>

      {/* Popup Tengah Layar saat klik + Keranjang (tidak hilang otomatis) */}
      {addedPopup ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="cart-added-popup-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F172A]/55 backdrop-blur-[2px] p-4"
        >
          <div className="relative w-full max-w-sm rounded-2xl bg-[#0F172A] border border-slate-700/70 p-6 text-center text-white shadow-2xl">
            <button
              type="button"
              onClick={() => setAddedPopup(null)}
              aria-label="Tutup notifikasi keranjang"
              className="absolute top-3.5 right-3.5 inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-white/10 hover:text-white transition-colors"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="mx-auto inline-flex h-12 w-12 items-center justify-center rounded-full bg-[#004E5E] ring-4 ring-[#E0F4F8]/15 text-white">
              <Check className="w-6 h-6" strokeWidth={2.5} />
            </div>

            <h2
              id="cart-added-popup-title"
              className="mt-4 font-display text-[22px] font-bold leading-snug text-white"
            >
              Berhasil ditambahkan ke keranjang
            </h2>

            <p className="mt-1.5 font-mono text-xs sm:text-[13px] text-slate-300 tabular-nums">
              {formatWeight(addedPopup.qty)} {addedPopup.title}
            </p>

            <button
              type="button"
              onClick={handleGoToCartFromPopup}
              className="mt-5 w-full inline-flex items-center justify-center gap-2 rounded-xl bg-white hover:bg-slate-100 py-2.5 px-4 text-sm font-bold text-[#0F172A] transition-colors"
            >
              <span>Menuju ke Keranjang</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      ) : null}
    </>
  )
}
