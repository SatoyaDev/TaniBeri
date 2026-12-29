import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ArrowRight, Check, ChevronDown, Plus, X } from 'lucide-react'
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

function getDefaultAddQty(product) {
  const avail = Number(product?.available_stock_kg || 0)
  if (avail <= 0) {
    return 0
  }
  return avail < 5 ? roundKgValue(avail) : 5
}

function getCardDescription(product) {
  const pid = product?.product_id
  if (pid === 'CAT-PREM-A') {
    return 'Ukuran besar dan bentuk mulus. Daya simpan panjang.'
  }
  if (pid === 'CAT-PREM-B') {
    return 'Daya simpan panjang.'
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
  return 'Ukuran besar dan bentuk mulus. Daya simpan panjang.'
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
  const { environment, refreshTrigger, showToast, handleApiError } = useAppData()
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

  const handleAddToCart = (product) => {
    const avail = Number(product.available_stock_kg || 0)
    const isFlashSale = product.tier === 'FLASH_SALE'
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
    const defaultAdd = getDefaultAddQty(product)

    let qtyToAdd = defaultAdd
    if (isFlashSale) {
      const remainingAllowable = roundKgValue(avail - existingQty)
      if (remainingAllowable <= 0) {
        showToast(
          `Jumlah di keranjang sudah mencapai batas stok Flash Sale tersedia (${formatWeight(
            avail
          )}). Sesuaikan jumlah di Keranjang Saya.`,
          'error'
        )
        return
      }
      qtyToAdd = Math.min(defaultAdd, remainingAllowable)
    }

    addItem(product, qtyToAdd)
    setAddedPopup({
      title: formatCatalogDisplayTitle(product),
      qty: qtyToAdd,
      totalQtyInCart: roundKgValue(existingQty + qtyToAdd),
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
        {/* Header Halaman + Pemilih Tanggal Kirim Ringkas */}
        <header className="flex flex-col md:flex-row md:items-end justify-between gap-[14px] md:gap-4">
          <div className="space-y-2 md:space-y-1">
            <h1 className="font-display font-semibold text-[26px] md:text-[34px] leading-tight md:leading-[1.15] tracking-[-0.015em] text-[#141A21]">
              E-Katalog Stroberi Bedugul
            </h1>
            <p className="text-[13px] leading-[19px] text-[#44474B] max-w-xl">
              Stok dihitung untuk tanggal kirim paling awal tiap produk:
              <br className="hidden sm:inline" /> Premium minimal H+2, Flash
              Sale bisa hari ini.
            </p>
          </div>

          <div className="relative inline-flex items-center self-end md:self-auto rounded-[8px] border border-[#CCD1D9] bg-white px-3.5 py-2.5 text-[13px] text-[#1A1F26] hover:border-[#94A3B8] focus-within:border-[#004E5E] transition-colors">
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

        {/* Grid 4 Kartu Produk Berry Slate (2 kolom di mobile sesuai Figma 2157:75) */}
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
                      <button
                        type="button"
                        onClick={() => handleAddToCart(product)}
                        className="w-full h-[37px] md:h-[38px] inline-flex items-center justify-center gap-1 md:gap-1.5 rounded-[8px] bg-[#AE2D3F] hover:bg-[#932333] px-2 md:px-4 text-[13px] md:text-[12px] font-semibold tracking-[0.1px] text-white transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#AE2D3F]"
                      >
                        <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Keranjang</span>
                      </button>
                    )}
                  </div>
                </article>
              )
            })}
          </section>
        )}

        {/* Banner Bawah Pre-Order */}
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
              +{formatWeight(addedPopup.qty)} {addedPopup.title}
              {addedPopup.totalQtyInCart > addedPopup.qty
                ? ` (total ${formatWeight(addedPopup.totalQtyInCart)})`
                : ''}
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
