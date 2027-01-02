import { useEffect, useMemo, useRef, useState } from 'react'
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
import { getCatalogProductImage } from '../../components/buyer/catalogImages'
import FadeUp from '../../components/ui/FadeUp'

const MIN_ORDER_KG = 5
const DEFAULT_PREMIUM_A_KG = 10
const DEFAULT_OTHER_PRODUCT_KG = 5

function getDefaultCatalogQty(product) {
  return product?.product_id === 'CAT-PREM-A'
    ? DEFAULT_PREMIUM_A_KG
    : DEFAULT_OTHER_PRODUCT_KG
}

function getStepperBounds(product, availKg, existingQtyInCart) {
  const safeAvail = Math.max(0, roundKgValue(availKg))
  const safeInCart = Math.max(0, roundKgValue(existingQtyInCart))
  const remainingAddableKg = Math.max(0, roundKgValue(safeAvail - safeInCart))

  if (remainingAddableKg <= 0) {
    return {
      remainingAddableKg: 0,
      minQty: 0,
      maxQty: 0,
      defaultQty: 0,
    }
  }

  // Selama sisa stok yang bisa ditambahkan masih >= 5 kg, minimum wajib 5 kg
  // dan default tetap 10 kg (CAT-PREM-A, di-clamp ke sisa stok jika < 10 kg) / 5 kg (produk lain),
  // baik saat muat awal, sudah ada item di keranjang, maupun setelah time-warp.
  if (remainingAddableKg >= MIN_ORDER_KG) {
    const maxQty = Math.floor(remainingAddableKg)
    const preferredDefault = getDefaultCatalogQty(product)
    const defaultQty = Math.min(maxQty, Math.max(MIN_ORDER_KG, preferredDefault))

    return {
      remainingAddableKg,
      minQty: MIN_ORDER_KG,
      maxQty,
      defaultQty,
    }
  }

  // Hanya saat sisa stok yang belum masuk keranjang benar-benar < 5 kg:
  if (safeInCart > 0) {
    const neededForMin = Math.max(1, roundKgValue(MIN_ORDER_KG - safeInCart))
    if (remainingAddableKg < neededForMin) {
      return {
        remainingAddableKg,
        minQty: remainingAddableKg,
        maxQty: remainingAddableKg,
        defaultQty: remainingAddableKg,
      }
    }
    const maxQty =
      remainingAddableKg < 1
        ? remainingAddableKg
        : Math.floor(remainingAddableKg)
    const minQty = Math.min(maxQty, neededForMin)
    return {
      remainingAddableKg,
      minQty,
      maxQty,
      defaultQty: minQty,
    }
  }

  // Belum ada di keranjang dan stok tersedia < 5 kg
  return {
    remainingAddableKg,
    minQty: remainingAddableKg,
    maxQty: remainingAddableKg,
    defaultQty: remainingAddableKg,
  }
}

function clampStepperQty(rawQty, bounds) {
  if (bounds.remainingAddableKg <= 0) {
    return 0
  }
  const parsed = Number(rawQty)
  if (!Number.isFinite(parsed) || parsed <= 0) {
    return bounds.defaultQty
  }
  if (bounds.minQty >= bounds.maxQty) {
    return bounds.maxQty
  }
  return Math.min(bounds.maxQty, Math.max(bounds.minQty, Math.floor(parsed)))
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
    return 'text-[#3A6B82]'
  }
  const hours = Number(product?.min_remaining_shelf_life_hours)
  if (Number.isFinite(hours) && hours <= 48) {
    return 'text-[#AE2D3F]'
  }
  return 'text-[#B45309]'
}

/**
 * Halaman E-Katalog Pembeli (rute /pembeli/katalog) bertema Berry Slate.
 * Disinkronkan dengan frame Figma 2051:7620 (4 foto stroberi lokal + alur 3 langkah ke Keranjang Saya).
 */
export default function BuyerCatalogPage() {
  const navigate = useNavigate()
  const {
    environment,
    refreshTrigger,
    demoResetTrigger,
    openDemoControl,
    showToast,
    handleApiError,
  } = useAppData()
  const {
    cartItems,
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
  const [useAutoDeliveryDate, setUseAutoDeliveryDate] = useState(true)

  // State jumlah pilihan per produk (step 1 kg, min 5 kg, default 10 kg Premium A / 5 kg lainnya)
  const [selectedQtyByProduct, setSelectedQtyByProduct] = useState({})

  // State Popup Tengah Layar (+ Keranjang) — tidak auto-dismiss
  const [addedPopup, setAddedPopup] = useState(null)

  const lastDemoResetRef = useRef(demoResetTrigger)
  const cartItemsRef = useRef(cartItems)
  useEffect(() => {
    cartItemsRef.current = cartItems
  }, [cartItems])

  // Sinkronisasi environment & katalog berdasarkan tanggal kirim / time-warp / reset demo
  useEffect(() => {
    let cancelled = false

    async function syncEnvironmentAndCatalog() {
      const isDemoReset = lastDemoResetRef.current !== demoResetTrigger
      let effectiveUseAuto = useAutoDeliveryDate

      if (isDemoReset) {
        lastDemoResetRef.current = demoResetTrigger
        effectiveUseAuto = true
        setUseAutoDeliveryDate(true)
        setSelectedQtyByProduct({})
        setAddedPopup(null)
      }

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

        // Jika time-warp memajukan hari melewati tanggal kirim manual, otomatis kembali ke mode otomatis
        if (
          !effectiveUseAuto &&
          selectedDeliveryDate &&
          currentToday &&
          selectedDeliveryDate < currentToday
        ) {
          effectiveUseAuto = true
          setUseAutoDeliveryDate(true)
        }

        const dateToQuery = effectiveUseAuto
          ? defaultDate
          : selectedDeliveryDate || defaultDate

        if (
          effectiveUseAuto &&
          dateToQuery &&
          dateToQuery !== selectedDeliveryDate
        ) {
          setSelectedDeliveryDate(dateToQuery)
        }

        const catalogData = await getCatalog(
          !effectiveUseAuto && dateToQuery
            ? { delivery_date: dateToQuery }
            : {}
        )
        if (cancelled) {
          return
        }

        const list = Array.isArray(catalogData) ? catalogData : []
        setProducts(list)
        syncCatalogPricesAndStock(list)
        if (isDemoReset) {
          setSelectedQtyByProduct({})
        } else {
          setSelectedQtyByProduct((prev) => {
            if (Object.keys(prev).length === 0) {
              return prev
            }
            const next = {}
            list.forEach((p) => {
              if (prev[p.product_id] === undefined) {
                return
              }
              const existingItem = cartItemsRef.current.find(
                (item) => (item.product_id || item.catalog_key) === p.product_id
              )
              const bounds = getStepperBounds(
                p,
                p?.available_stock_kg || 0,
                existingItem?.qty_kg || 0
              )
              if (bounds.remainingAddableKg > 0) {
                next[p.product_id] = clampStepperQty(
                  prev[p.product_id],
                  bounds
                )
              }
            })
            return next
          })
        }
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
    demoResetTrigger,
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
    setSelectedQtyByProduct({})
    if (!nextVal || nextVal === 'AUTO') {
      setUseAutoDeliveryDate(true)
      return
    }
    setUseAutoDeliveryDate(false)
    setSelectedDeliveryDate(nextVal)
  }

  const handleResetToValidDate = () => {
    setCatalogDateError(null)
    setSelectedQtyByProduct({})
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

  const handleStepProductQty = (product, deltaKg) => {
    const existingItem = cartItems.find(
      (item) => (item.product_id || item.catalog_key) === product.product_id
    )
    const bounds = getStepperBounds(
      product,
      product?.available_stock_kg || 0,
      existingItem?.qty_kg || 0
    )
    if (bounds.remainingAddableKg <= 0 || bounds.minQty >= bounds.maxQty) {
      return
    }

    setSelectedQtyByProduct((prev) => {
      const current = clampStepperQty(prev[product.product_id], bounds)
      const next = Math.min(
        bounds.maxQty,
        Math.max(bounds.minQty, current + deltaKg)
      )
      return {
        ...prev,
        [product.product_id]: next,
      }
    })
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

    const existingItem = cartItems.find(
      (item) => (item.product_id || item.catalog_key) === product.product_id
    )
    const existingQty = Number(existingItem?.qty_kg || 0)
    const bounds = getStepperBounds(product, avail, existingQty)

    if (bounds.remainingAddableKg <= 0) {
      showToast(
        `Seluruh stok tersedia (${formatWeight(
          avail
        )}) sudah ada di keranjang. Sesuaikan jumlah di Keranjang Saya.`,
        'error'
      )
      return
    }

    const chosenQty = clampStepperQty(
      selectedQtyByProduct[product.product_id],
      bounds
    )
    if (chosenQty <= 0) {
      return
    }

    addItem(product, chosenQty)

    const nextTotalInCart = roundKgValue(existingQty + chosenQty)
    const nextBounds = getStepperBounds(product, avail, nextTotalInCart)
    setSelectedQtyByProduct((prev) => ({
      ...prev,
      [product.product_id]: nextBounds.defaultQty,
    }))

    setAddedPopup({
      title: formatCatalogDisplayTitle(product),
      qty: chosenQty,
      totalQtyInCart: nextTotalInCart,
      pricePerKg: product.price_per_kg,
    })
  }

  const handleGoToCartFromPopup = () => {
    setAddedPopup(null)
    navigate('/pembeli/keranjang')
  }

  return (
    <>
      <div className="space-y-[14px] md:space-y-6 lg:space-y-7">
        {/* Header Halaman + Pemilih Tanggal Kirim & Tombol Mode Demo (responsif 3 viewport) */}
        <FadeUp>
        <header className="flex flex-col md:flex-row md:items-end justify-between gap-[14px] md:gap-4">
          <div className="space-y-2 md:space-y-1 min-w-0">
            <h1 className="font-display font-semibold text-[26px] md:text-[34px] leading-tight md:leading-[1.15] tracking-[-0.015em] text-[#141A21]">
              E-Katalog Stroberi Bedugul
            </h1>
            <p className="text-[13px] leading-[19px] text-[#44474B] max-w-xl">
              Stok dihitung untuk tanggal kirim paling awal tiap produk:
              <br className="hidden sm:inline" /> Premium minimal H+2, Flash
              Sale bisa hari ini.
            </p>
          </div>

          <div className="flex w-full md:w-auto flex-row md:flex-col-reverse lg:flex-row items-center md:items-end lg:items-center gap-2 md:gap-2.5 lg:gap-3 shrink-0">
            <div className="relative flex flex-1 md:flex-initial min-w-0 items-center justify-between h-[40px] rounded-[8px] border border-[#CCD1D9] bg-white px-3 md:px-3.5 text-[12.5px] sm:text-[13px] text-[#1A1F26] hover:border-[#94A3B8] focus-within:border-[#004E5E] transition-colors">
              <span className="pointer-events-none select-none truncate">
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
                className="pointer-events-none ml-1.5 sm:ml-2 w-4 h-4 text-[#44474B] shrink-0"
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

            <button
              type="button"
              onClick={openDemoControl}
              className="inline-flex h-[40px] items-center justify-center rounded-[8px] bg-[#004E5E] hover:bg-[#003A46] px-3.5 sm:px-4 text-[12px] sm:text-[13px] lg:text-[12px] font-semibold leading-none tracking-[0.1px] text-white transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#004E5E] whitespace-nowrap shrink-0"
            >
              Mode Demo
            </button>
          </div>
        </header>
        </FadeUp>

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

        {/* Grid 4 Kartu Produk Berry Slate (2 kolom di mobile sesuai Figma 2157:75) */}
        <FadeUp delay={60}>
        {loadingCatalog && products.length === 0 ? (
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-[10px] md:gap-4">
            {[1, 2, 3, 4].map((idx) => (
              <div
                key={idx}
                className="rounded-[12px] border border-[#D8DCE2] bg-white p-2 md:p-4 space-y-2 md:space-y-3 animate-pulse"
              >
                <div className="w-full aspect-[156/103] md:aspect-[16/10] rounded-[8px] md:rounded-[12px] bg-[#EFF1F4]" />
                <div className="h-5 w-16 rounded bg-[#EFF1F4]" />
                <div className="h-4 w-4/5 rounded bg-[#EFF1F4]" />
                <div className="h-6 w-2/3 rounded bg-[#EFF1F4]" />
                <div className="h-9 md:h-10 w-full rounded-[8px] bg-[#EFF1F4]" />
              </div>
            ))}
          </div>
        ) : (
          <section
            aria-label="Daftar produk stroberi"
            className="grid grid-cols-2 lg:grid-cols-4 gap-[10px] md:gap-4"
          >
            {products.map((product) => {
              const availKg = Number(product.available_stock_kg || 0)
              const isOutOfStock = availKg <= 0
              const isPremium = product.tier === 'PREMIUM'
              const canPreOrder = product.preorder_allowed ?? isPremium
              const leadTimeUnmet = isLeadTimeUnmetForProduct(product)
              const displayTitle = formatCatalogDisplayTitle(product)
              const productImage = getCatalogProductImage(product)
              const shelfLifeText =
                product.min_remaining_shelf_life_hours !== null &&
                product.min_remaining_shelf_life_hours !== undefined
                  ? formatHours(
                      Math.round(product.min_remaining_shelf_life_hours)
                    )
                  : '-'
              const existingCartItem = cartItems.find(
                (item) =>
                  (item.product_id || item.catalog_key) === product.product_id
              )
              const stepperBounds = getStepperBounds(
                product,
                availKg,
                existingCartItem?.qty_kg || 0
              )
              const selectedQty = clampStepperQty(
                selectedQtyByProduct[product.product_id],
                stepperBounds
              )
              const isAllStockInCart =
                !isOutOfStock && stepperBounds.remainingAddableKg <= 0
              const canDecrementQty =
                !isAllStockInCart && selectedQty > stepperBounds.minQty
              const canIncrementQty =
                !isAllStockInCart && selectedQty < stepperBounds.maxQty

              return (
                <article
                  key={product.product_id}
                  className="rounded-[12px] border border-[#D8DCE2] bg-white p-2 md:p-4 flex flex-col justify-between gap-2 md:gap-4 hover:border-[#B8C0CC] transition-colors"
                >
                  <div>
                    {/* Foto Stroberi Lokal */}
                    <div className="w-full aspect-[156/103] md:aspect-[16/10] rounded-[8px] md:rounded-[12px] overflow-hidden bg-[#E6E9EE]">
                      <img
                        src={productImage}
                        alt={displayTitle}
                        className="w-full h-full object-cover"
                      />
                    </div>

                    {/* Pill Kategori */}
                    <div className="mt-1.5 md:mt-4">
                      <span
                        className={[
                          'inline-flex items-center rounded-[4px] px-2 py-[3px] md:py-0.5 text-[12px] leading-[14px] font-medium tracking-[0.2px]',
                          isPremium
                            ? 'bg-[#E7F4F8] md:bg-[#E4F0F4] text-[#2E4152]'
                            : 'bg-[#FDECEE] md:bg-[#FFEDEC] text-[#680018]',
                        ].join(' ')}
                      >
                        {isPremium ? 'Premium' : 'Flash sale'}
                      </span>
                    </div>

                    {/* Nama Produk & Harga */}
                    <h2 className="mt-1.5 text-[13px] md:text-[15px] font-semibold leading-[16px] md:leading-[22px] min-h-[32px] md:min-h-0 text-[#141A21]">
                      {displayTitle}
                    </h2>
                    <p className="mt-1 md:mt-0.5 font-display text-[19px] md:text-[20px] font-semibold leading-tight md:leading-[27.5px] text-[#141A21] tabular-nums">
                      {formatRupiah(product.price_per_kg)} / kg
                    </p>

                    {/* Stok & Kesegaran (2 baris vertikal tanpa garis di mobile; sejajar + divider di desktop) */}
                    <div className="mt-1.5 md:mt-2 md:pt-1.5 md:border-t md:border-[#D8DCE2] min-h-[32px] md:min-h-0">
                      {isOutOfStock ? (
                        <p className="text-[12px] md:text-[13px] font-semibold text-[#AE2D3F] leading-[16px] md:leading-[19px]">
                          {useAutoDeliveryDate && !leadTimeUnmet
                            ? 'Stok habis'
                            : 'Stok habis untuk tanggal ini'}
                        </p>
                      ) : (
                        <div className="flex flex-col gap-0.5 md:flex-row md:items-center md:justify-between md:gap-2 text-[12px] md:text-[13px] leading-[15px] md:leading-[19px]">
                          <span className="text-[#44474B] tabular-nums">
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

                    {/* Deskripsi Singkat (hanya tampil di >= md; di mobile disembunyikan sesuai Figma 2157:75) */}
                    <p className="hidden md:block mt-1.5 text-[13px] leading-[19px] text-[#44474B] min-h-[2.75rem]">
                      {getCardDescription(product)}
                    </p>
                  </div>

                  {/* CTA Penuh */}
                  <div className="pt-0.5 md:pt-1">
                    {isOutOfStock ? (
                      canPreOrder ? (
                        <Link
                          to={`/pembeli/checkout?mode=PRE_ORDER&product=${encodeURIComponent(
                            product.product_id
                          )}`}
                          className="w-full h-[37px] md:h-[38px] inline-flex items-center justify-center rounded-[8px] bg-[#004E5E] hover:bg-[#003A46] px-2 md:px-4 text-[12px] font-semibold tracking-[0.1px] text-white transition-colors text-center"
                        >
                          Ajukan Pre-Order
                        </Link>
                      ) : (
                        <button
                          type="button"
                          disabled
                          className="w-full h-[37px] md:h-[38px] inline-flex items-center justify-center rounded-[8px] bg-[#EBEDF0] lg:bg-[#EFF1F4] lg:border lg:border-[#D8DCE2] px-2 md:px-4 text-[12px] font-semibold tracking-[0.1px] text-[#44474B] md:text-[#666E7A] lg:text-[#94A3B8] cursor-not-allowed"
                        >
                          Stok habis
                        </button>
                      )
                    ) : (
                      <div className="space-y-1.5 md:space-y-2">
                        {isAllStockInCart ? (
                          <p className="text-[11px] leading-[14px] font-medium text-[#44474B] text-center">
                            Semua stok sudah di keranjang
                          </p>
                        ) : null}

                        {/* Stepper Jumlah (step 1 kg, min 5 kg) tepat di atas tombol + Keranjang */}
                        <div
                          className={[
                            'flex h-[32px] md:h-[34px] w-full min-w-0 items-center justify-between rounded-[8px] border border-[#D8DCE2] bg-[#F5F6F8] px-1',
                            isAllStockInCart ? 'opacity-55' : '',
                          ].join(' ')}
                        >
                          <button
                            type="button"
                            disabled={!canDecrementQty}
                            onClick={() => handleStepProductQty(product, -1)}
                            aria-label={`Kurangi jumlah ${displayTitle}`}
                            className="inline-flex h-[24px] w-[26px] md:h-[26px] md:w-[28px] items-center justify-center rounded-[6px] text-[#141A21] hover:bg-white transition-colors disabled:opacity-35 disabled:cursor-not-allowed disabled:hover:bg-transparent shrink-0"
                          >
                            <Minus className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>

                          <span
                            aria-live="polite"
                            className="min-w-0 font-mono text-[12px] font-semibold text-[#141A21] tabular-nums whitespace-nowrap select-none px-1"
                          >
                            {isAllStockInCart
                              ? '0 kg'
                              : formatWeight(selectedQty)}
                          </span>

                          <button
                            type="button"
                            disabled={!canIncrementQty}
                            onClick={() => handleStepProductQty(product, 1)}
                            aria-label={`Tambah jumlah ${displayTitle}`}
                            className="inline-flex h-[24px] w-[26px] md:h-[26px] md:w-[28px] items-center justify-center rounded-[6px] text-[#141A21] hover:bg-white transition-colors disabled:opacity-35 disabled:cursor-not-allowed disabled:hover:bg-transparent shrink-0"
                          >
                            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                        </div>

                        <button
                          type="button"
                          disabled={isAllStockInCart}
                          onClick={() => handleAddToCart(product)}
                          className="w-full h-[37px] md:h-[38px] inline-flex items-center justify-center gap-1 md:gap-1.5 rounded-[8px] bg-[#AE2D3F] hover:bg-[#932333] px-2 md:px-4 text-[13px] md:text-[12px] font-semibold tracking-[0.1px] text-white transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#AE2D3F] disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:bg-[#AE2D3F]"
                        >
                          <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Keranjang</span>
                        </button>
                      </div>
                    )}
                  </div>
                </article>
              )
            })}
          </section>
        )}
        </FadeUp>

        {/* Banner Bawah Pre-Order */}
        <FadeUp delay={100}>
        <section className="rounded-[12px] border border-[#D8DCE2] bg-white p-4 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-4">
          <div className="space-y-1.5 sm:space-y-1">
            <h2 className="text-[15px] sm:text-[16px] md:text-[15px] lg:text-[16px] font-semibold text-[#141A21]">
              Butuh jumlah besar atau stok tidak cukup?
            </h2>
            <p className="text-[13px] leading-[19px] text-[#44474B]">
              Ajukan Pre-Order, lalu negosiasi harga dan jadwal langsung dengan
              pengelola hub lewat WhatsApp.
            </p>
          </div>

          <Link
            to="/pembeli/checkout?mode=PRE_ORDER"
            className="w-full sm:w-auto inline-flex items-center justify-center rounded-[8px] bg-[#004E5E] hover:bg-[#003A46] py-[14px] sm:py-0 sm:h-[40px] px-4 sm:px-6 text-[13px] sm:text-[12px] font-semibold tracking-[0.1px] text-white transition-colors shrink-0"
          >
            Ajukan Pre-Order
          </Link>
        </section>
        </FadeUp>
      </div>

      {/* Popup Tengah Layar saat klik + Keranjang (tidak hilang otomatis) */}
      {addedPopup ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="cart-added-popup-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F172A]/55 backdrop-blur-[2px] p-4"
        >
          <div className="relative w-full max-w-sm rounded-2xl bg-[#7A1C2B] border border-white/15 p-6 text-center text-white shadow-2xl">
            <button
              type="button"
              onClick={() => setAddedPopup(null)}
              aria-label="Tutup notifikasi keranjang"
              className="absolute top-3.5 right-3.5 inline-flex h-8 w-8 items-center justify-center rounded-lg text-white/75 hover:bg-white/10 hover:text-white transition-colors"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="mx-auto inline-flex h-12 w-12 items-center justify-center rounded-full bg-white/15 ring-4 ring-white/10 text-white">
              <Check className="w-6 h-6" strokeWidth={2.5} />
            </div>

            <h2
              id="cart-added-popup-title"
              className="mt-4 font-display text-[22px] font-bold leading-snug text-white"
            >
              Berhasil ditambahkan ke keranjang
            </h2>

            <p className="mt-1.5 font-mono text-xs sm:text-[13px] text-white/85 tabular-nums">
              +{formatWeight(addedPopup.qty)} {addedPopup.title}
              {addedPopup.totalQtyInCart > addedPopup.qty
                ? ` (total ${formatWeight(addedPopup.totalQtyInCart)})`
                : ''}
            </p>

            <button
              type="button"
              onClick={handleGoToCartFromPopup}
              className="mt-5 w-full inline-flex items-center justify-center gap-2 rounded-xl border border-white bg-white hover:bg-[#FFF1F3] py-2.5 px-4 text-sm font-semibold text-[#7A1C2B] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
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
