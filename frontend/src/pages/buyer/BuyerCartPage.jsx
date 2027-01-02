import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { AlertCircle, Check, Info, Minus, Plus, Trash2 } from 'lucide-react'
import { useAppData } from '../../context/AppDataContext'
import { useCart } from '../../context/CartContext'
import { getCatalog } from '../../services/api'
import {
  formatHours,
  formatRupiah,
  formatWeight,
  roundHalfUp,
} from '../../utils/formatters'
import {
  formatCatalogDisplayTitle,
  formatMobileCatalogTitle,
  roundKgValue,
} from '../../components/buyer/buyerHelpers'
import { getCatalogProductImage } from '../../components/buyer/catalogImages'
import FadeUp from '../../components/ui/FadeUp'

const MIN_ORDER_KG = 5

function getCartItemMinQty(availStock) {
  const safeAvail = Math.max(0, roundKgValue(availStock))
  if (safeAvail > 0 && safeAvail < MIN_ORDER_KG) {
    return safeAvail
  }
  return MIN_ORDER_KG
}

function formatCartStockMeta(item, availStock, shelfLifeHours) {
  const isFlashSale = (item.category || '').toUpperCase() === 'FLASH_SALE'
  const hoursNum = Number(shelfLifeHours)
  const hasHours =
    shelfLifeHours !== null &&
    shelfLifeHours !== undefined &&
    Number.isFinite(hoursNum)

  if (!hasHours) {
    return `Stok ${formatWeight(availStock)}`
  }

  const roundedHours = Math.round(hoursNum)
  if (isFlashSale) {
    return `Stok ${formatWeight(availStock)} · Umur simpan ± ${formatHours(
      roundedHours
    )} (segera pakai hari ini)`
  }

  const approxDays = Math.max(1, Math.round(roundedHours / 24))
  return `Stok ${formatWeight(availStock)} · Umur simpan ± ${formatHours(
    roundedHours
  )} (${approxDays} hari)`
}

function formatMobileCartStockMeta(item, availStock, shelfLifeHours) {
  const isFlashSale = (item.category || '').toUpperCase() === 'FLASH_SALE'
  const hoursNum = Number(shelfLifeHours)
  const hasHours =
    shelfLifeHours !== null &&
    shelfLifeHours !== undefined &&
    Number.isFinite(hoursNum)

  if (!hasHours) {
    return `Stok ${formatWeight(availStock)}`
  }

  const roundedHours = Math.round(hoursNum)
  if (isFlashSale) {
    return `Stok ${formatWeight(availStock)} · ± ${formatHours(
      roundedHours
    )} (pakai hari ini)`
  }

  const approxDays = Math.max(1, Math.round(roundedHours / 24))
  return `Stok ${formatWeight(availStock)} · ± ${formatHours(
    roundedHours
  )} (${approxDays} hari)`
}

/**
 * Halaman Keranjang Saya (rute /pembeli/keranjang) bertema Berry Slate.
 * Disinkronkan dengan frame Figma 2051:7459 (Langkah 2 dari alur 3 langkah Pembeli).
 */
export default function BuyerCartPage() {
  const navigate = useNavigate()
  const { refreshTrigger, showToast, handleApiError } = useAppData()
  const {
    cartItems,
    selectedCartItems,
    isAllSelected,
    isItemSelected,
    updateQty,
    removeItem,
    toggleItemSelected,
    toggleSelectAll,
    syncCatalogPricesAndStock,
  } = useCart()

  const [catalogProducts, setCatalogProducts] = useState([])
  const [qtyDraftByKey, setQtyDraftByKey] = useState({})

  const clearQtyDraft = (catalogKey) => {
    setQtyDraftByKey((prev) => {
      if (prev[catalogKey] === undefined) {
        return prev
      }
      const next = { ...prev }
      delete next[catalogKey]
      return next
    })
  }

  const handleQtyInputChange = (item, rawValue, minQty) => {
    setQtyDraftByKey((prev) => ({
      ...prev,
      [item.catalog_key]: rawValue,
    }))
    const parsed = roundKgValue(rawValue)
    if (parsed >= minQty) {
      updateQty(item.catalog_key, parsed)
    }
  }

  const handleQtyInputBlur = (item, minQty) => {
    const rawDraft = qtyDraftByKey[item.catalog_key]
    clearQtyDraft(item.catalog_key)
    if (rawDraft === undefined) {
      return
    }
    const parsed = roundKgValue(rawDraft)
    if (parsed <= 0) {
      updateQty(item.catalog_key, Math.max(minQty, roundKgValue(item.qty_kg)))
      return
    }
    if (parsed < minQty) {
      updateQty(item.catalog_key, minQty)
      showToast(
        `Jumlah minimal pembelian ${formatCatalogDisplayTitle(
          item
        )} adalah ${formatWeight(minQty)}.`,
        'info'
      )
      return
    }
    updateQty(item.catalog_key, parsed)
  }

  useEffect(() => {
    let cancelled = false

    async function refreshCatalogStock() {
      try {
        const list = await getCatalog()
        if (cancelled) {
          return
        }
        const safeList = Array.isArray(list) ? list : []
        setCatalogProducts(safeList)
        syncCatalogPricesAndStock(safeList)
      } catch (error) {
        if (!cancelled) {
          handleApiError(error, 'Gagal menyinkronkan stok katalog terbaru.')
        }
      }
    }

    refreshCatalogStock()
    return () => {
      cancelled = true
    }
  }, [refreshTrigger, syncCatalogPricesAndStock, handleApiError])

  const catalogById = useMemo(() => {
    const map = new Map()
    catalogProducts.forEach((p) => {
      map.set(p.product_id, p)
    })
    return map
  }, [catalogProducts])

  const selectedGrandTotal = useMemo(
    () =>
      selectedCartItems.reduce(
        (sum, item) =>
          sum + roundHalfUp(Number(item.qty_kg) * Number(item.price_per_kg)),
        0
      ),
    [selectedCartItems]
  )

  // Validasi aturan stok & Pre-Order untuk item yang dipilih
  const checkoutEvaluation = useMemo(() => {
    if (selectedCartItems.length === 0) {
      return {
        canProceed: false,
        routeAsPreOrder: false,
        errorMessage: null,
        infoMessage: null,
      }
    }

    const belowMinItems = []
    const flashOverStock = []
    const premiumOverStock = []
    let hasFlashSale = false

    selectedCartItems.forEach((item) => {
      const latest = catalogById.get(item.product_id || item.catalog_key)
      const avail = Number(
        latest?.available_stock_kg ?? item.available_kg ?? 0
      )
      const minQty = getCartItemMinQty(avail)
      if (Number(item.qty_kg) < minQty) {
        belowMinItems.push({ item, minQty })
      }
      const isFlash = (item.category || '').toUpperCase() === 'FLASH_SALE'
      if (isFlash) {
        hasFlashSale = true
      }
      if (Number(item.qty_kg) > avail) {
        if (isFlash) {
          flashOverStock.push({ item, avail })
        } else {
          premiumOverStock.push({ item, avail })
        }
      }
    })

    if (belowMinItems.length > 0) {
      const first = belowMinItems[0]
      return {
        canProceed: false,
        routeAsPreOrder: false,
        errorMessage: `Jumlah minimal pembelian ${formatCatalogDisplayTitle(
          first.item
        )} adalah ${formatWeight(first.minQty)}. Tambah jumlah item terlebih dahulu untuk melanjutkan checkout.`,
        infoMessage: null,
      }
    }

    if (flashOverStock.length > 0) {
      const first = flashOverStock[0]
      return {
        canProceed: false,
        routeAsPreOrder: false,
        errorMessage: `Jumlah ${formatCatalogDisplayTitle(
          first.item
        )} (${formatWeight(first.item.qty_kg)}) melebihi stok Flash Sale tersedia (${formatWeight(
          first.avail
        )}). Produk Flash Sale tidak mendukung Pre-Order — kurangi jumlah agar sesuai stok.`,
        infoMessage: null,
      }
    }

    if (premiumOverStock.length > 0 && hasFlashSale) {
      return {
        canProceed: false,
        routeAsPreOrder: false,
        errorMessage:
          'Jumlah item Premium melebihi stok katalog sehingga masuk alur Pre-Order, sedangkan Pre-Order hanya mengizinkan produk Premium. Hapus centang item Flash Sale atau kurangi jumlah Premium sesuai stok untuk melanjutkan sebagai pesanan Reguler.',
        infoMessage: null,
      }
    }

    if (premiumOverStock.length > 0 && !hasFlashSale) {
      return {
        canProceed: true,
        routeAsPreOrder: true,
        errorMessage: null,
        infoMessage:
          'Jumlah pesanan Premium melebihi stok katalog saat ini. Pesanan akan dilanjutkan ke halaman Pre-Order untuk negosiasi dengan pengelola hub.',
      }
    }

    return {
      canProceed: true,
      routeAsPreOrder: false,
      errorMessage: null,
      infoMessage: null,
    }
  }, [selectedCartItems, catalogById])

  const handleProceedCheckout = () => {
    if (selectedCartItems.length === 0) {
      showToast('Pilih minimal satu produk untuk melanjutkan checkout.', 'error')
      return
    }
    if (!checkoutEvaluation.canProceed) {
      if (checkoutEvaluation.errorMessage) {
        showToast(checkoutEvaluation.errorMessage, 'error', 6500)
      }
      return
    }
    if (checkoutEvaluation.routeAsPreOrder) {
      navigate('/pembeli/checkout?mode=PRE_ORDER&from=cart')
      return
    }
    navigate('/pembeli/checkout?from=cart')
  }

  return (
    <div className="space-y-[14px] md:space-y-6">
      {/* Header Mobile (< md) sesuai Figma 2157:155 */}
      <FadeUp>
      <header className="md:hidden space-y-2">
        <h1 className="font-display font-semibold text-[26px] leading-tight text-[#141A21]">
          Keranjang Saya
        </h1>
        <p className="text-[13px] leading-[19px] text-[#44474B]">
          Pilih satu atau beberapa stroberi untuk diproses bersama dalam satu
          pengiriman.
        </p>
      </header>

      {/* Header Desktop (>= md) */}
      <header className="hidden md:block space-y-1">
        <h1 className="font-display font-semibold text-[34px] leading-[40px] tracking-[-0.5px] text-[#141A21]">
          Keranjang Saya
        </h1>
        <p className="text-[13px] leading-[19px] text-[#44474B]">
          Pilih satu atau beberapa stroberi untuk diproses bersama dalam satu
          pengiriman dan pengisian data penerima.
        </p>
      </header>
      </FadeUp>

      {/* Kartu Ajakan Pre-Order (Desktop 2619:415 & Mobile 2619:743) */}
      <FadeUp delay={40}>
      <section
        aria-label="Ajakan Pre-Order"
        className="rounded-[12px] border border-[#D8DCE2] bg-white p-4 md:p-6 flex flex-col md:flex-row md:items-center justify-between gap-2.5 md:gap-4"
      >
        <div className="space-y-1.5 md:space-y-1">
          <h2 className="text-[15px] font-semibold leading-[22px] text-[#141A21]">
            Butuh jumlah melebihi stok?
          </h2>
          <p className="text-[13px] leading-[19px] text-[#44474B]">
            Ajukan Pre-Order untuk produk Premium, lalu negosiasi harga dan
            jadwal dengan pengelola hub lewat WhatsApp.
          </p>
        </div>

        <Link
          to="/pembeli/checkout?mode=PRE_ORDER"
          className="w-full md:w-auto inline-flex items-center justify-center rounded-[8px] bg-[#004E5E] hover:bg-[#003A46] py-[14px] md:py-0 md:h-[40px] px-4 md:px-6 text-[13px] md:text-[12px] font-semibold leading-none md:leading-[16px] tracking-[0.1px] text-white transition-colors shrink-0"
        >
          Ajukan Pre-Order
        </Link>
      </section>
      </FadeUp>

      <FadeUp delay={80}>
      {cartItems.length === 0 ? (
        <section className="rounded-[12px] border border-[#D8DCE2] bg-white p-8 sm:p-10 text-center space-y-3">
          <h2 className="text-base font-semibold text-[#141A21]">
            Keranjang belanja masih kosong
          </h2>
          <p className="text-[13px] leading-[19px] text-[#44474B] max-w-md mx-auto">
            Tambahkan stroberi segar dari E-Katalog untuk mulai memesan, atau
            gunakan tombol Pre-Order di atas untuk kebutuhan melebihi stok.
          </p>
          <div className="pt-2 flex flex-wrap items-center justify-center gap-3">
            <Link
              to="/pembeli/katalog"
              className="inline-flex items-center justify-center rounded-[8px] bg-[#AE2D3F] hover:bg-[#932333] h-[40px] px-6 text-[12px] font-semibold tracking-[0.1px] text-white transition-colors"
            >
              Kembali ke Katalog
            </Link>
          </div>
        </section>
      ) : (
        <>
          {/* ==================== TAMPILAN MOBILE (< md) — Figma 2157:155 ==================== */}
          <div className="md:hidden space-y-[14px]">
            <section
              aria-label="Daftar item keranjang mobile"
              className="space-y-[14px]"
            >
              {cartItems.map((item) => {
                const displayTitle = formatCatalogDisplayTitle(item)
                const mobileTitle = formatMobileCatalogTitle(item)
                const latest = catalogById.get(
                  item.product_id || item.catalog_key
                )
                const availStock = Number(
                  latest?.available_stock_kg ?? item.available_kg ?? 0
                )
                const minCartQty = getCartItemMinQty(availStock)
                const shelfLifeHours =
                  latest?.min_remaining_shelf_life_hours ??
                  item.min_remaining_shelf_life_hours
                const isFlashSale =
                  (item.category || '').toUpperCase() === 'FLASH_SALE'
                const isChecked = isItemSelected(item.catalog_key)
                const isOverStock = Number(item.qty_kg) > availStock
                const rowSubtotal = roundHalfUp(
                  Number(item.qty_kg) * Number(item.price_per_kg)
                )
                const productImage = getCatalogProductImage(item)

                return (
                  <article
                    key={`mobile-${item.catalog_key}`}
                    className={[
                      'rounded-[12px] border bg-white p-3 flex flex-col gap-2.5 transition-colors',
                      isChecked && isOverStock && isFlashSale
                        ? 'border-[#AE2D3F]/50 bg-[#FDF2F4]/40'
                        : 'border-[#D8DCE2]',
                    ].join(' ')}
                  >
                    {/* Baris atas: Checkbox + Thumbnail 72x60 + Info Produk + Pill Kanan Atas */}
                    <div className="flex items-start gap-2.5">
                      <label className="relative inline-flex items-center justify-center shrink-0 pt-0.5 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={() => toggleItemSelected(item.catalog_key)}
                          aria-label={`Pilih ${displayTitle}`}
                          className="sr-only"
                        />
                        <span
                          aria-hidden="true"
                          className={[
                            'inline-flex h-[18px] w-[18px] items-center justify-center rounded-[4px] border transition-colors',
                            isChecked
                              ? 'border-[#AE2D3F] bg-[#AE2D3F] text-white'
                              : 'border-[#DEE0E5] bg-white text-transparent',
                          ].join(' ')}
                        >
                          <Check className="w-3 h-3" strokeWidth={2.75} />
                        </span>
                      </label>

                      <div className="w-[72px] h-[60px] rounded-[8px] overflow-hidden bg-[#E6E9EE] shrink-0">
                        <img
                          src={productImage}
                          alt={displayTitle}
                          className="w-full h-full object-cover"
                        />
                      </div>

                      <div className="flex-1 min-w-0 space-y-0.5">
                        <h2 className="text-[14px] font-semibold leading-snug text-[#141A21]">
                          {mobileTitle}
                        </h2>
                        <p
                          className={[
                            'text-[12px] leading-snug',
                            isFlashSale ? 'text-[#AE2D3F]' : 'text-[#44474B]',
                          ].join(' ')}
                        >
                          {formatMobileCartStockMeta(
                            item,
                            availStock,
                            shelfLifeHours
                          )}
                        </p>
                        <p className="text-[13px] font-semibold leading-snug text-[#141A21] tabular-nums">
                          {formatRupiah(item.price_per_kg)} / kg
                        </p>
                      </div>

                      <span
                        className={[
                          'inline-flex items-center rounded-[4px] px-2 py-[2px] text-[12px] leading-[14px] font-medium tracking-[0.2px] shrink-0',
                          isFlashSale
                            ? 'bg-[#FDECEE] text-[#680018]'
                            : 'bg-[#E4F0F4] text-[#2E4152]',
                        ].join(' ')}
                      >
                        {isFlashSale ? 'Flash sale' : 'Premium'}
                      </span>
                    </div>

                    {isOverStock ? (
                      <p
                        className={[
                          'text-[12px] font-medium leading-snug',
                          isFlashSale ? 'text-[#AE2D3F]' : 'text-[#004E5E]',
                        ].join(' ')}
                      >
                        {isFlashSale
                          ? `Melebihi stok Flash Sale (${formatWeight(
                              availStock
                            )}). Kurangi jumlah agar tidak melampaui stok.`
                          : `Melebihi stok saat ini (${formatWeight(
                              availStock
                            )}) — akan dilanjutkan sebagai Pre-Order.`}
                      </p>
                    ) : null}

                    {/* Baris bawah: Stepper Qty + Subtotal + Tombol Teks Hapus */}
                    <div className="flex items-center justify-between gap-2">
                      <div className="inline-flex items-center gap-1.5 rounded-[8px] border border-[#D8DCE2] bg-[#F5F6F8] px-2 py-1">
                        <button
                          type="button"
                          disabled={Number(item.qty_kg) <= minCartQty}
                          onClick={() => {
                            clearQtyDraft(item.catalog_key)
                            updateQty(
                              item.catalog_key,
                              Math.max(
                                minCartQty,
                                roundKgValue(Number(item.qty_kg) - 1)
                              )
                            )
                          }}
                          aria-label={`Kurangi jumlah ${displayTitle}`}
                          className="inline-flex h-7 w-7 items-center justify-center rounded-md text-[#141A21] hover:bg-white transition-colors disabled:opacity-35 disabled:cursor-not-allowed disabled:hover:bg-transparent"
                        >
                          <Minus className="w-3.5 h-3.5" />
                        </button>

                        <div className="inline-flex items-center justify-center min-w-[52px]">
                          <input
                            type="number"
                            min={minCartQty}
                            step="1"
                            inputMode="decimal"
                            aria-label={`Jumlah kg ${displayTitle}`}
                            value={
                              qtyDraftByKey[item.catalog_key] ?? item.qty_kg
                            }
                            onChange={(e) =>
                              handleQtyInputChange(
                                item,
                                e.target.value,
                                minCartQty
                              )
                            }
                            onBlur={() => handleQtyInputBlur(item, minCartQty)}
                            className="w-10 bg-transparent text-center font-mono text-[13px] font-medium text-[#141A21] focus:outline-none tabular-nums"
                          />
                          <span className="font-mono text-[13px] font-medium text-[#141A21]">
                            kg
                          </span>
                        </div>

                        <button
                          type="button"
                          onClick={() => {
                            clearQtyDraft(item.catalog_key)
                            updateQty(
                              item.catalog_key,
                              roundKgValue(Number(item.qty_kg) + 1)
                            )
                          }}
                          aria-label={`Tambah jumlah ${displayTitle}`}
                          className="inline-flex h-7 w-7 items-center justify-center rounded-md text-[#141A21] hover:bg-white transition-colors"
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      <span className="text-[15px] font-semibold text-[#141A21] tabular-nums">
                        {formatRupiah(rowSubtotal)}
                      </span>

                      <button
                        type="button"
                        onClick={() => {
                          clearQtyDraft(item.catalog_key)
                          removeItem(item.catalog_key)
                        }}
                        aria-label={`Hapus ${displayTitle}`}
                        className="px-1 py-1 text-[13px] font-medium text-[#AE2D3F] hover:underline"
                      >
                        Hapus
                      </button>
                    </div>
                  </article>
                )
              })}
            </section>

            {/* Banner Validasi Error atau Info Pre-Order (Mobile) */}
            {checkoutEvaluation.errorMessage ? (
              <div
                role="alert"
                className="rounded-[8px] border border-[#AE2D3F]/35 bg-[#FDF2F4] px-4 py-3 flex items-start gap-2.5 text-[13px] leading-[19px] text-[#AE2D3F]"
              >
                <AlertCircle
                  aria-hidden="true"
                  className="w-4 h-4 mt-0.5 shrink-0"
                />
                <span className="font-medium">
                  {checkoutEvaluation.errorMessage}
                </span>
              </div>
            ) : checkoutEvaluation.infoMessage ? (
              <div
                role="status"
                className="rounded-[8px] border border-[#B6E3EE] bg-[#E4F0F4] px-4 py-3 flex items-start gap-2.5 text-[13px] leading-[19px] text-[#004E5E]"
              >
                <Info
                  aria-hidden="true"
                  className="w-4 h-4 mt-0.5 shrink-0"
                />
                <span className="font-medium">
                  {checkoutEvaluation.infoMessage}
                </span>
              </div>
            ) : null}

            {/* Kartu Total & Check Out Inline (TIDAK sticky sesuai Figma 2157:227) */}
            <section className="rounded-[12px] border border-[#D8DCE2] bg-white p-4 space-y-2.5">
              <div className="flex items-center justify-between gap-3">
                <span className="text-[13px] font-medium text-[#141A21]">
                  Total ({selectedCartItems.length} item)
                </span>
                <span className="font-display text-[24px] font-semibold leading-none text-[#141A21] tabular-nums">
                  {formatRupiah(selectedGrandTotal)}
                </span>
              </div>

              <button
                type="button"
                disabled={!checkoutEvaluation.canProceed}
                onClick={handleProceedCheckout}
                className="w-full rounded-[8px] bg-[#AE2D3F] hover:bg-[#932333] py-[14px] text-[13px] font-semibold leading-none text-white transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              >
                Check Out
              </button>
            </section>

            {/* Tombol Kembali ke Katalog Penuh (Figma 2157:233) */}
            <Link
              to="/pembeli/katalog"
              className="w-full inline-flex items-center justify-center rounded-[8px] border border-[#D8DCE2] bg-white hover:bg-[#F8FAFC] py-[13px] text-[13px] font-semibold leading-none text-[#141A21] transition-colors"
            >
              Kembali ke Katalog
            </Link>
          </div>

          {/* ==================== TAMPILAN TABLET & DESKTOP (>= md) ==================== */}
          <div className="hidden md:block space-y-5">
            {/* Kartu Utama Daftar Produk Dipilih */}
            <section
              aria-label="Daftar item keranjang"
              className="rounded-[12px] border border-[#D8DCE2] bg-white overflow-hidden"
            >
              {/* Baris Header Kartu */}
              <div className="border-b border-[#D8DCE2] px-5 sm:px-6 py-4 flex items-center justify-between gap-3">
                <h2 className="text-[15px] font-semibold leading-[22px] text-[#141A21]">
                  Daftar Produk Dipilih
                </h2>
                <span className="text-[13px] leading-[19px] text-[#44474B]">
                  {cartItems.length} item di keranjang
                </span>
              </div>

              {/* Daftar Baris Item */}
              <div className="p-4 sm:p-6 space-y-4">
                {cartItems.map((item) => {
                  const displayTitle = formatCatalogDisplayTitle(item)
                  const latest = catalogById.get(
                    item.product_id || item.catalog_key
                  )
                  const availStock = Number(
                    latest?.available_stock_kg ?? item.available_kg ?? 0
                  )
                  const minCartQty = getCartItemMinQty(availStock)
                  const shelfLifeHours =
                    latest?.min_remaining_shelf_life_hours ??
                    item.min_remaining_shelf_life_hours
                  const isFlashSale =
                    (item.category || '').toUpperCase() === 'FLASH_SALE'
                  const isChecked = isItemSelected(item.catalog_key)
                  const isOverStock = Number(item.qty_kg) > availStock
                  const rowSubtotal = roundHalfUp(
                    Number(item.qty_kg) * Number(item.price_per_kg)
                  )
                  const productImage = getCatalogProductImage(item)

                  return (
                    <article
                      key={item.catalog_key}
                      className={[
                        'rounded-[8px] border bg-white p-4 flex flex-col md:flex-row md:items-center md:justify-between md:relative gap-4 md:gap-3 lg:gap-4 transition-colors',
                        isChecked && isOverStock && isFlashSale
                          ? 'border-[#AE2D3F]/50 bg-[#FDF2F4]/40'
                          : 'border-[#D8DCE2]',
                      ].join(' ')}
                    >
                      {/* Kiri: Checkbox + Thumbnail Lokal + Detail Produk */}
                      <div className="flex items-center gap-3.5 sm:gap-4 md:gap-2.5 lg:gap-4 min-w-0 md:flex-1 lg:flex-initial">
                        <label className="relative inline-flex items-center justify-center shrink-0 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={isChecked}
                            onChange={() =>
                              toggleItemSelected(item.catalog_key)
                            }
                            aria-label={`Pilih ${displayTitle}`}
                            className="sr-only"
                          />
                          <span
                            aria-hidden="true"
                            className={[
                              'inline-flex h-[22px] w-[22px] items-center justify-center rounded-[8px] border transition-colors',
                              isChecked
                                ? 'border-[#AE2D3F] bg-[#AE2D3F] text-white'
                                : 'border-[#D8DCE2] bg-white text-transparent',
                            ].join(' ')}
                          >
                            <Check className="w-3.5 h-3.5" strokeWidth={2.75} />
                          </span>
                        </label>

                        <div className="w-[88px] h-[64px] sm:w-[113px] sm:h-[80px] md:w-[80px] md:h-[57px] lg:w-[113px] lg:h-[80px] rounded-[12px] md:rounded-[8px] lg:rounded-[12px] overflow-hidden bg-[#E6E9EE] shrink-0">
                          <img
                            src={productImage}
                            alt={displayTitle}
                            className="w-full h-full object-cover"
                          />
                        </div>

                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="text-[15px] font-semibold leading-[22px] text-[#141A21]">
                              {displayTitle}
                            </h3>
                            <span
                              className={[
                                'md:absolute md:top-4 md:right-4 lg:static inline-flex items-center rounded-[4px] px-2 py-0.5 text-[12px] leading-[14px] font-medium tracking-[0.2px]',
                                isFlashSale
                                  ? 'bg-[#FFEDEC] text-[#680018]'
                                  : 'bg-[#E4F0F4] text-[#2E4152]',
                              ].join(' ')}
                            >
                              {isFlashSale ? 'Flash sale' : 'Premium'}
                            </span>
                          </div>

                          <p
                            className={[
                              'text-[13px] leading-[19px]',
                              isFlashSale ? 'text-[#AE2D3F]' : 'text-[#44474B]',
                            ].join(' ')}
                          >
                            {formatCartStockMeta(
                              item,
                              availStock,
                              shelfLifeHours
                            )}
                          </p>

                          <p className="text-[15px] font-semibold leading-[22px] text-[#141A21] tabular-nums">
                            {formatRupiah(item.price_per_kg)}{' '}
                            <span className="text-[13px] font-normal text-[#44474B]">
                              / kg
                            </span>
                          </p>

                          {isOverStock ? (
                            <p
                              className={[
                                'text-[12px] font-medium leading-snug',
                                isFlashSale
                                  ? 'text-[#AE2D3F]'
                                  : 'text-[#004E5E]',
                              ].join(' ')}
                            >
                              {isFlashSale
                                ? `Melebihi stok Flash Sale (${formatWeight(
                                    availStock
                                  )}). Kurangi jumlah agar tidak melampaui stok.`
                                : `Melebihi stok saat ini (${formatWeight(
                                    availStock
                                  )}) — akan dilanjutkan sebagai Pre-Order.`}
                            </p>
                          ) : null}
                        </div>
                      </div>

                      {/* Kanan: Stepper Jumlah + Subtotal + Tombol Hapus */}
                      <div className="flex items-center justify-between md:justify-end gap-4 sm:gap-6 md:gap-2 lg:gap-6 shrink-0 pl-9 md:pl-0 md:pt-6 lg:pt-0">
                        <div className="inline-flex items-center gap-1.5 md:gap-1 lg:gap-1.5 rounded-[8px] border border-[#D8DCE2] bg-[#EFF1F4] px-2 py-1">
                          <button
                            type="button"
                            disabled={Number(item.qty_kg) <= minCartQty}
                            onClick={() => {
                              clearQtyDraft(item.catalog_key)
                              updateQty(
                                item.catalog_key,
                                Math.max(
                                  minCartQty,
                                  roundKgValue(Number(item.qty_kg) - 1)
                                )
                              )
                            }}
                            aria-label={`Kurangi jumlah ${displayTitle}`}
                            className="inline-flex h-7 w-7 items-center justify-center rounded-full text-[#141A21] hover:bg-white transition-colors disabled:opacity-35 disabled:cursor-not-allowed disabled:hover:bg-transparent"
                          >
                            <Minus className="w-3.5 h-3.5" />
                          </button>

                          <div className="inline-flex items-center justify-center min-w-[54px] md:min-w-[46px] lg:min-w-[54px] px-1 md:px-0 lg:px-1">
                            <input
                              type="number"
                              min={minCartQty}
                              step="1"
                              inputMode="decimal"
                              aria-label={`Jumlah kg ${displayTitle}`}
                              value={
                                qtyDraftByKey[item.catalog_key] ?? item.qty_kg
                              }
                              onChange={(e) =>
                                handleQtyInputChange(
                                  item,
                                  e.target.value,
                                  minCartQty
                                )
                              }
                              onBlur={() =>
                                handleQtyInputBlur(item, minCartQty)
                              }
                              className="w-11 md:w-9 lg:w-11 bg-transparent text-center font-mono text-[13px] font-semibold text-[#141A21] focus:outline-none tabular-nums"
                            />
                            <span className="font-mono text-[13px] font-semibold text-[#141A21]">
                              kg
                            </span>
                          </div>

                          <button
                            type="button"
                            onClick={() => {
                              clearQtyDraft(item.catalog_key)
                              updateQty(
                                item.catalog_key,
                                roundKgValue(Number(item.qty_kg) + 1)
                              )
                            }}
                            aria-label={`Tambah jumlah ${displayTitle}`}
                            className="inline-flex h-7 w-7 items-center justify-center rounded-full text-[#141A21] hover:bg-white transition-colors"
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        <div className="flex items-center gap-4 md:gap-2 lg:gap-4">
                          <span className="min-w-[96px] md:min-w-[88px] lg:min-w-[96px] text-right text-[15px] font-semibold leading-[22px] text-[#141A21] tabular-nums">
                            {formatRupiah(rowSubtotal)}
                          </span>

                          <button
                            type="button"
                            onClick={() => {
                              clearQtyDraft(item.catalog_key)
                              removeItem(item.catalog_key)
                            }}
                            aria-label={`Hapus ${displayTitle}`}
                            className="inline-flex h-8 w-8 items-center justify-center rounded-full text-[#44474B] hover:bg-[#FDF2F4] hover:text-[#AE2D3F] transition-colors"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    </article>
                  )
                })}

                {/* Banner Validasi Error atau Info Pre-Order */}
                {checkoutEvaluation.errorMessage ? (
                  <div
                    role="alert"
                    className="rounded-[8px] border border-[#AE2D3F]/35 bg-[#FDF2F4] px-4 py-3 flex items-start gap-2.5 text-[13px] leading-[19px] text-[#AE2D3F]"
                  >
                    <AlertCircle
                      aria-hidden="true"
                      className="w-4 h-4 mt-0.5 shrink-0"
                    />
                    <span className="font-medium">
                      {checkoutEvaluation.errorMessage}
                    </span>
                  </div>
                ) : checkoutEvaluation.infoMessage ? (
                  <div
                    role="status"
                    className="rounded-[8px] border border-[#B6E3EE] bg-[#E4F0F4] px-4 py-3 flex items-start gap-2.5 text-[13px] leading-[19px] text-[#004E5E]"
                  >
                    <Info
                      aria-hidden="true"
                      className="w-4 h-4 mt-0.5 shrink-0"
                    />
                    <span className="font-medium">
                      {checkoutEvaluation.infoMessage}
                    </span>
                  </div>
                ) : null}
              </div>

              {/* Bottom Summary & Checkout Bar (Desktop >= md) */}
              <div className="flex border-t border-[#D8DCE2] bg-[#EFF1F4]/60 px-6 py-4 flex-wrap items-center justify-between gap-4">
                <label className="inline-flex items-center gap-2 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={isAllSelected}
                    onChange={toggleSelectAll}
                    className="sr-only"
                  />
                  <span
                    aria-hidden="true"
                    className={[
                      'inline-flex h-[20px] w-[20px] items-center justify-center rounded-[8px] border transition-colors',
                      isAllSelected
                        ? 'border-[#AE2D3F] bg-[#AE2D3F] text-white'
                        : 'border-[#D8DCE2] bg-white text-transparent',
                    ].join(' ')}
                  >
                    <Check className="w-3 h-3" strokeWidth={2.75} />
                  </span>
                  <span className="text-[12px] font-medium leading-[16px] tracking-[0.1px] text-[#141A21]">
                    Pilih semua
                  </span>
                </label>

                <div className="flex flex-wrap items-center justify-end gap-6">
                  <div className="flex items-baseline gap-2 whitespace-nowrap">
                    <span className="text-[14px] font-semibold leading-[21px] text-[#44474B]">
                      Total ({selectedCartItems.length} item)
                    </span>
                    <span className="font-display text-[24px] font-semibold leading-[30px] tracking-[-0.25px] text-[#141A21] tabular-nums">
                      {formatRupiah(selectedGrandTotal)}
                    </span>
                  </div>

                  <button
                    type="button"
                    disabled={!checkoutEvaluation.canProceed}
                    onClick={handleProceedCheckout}
                    className="inline-flex items-center justify-center rounded-[8px] bg-[#AE2D3F] hover:bg-[#932333] h-[40px] px-8 text-[12px] font-semibold leading-[16px] tracking-[0.1px] text-white transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    Check Out
                  </button>
                </div>
              </div>
            </section>

            {/* Tombol Kembali ke Katalog (Desktop >= md) */}
            <div className="flex justify-end pt-1">
              <Link
                to="/pembeli/katalog"
                className="inline-flex items-center justify-center rounded-[8px] border border-[#D8DCE2] bg-white hover:bg-[#F8FAFC] h-[40px] px-6 text-[12px] font-semibold leading-[16px] tracking-[0.1px] text-[#141A21] transition-colors"
              >
                Kembali ke Katalog
              </Link>
            </div>
          </div>
        </>
      )}
      </FadeUp>
    </div>
  )
}
