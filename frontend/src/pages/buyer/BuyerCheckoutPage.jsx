import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import {
  AlertCircle,
  Check,
  ChevronLeft,
  Loader2,
  Minus,
  Plus,
  Trash2,
} from 'lucide-react'
import { useAppData } from '../../context/AppDataContext'
import { useCart } from '../../context/CartContext'
import {
  createOrder,
  getCatalog,
  getDeliveryLocations,
  getEnvironment,
} from '../../services/api'
import {
  addDaysWita,
  formatRupiah,
  formatWeight,
  roundHalfUp,
  roundWeight,
  validateRecipientPhone,
} from '../../utils/formatters'
import SimulatedPaymentBar from '../../components/buyer/SimulatedPaymentBar'
import BerrySlateDatePicker from '../../components/ui/BerrySlateDatePicker'
import {
  DEFAULT_LOCATION_CONTACTS,
  formatCatalogDisplayTitle,
  formatShortDayMonth,
  formatShortProductLabel,
  inferBuyerType,
  roundKgValue,
} from '../../components/buyer/buyerHelpers'
import { getCatalogProductImage } from '../../components/buyer/catalogImages'

const BUYER_TYPE_LABELS = {
  DAPUR_MBG: 'Dapur MBG',
  HOTEL_RITEL: 'Hotel / Ritel',
  KAFE_BAKERY: 'Kafe / Bakery',
  LAINNYA: 'Lainnya',
}

/**
 * Menggabungkan item dengan product_id yang sama agar payload POST /api/orders
 * tidak pernah mengirim duplikat product_id (anti-400).
 */
function aggregateOrderItems(items) {
  const byProductId = new Map()
  ;(items || []).forEach((item) => {
    const productId = item?.product_id || item?.catalog_key
    const qty = roundWeight(item?.qty_kg)
    if (!productId || qty <= 0) {
      return
    }
    const prevQty = byProductId.get(productId) || 0
    byProductId.set(productId, roundWeight(prevQty + qty))
  })
  return Array.from(byProductId.entries()).map(([product_id, qty_kg]) => ({
    product_id,
    qty_kg,
  }))
}

function buildPreOrderItemFromCatalog(product, qtyKg) {
  const productKey = product.product_id || product.catalog_key
  return {
    catalog_key: productKey,
    product_id: productKey,
    category_code: product.category_code || '',
    category: 'PREMIUM',
    grade: product.grade || 'A',
    title: product.title || 'Stroberi Bedugul',
    price_per_kg: Number(product.price_per_kg || 0),
    qty_kg: roundKgValue(qtyKg),
    available_kg: Number(
      product.available_stock_kg ?? product.available_kg ?? 0
    ),
    min_lead_time_days: Number(product.min_lead_time_days ?? 2),
  }
}

/**
 * Halaman Checkout Pembeli (REGULER & PRE_ORDER) bertema Berry Slate.
 * Disinkronkan dengan frame Figma 2036:6784 (Checkout Reguler) & 2036:6906 (Checkout Pre-Order).
 * Tanpa tombol toggle Pre-Order di halaman Checkout; Pre-Order diakses lewat section/tombol
 * di bawah Katalog atau otomatis dari Keranjang Saya saat jumlah Premium melebihi stok.
 */
export default function BuyerCheckoutPage() {
  const [searchParams] = useSearchParams()
  const navigate = useNavigate()
  const {
    buyerProfile,
    setBuyerProfile,
    refreshTrigger,
    triggerRefresh,
    showToast,
    handleApiError,
  } = useAppData()
  const {
    selectedCartItems,
    selectedDeliveryDate,
    setSelectedDeliveryDate,
    addItem,
    updateQty,
    removeItem,
    syncCatalogPricesAndStock,
    clearSelectedItems,
  } = useCart()

  const isPreOrder =
    String(searchParams.get('mode') || '').toUpperCase() === 'PRE_ORDER'
  const isLegacyCartView =
    String(searchParams.get('view') || '').toLowerCase() === 'cart'
  const cameFromCart =
    String(searchParams.get('from') || '').toLowerCase() === 'cart'
  const prefillProductParam = searchParams.get('product') || ''

  // Alihkan tautan lama ?view=cart ke halaman khusus Keranjang Saya
  useEffect(() => {
    if (isLegacyCartView) {
      navigate('/pembeli/keranjang', { replace: true })
    }
  }, [isLegacyCartView, navigate])

  const [todayStr, setTodayStr] = useState('')
  const [locations, setLocations] = useState([])
  const [catalogProducts, setCatalogProducts] = useState([])
  const [loadingInit, setLoadingInit] = useState(true)
  const [submitting, setSubmitting] = useState(false)

  // State khusus item Pre-Order saat dibuka langsung dari tombol Pre-Order di Katalog
  const [preOrderDraftItems, setPreOrderDraftItems] = useState([])
  const preOrderSeededRef = useRef(false)
  const dateManuallyPickedRef = useRef(false)

  // Pemilih tambah produk khusus mode PRE_ORDER
  const [showAddProductRow, setShowAddProductRow] = useState(false)
  const [preOrderProductId, setPreOrderProductId] = useState('CAT-PREM-A')
  const [preOrderQtyInput, setPreOrderQtyInput] = useState('50')

  // State Modal Sukses pasca submit pesanan
  const [successOrderModal, setSuccessOrderModal] = useState(null)
  const redirectTimerRef = useRef(null)

  // Form Data Penerima
  const [deliveryLocationId, setDeliveryLocationId] = useState('')
  const [recipientName, setRecipientName] = useState('')
  const [recipientPhone, setRecipientPhone] = useState(
    buyerProfile?.recipient_phone || ''
  )
  const [phoneTouched, setPhoneTouched] = useState(false)

  const recipientPhoneError = useMemo(
    () => validateRecipientPhone(recipientPhone),
    [recipientPhone]
  )

  useEffect(
    () => () => {
      if (redirectTimerRef.current) {
        clearTimeout(redirectTimerRef.current)
      }
    },
    []
  )

  useEffect(() => {
    let cancelled = false

    async function loadCheckoutDependencies() {
      setLoadingInit(true)
      try {
        const [envData, locData, catData] = await Promise.all([
          getEnvironment(),
          getDeliveryLocations({ location_type: 'PEMBELI' }),
          getCatalog(),
        ])

        if (cancelled) {
          return
        }

        const simNow = envData?.simulated_now
        const currentToday = simNow ? addDaysWita(simNow, 0) : ''
        setTodayStr(currentToday)

        const buyerLocs = Array.isArray(locData) ? locData : []
        setLocations(buyerLocs)

        if (buyerLocs.length > 0) {
          setDeliveryLocationId((prevLocId) => {
            if (prevLocId && buyerLocs.some((l) => l.location_id === prevLocId)) {
              return prevLocId
            }
            const firstLoc = buyerLocs[0]
            const preset = DEFAULT_LOCATION_CONTACTS[firstLoc.location_id]
            setRecipientName((prevName) =>
              prevName ? prevName : preset?.recipient_name || ''
            )
            setRecipientPhone((prevPhone) =>
              prevPhone ? prevPhone : preset?.recipient_phone || ''
            )
            return firstLoc.location_id
          })
        }

        const catalogList = Array.isArray(catData) ? catData : []
        setCatalogProducts(catalogList)
        syncCatalogPricesAndStock(catalogList)

        if (isPreOrder && !cameFromCart && !preOrderSeededRef.current) {
          const premiumList = catalogList.filter(
            (p) => p.preorder_allowed ?? p.tier === 'PREMIUM'
          )
          const preferred =
            premiumList.find((p) => p.product_id === prefillProductParam) ||
            premiumList[0]
          if (preferred) {
            preOrderSeededRef.current = true
            const avail = Number(preferred.available_stock_kg || 0)
            const defaultPreOrderKg = Math.max(50, Math.ceil(avail + 10))
            setPreOrderProductId(preferred.product_id)
            setPreOrderQtyInput(String(defaultPreOrderKg))
            setPreOrderDraftItems([
              buildPreOrderItemFromCatalog(preferred, defaultPreOrderKg),
            ])
          }
        }
      } catch (error) {
        if (!cancelled) {
          handleApiError(error, 'Gagal memuat data checkout.')
        }
      } finally {
        if (!cancelled) {
          setLoadingInit(false)
        }
      }
    }

    loadCheckoutDependencies()
    return () => {
      cancelled = true
    }
  }, [
    refreshTrigger,
    isPreOrder,
    cameFromCart,
    prefillProductParam,
    syncCatalogPricesAndStock,
    handleApiError,
  ])

  const catalogById = useMemo(() => {
    const map = new Map()
    catalogProducts.forEach((p) => {
      map.set(p.product_id, p)
    })
    return map
  }, [catalogProducts])

  // Produk Premium untuk pengajuan Pre-Order (BR-16)
  const preOrderSelectableProducts = useMemo(
    () =>
      catalogProducts.filter(
        (p) => p.preorder_allowed ?? p.tier === 'PREMIUM'
      ),
    [catalogProducts]
  )

  // Saat masuk mode PRE_ORDER langsung dari tombol di bawah Katalog (bukan dari Keranjang),
  // gunakan draft item Pre-Order terpisah agar tidak tercampur Flash Sale di keranjang reguler.
  const useCartBackedItems = !isPreOrder || cameFromCart

  const activeItems = useMemo(
    () => (useCartBackedItems ? selectedCartItems : preOrderDraftItems),
    [useCartBackedItems, selectedCartItems, preOrderDraftItems]
  )

  // Lead time terpanjang dari item aktif untuk kalender & validasi (BR-17)
  const maxLeadDays = useMemo(() => {
    if (isPreOrder) {
      return 0
    }
    return activeItems.reduce((maxDays, item) => {
      const latest = catalogById.get(item.product_id || item.catalog_key)
      const lead = Number(
        latest?.min_lead_time_days ??
          ((item.category || '').toUpperCase() === 'PREMIUM' ? 2 : 0)
      )
      return Math.max(maxDays, lead)
    }, 0)
  }, [activeItems, catalogById, isPreOrder])

  const recommendedMinDate = useMemo(() => {
    if (!todayStr) {
      return ''
    }
    if (isPreOrder) {
      return todayStr
    }
    return addDaysWita(todayStr, maxLeadDays)
  }, [todayStr, isPreOrder, maxLeadDays])

  // Sinkronkan tanggal kirim otomatis terhadap lead time terbesar di keranjang (BR-17)
  useEffect(() => {
    if (!todayStr) {
      return
    }
    if (isPreOrder) {
      if (!selectedDeliveryDate || selectedDeliveryDate < todayStr) {
        setSelectedDeliveryDate(addDaysWita(todayStr, 2))
      }
      return
    }

    const minAllowed = addDaysWita(todayStr, maxLeadDays)
    if (!selectedDeliveryDate || selectedDeliveryDate < minAllowed) {
      setSelectedDeliveryDate(minAllowed)
      return
    }
    // Jika seluruh item adalah Flash Sale (H+0) dan pengguna belum mengubah tanggal di Checkout,
    // arahkan ke H+0 agar dapat dikirim hari ini sesuai BR-17
    if (
      !dateManuallyPickedRef.current &&
      activeItems.length > 0 &&
      maxLeadDays === 0 &&
      selectedDeliveryDate === addDaysWita(todayStr, 2)
    ) {
      setSelectedDeliveryDate(todayStr)
    }
  }, [
    todayStr,
    isPreOrder,
    maxLeadDays,
    activeItems.length,
    selectedDeliveryDate,
    setSelectedDeliveryDate,
  ])

  const selectedLocation = useMemo(
    () =>
      locations.find((loc) => loc.location_id === deliveryLocationId) || null,
    [locations, deliveryLocationId]
  )

  const buyerTypeDisplay = useMemo(() => {
    if (!selectedLocation) {
      return '-'
    }
    const code = inferBuyerType(selectedLocation)
    return BUYER_TYPE_LABELS[code] || 'Lainnya'
  }, [selectedLocation])

  const calendarFooterHint = useMemo(() => {
    if (isPreOrder) {
      return 'Tanggal final disepakati saat negosiasi'
    }
    if (maxLeadDays > 0 && recommendedMinDate) {
      return `Paling cepat ${formatShortDayMonth(recommendedMinDate)} (H+${maxLeadDays})`
    }
    return 'Bisa dikirim hari ini (H+0)'
  }, [isPreOrder, maxLeadDays, recommendedMinDate])

  const itemSubtotals = useMemo(
    () =>
      activeItems.map((item) => ({
        ...item,
        subtotal: roundHalfUp(Number(item.qty_kg) * Number(item.price_per_kg)),
      })),
    [activeItems]
  )

  const grandTotal = useMemo(
    () => itemSubtotals.reduce((sum, item) => sum + item.subtotal, 0),
    [itemSubtotals]
  )

  // Validasi real-time untuk ditampilkan di UI sebelum submit (anti-400)
  const checkoutValidationError = useMemo(() => {
    if (activeItems.length === 0) {
      return null
    }
    if (isPreOrder) {
      const hasFlashSale = activeItems.some(
        (item) => (item.category || '').toUpperCase() === 'FLASH_SALE'
      )
      if (hasFlashSale) {
        return 'Pre-Order hanya mengizinkan produk Premium. Hapus item Flash Sale dari daftar pengajuan.'
      }
      const exceedsStock = activeItems.some((item) => {
        const latestProd = catalogById.get(item.product_id || item.catalog_key)
        const avail = Number(
          latestProd?.available_stock_kg ?? item.available_kg ?? 0
        )
        return Number(item.qty_kg) > avail
      })
      if (!exceedsStock && catalogProducts.length > 0) {
        return 'Jumlah pengajuan masih dapat dipenuhi stok katalog saat ini. Naikkan jumlah melebihi stok tersedia untuk mengajukan Pre-Order, atau pesan melalui Keranjang Saya.'
      }
      return null
    }

    const overStockFlash = activeItems.find((item) => {
      if ((item.category || '').toUpperCase() !== 'FLASH_SALE') {
        return false
      }
      const latestProd = catalogById.get(item.product_id || item.catalog_key)
      const avail = Number(
        latestProd?.available_stock_kg ?? item.available_kg ?? 0
      )
      return Number(item.qty_kg) > avail
    })
    if (overStockFlash) {
      const latestProd = catalogById.get(
        overStockFlash.product_id || overStockFlash.catalog_key
      )
      const avail = Number(
        latestProd?.available_stock_kg ?? overStockFlash.available_kg ?? 0
      )
      return `Jumlah ${formatCatalogDisplayTitle(
        overStockFlash
      )} melebihi stok Flash Sale tersedia (${formatWeight(
        avail
      )}). Sesuaikan jumlah di Keranjang Saya.`
    }

    const overStockPremium = activeItems.find((item) => {
      if ((item.category || '').toUpperCase() !== 'PREMIUM') {
        return false
      }
      const latestProd = catalogById.get(item.product_id || item.catalog_key)
      const avail = Number(
        latestProd?.available_stock_kg ?? item.available_kg ?? 0
      )
      return Number(item.qty_kg) > avail
    })
    if (overStockPremium) {
      const latestProd = catalogById.get(
        overStockPremium.product_id || overStockPremium.catalog_key
      )
      const avail = Number(
        latestProd?.available_stock_kg ?? overStockPremium.available_kg ?? 0
      )
      return `Stok ${formatCatalogDisplayTitle(
        overStockPremium
      )} saat ini hanya ${formatWeight(
        avail
      )}. Kembali ke Keranjang Saya untuk menyesuaikan jumlah atau lanjutkan sebagai Pre-Order (khusus Premium).`
    }

    if (
      recommendedMinDate &&
      selectedDeliveryDate &&
      selectedDeliveryDate < recommendedMinDate
    ) {
      return `Tanggal kirim minimal ${formatShortDayMonth(
        recommendedMinDate
      )} (H+${maxLeadDays}) mengikuti lead time terbesar item di keranjang.`
    }

    return null
  }, [
    activeItems,
    isPreOrder,
    catalogById,
    catalogProducts.length,
    recommendedMinDate,
    selectedDeliveryDate,
    maxLeadDays,
  ])

  const handleDateChange = (nextDate) => {
    dateManuallyPickedRef.current = true
    setSelectedDeliveryDate(nextDate)
  }

  const handleLocationChange = (event) => {
    const nextLocId = event.target.value
    const prevPreset = DEFAULT_LOCATION_CONTACTS[deliveryLocationId]
    const nextPreset = DEFAULT_LOCATION_CONTACTS[nextLocId]
    setDeliveryLocationId(nextLocId)

    if (nextPreset) {
      if (
        !recipientName.trim() ||
        recipientName === prevPreset?.recipient_name
      ) {
        setRecipientName(nextPreset.recipient_name)
      }
      if (
        !recipientPhone.trim() ||
        recipientPhone === prevPreset?.recipient_phone
      ) {
        setRecipientPhone(nextPreset.recipient_phone)
      }
    }
  }

  const handleUpdatePreOrderItemQty = (catalogKey, nextQty) => {
    const validQty = roundKgValue(nextQty)
    if (validQty <= 0) {
      return
    }
    if (useCartBackedItems) {
      updateQty(catalogKey, validQty)
      return
    }
    setPreOrderDraftItems((prev) =>
      prev.map((item) =>
        item.catalog_key === catalogKey ? { ...item, qty_kg: validQty } : item
      )
    )
  }

  const handleRemovePreOrderItem = (catalogKey) => {
    if (useCartBackedItems) {
      removeItem(catalogKey)
      return
    }
    setPreOrderDraftItems((prev) =>
      prev.filter((item) => item.catalog_key !== catalogKey)
    )
  }

  const handleAddPreOrderProduct = () => {
    const prod = catalogById.get(preOrderProductId)
    if (!prod || (prod.tier || '').toUpperCase() !== 'PREMIUM') {
      showToast('Pilih produk Premium yang ingin diajukan.', 'error')
      return
    }
    const qty = roundKgValue(preOrderQtyInput)
    if (qty <= 0) {
      showToast('Masukkan jumlah berat (kg) lebih dari 0.', 'error')
      return
    }

    if (useCartBackedItems) {
      addItem(prod, qty)
    } else {
      setPreOrderDraftItems((prev) => {
        const existingIndex = prev.findIndex(
          (item) => (item.product_id || item.catalog_key) === prod.product_id
        )
        if (existingIndex >= 0) {
          return prev.map((item, idx) =>
            idx === existingIndex
              ? {
                  ...item,
                  qty_kg: roundKgValue(item.qty_kg + qty),
                }
              : item
          )
        }
        return [...prev, buildPreOrderItemFromCatalog(prod, qty)]
      })
    }

    showToast(
      `${formatWeight(qty)} ${formatCatalogDisplayTitle(
        prod
      )} ditambahkan ke pengajuan Pre-Order.`,
      'success'
    )
  }

  const handleNavigateToOrdersNow = () => {
    if (redirectTimerRef.current) {
      clearTimeout(redirectTimerRef.current)
      redirectTimerRef.current = null
    }
    setSuccessOrderModal(null)
    navigate('/pembeli/pesanan')
  }

  const handleSubmitOrder = async (event) => {
    event.preventDefault()

    if (activeItems.length === 0) {
      showToast(
        isPreOrder
          ? 'Tambahkan minimal satu produk Premium untuk pengajuan Pre-Order.'
          : 'Belum ada item yang dipilih. Buka Keranjang Saya terlebih dahulu.',
        'error'
      )
      return
    }

    if (checkoutValidationError) {
      showToast(checkoutValidationError, 'error', 6500)
      return
    }

    if (!recipientName.trim()) {
      showToast('Nama penerima wajib diisi.', 'error')
      return
    }

    const phoneValidationError = validateRecipientPhone(recipientPhone)
    if (phoneValidationError) {
      setPhoneTouched(true)
      showToast(phoneValidationError, 'error', 6000)
      return
    }

    if (!selectedLocation) {
      showToast('Pilih lokasi pengiriman terlebih dahulu.', 'error')
      return
    }

    if (!selectedDeliveryDate) {
      showToast('Pilih tanggal kirim terlebih dahulu.', 'error')
      return
    }

    const deduplicatedItems = aggregateOrderItems(activeItems)
    if (deduplicatedItems.length === 0) {
      showToast('Tidak ada item valid untuk dikirim.', 'error')
      return
    }

    setSubmitting(true)
    try {
      const payload = {
        buyer_name: selectedLocation.name,
        buyer_type: inferBuyerType(selectedLocation),
        recipient_name: recipientName.trim(),
        recipient_phone: recipientPhone.trim(),
        delivery_location_id: selectedLocation.location_id,
        delivery_date: selectedDeliveryDate,
        items: deduplicatedItems,
      }

      const createdOrder = await createOrder(payload)

      setBuyerProfile({
        buyer_name: selectedLocation.name,
        recipient_phone: recipientPhone.trim(),
      })

      if (useCartBackedItems) {
        clearSelectedItems(activeItems.map((item) => item.catalog_key))
      } else {
        setPreOrderDraftItems([])
      }

      await triggerRefresh()

      setSuccessOrderModal({
        orderId: createdOrder?.order_id || '',
        isPreOrder,
      })
      redirectTimerRef.current = setTimeout(() => {
        setSuccessOrderModal(null)
        navigate('/pembeli/pesanan')
      }, 1400)
    } catch (error) {
      handleApiError(error, 'Gagal memproses pesanan.')
    } finally {
      setSubmitting(false)
    }
  }

  const isAddProductPanelVisible =
    isPreOrder && (activeItems.length === 0 || showAddProductRow)

  const submitButtonLabel = submitting
    ? isPreOrder
      ? 'Mengirim pengajuan...'
      : 'Memproses pesanan...'
    : isPreOrder
      ? 'Kirim Pengajuan'
      : 'Buat Pesanan'

  const handleBackNavigation = () => {
    if (cameFromCart || !isPreOrder) {
      navigate('/pembeli/keranjang')
      return
    }
    navigate('/pembeli/katalog')
  }

  return (
    <>
      <form
        onSubmit={handleSubmitOrder}
        className="space-y-5 pb-28 md:pb-0"
      >
        {/* Header Mobile (< md) */}
        <header className="md:hidden sticky top-0 z-20 border-b border-[#D8DCE2] bg-white px-4 py-3 flex items-center gap-3">
          <button
            type="button"
            onClick={handleBackNavigation}
            aria-label="Kembali"
            className="inline-flex items-center justify-center w-9 h-9 rounded-lg border border-[#D8DCE2] bg-white text-[#141A21] hover:bg-[#EFF1F4] shrink-0"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <div className="min-w-0 leading-tight">
            <h1 className="font-display text-lg font-bold tracking-tight text-[#141A21] truncate">
              {isPreOrder
                ? 'Pre-Order: Ajukan ke Pengelola'
                : 'Checkout Pesanan'}
            </h1>
            <p className="text-xs text-[#64748B] truncate">
              {isPreOrder ? 'Negosiasi via WhatsApp' : 'Pesanan reguler'}
            </p>
          </div>
        </header>

        {/* Header Desktop (>= md) — tanpa tombol toggle Pre-Order */}
        <header className="hidden md:block space-y-1">
          <nav
            aria-label="Breadcrumb"
            className="flex items-center gap-1.5 text-[13px] leading-[19px]"
          >
            <Link
              to="/pembeli/keranjang"
              className={
                isPreOrder
                  ? 'text-[#44474B] hover:text-[#141A21] hover:underline'
                  : 'font-semibold text-[#44474B] hover:text-[#141A21] hover:underline'
              }
            >
              Keranjang
            </Link>
            <span aria-hidden="true" className="text-[#44474B]">
              ›
            </span>
            <span className="font-medium text-[#141A21]">
              {isPreOrder ? 'Checkout' : 'Check Out'}
            </span>
          </nav>

          <h1 className="font-display font-semibold text-[34px] leading-[40px] tracking-[-0.5px] text-[#141A21]">
            {isPreOrder
              ? 'Pre-Order: Ajukan ke Pengelola'
              : 'Checkout Pesanan'}
          </h1>
        </header>

        <div className="px-4 md:px-0 space-y-4">
          {/* Sub-judul Item pesanan di atas grid 2 kolom (sesuai Figma 2036:6784 & 2036:6906) */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-[18px] font-semibold leading-[22px] text-[#141A21]">
              Item pesanan
            </h2>
            {isPreOrder && activeItems.length > 0 ? (
              <button
                type="button"
                onClick={() => setShowAddProductRow((prev) => !prev)}
                className="text-xs font-semibold text-[#004E5E] hover:underline underline-offset-2"
              >
                {showAddProductRow
                  ? 'Tutup pemilih produk'
                  : '+ Tambah produk Premium'}
              </button>
            ) : null}
          </div>

          {checkoutValidationError ? (
            <div
              role="alert"
              className="rounded-[12px] border border-[#AE2D3F]/35 bg-[#FDF2F4] px-4 py-3 flex items-start gap-2.5 text-[13px] leading-[19px] text-[#AE2D3F]"
            >
              <AlertCircle
                aria-hidden="true"
                className="w-4 h-4 mt-0.5 shrink-0"
              />
              <span className="font-medium">{checkoutValidationError}</span>
            </div>
          ) : null}

          {/* Grid 2 Kolom (7/12 kiri, 5/12 kanan) */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Kolom Kiri: Kartu Item Pesanan + Kartu Data Penerima */}
            <div className="lg:col-span-7 space-y-4">
              {activeItems.length === 0 && !isPreOrder ? (
                <section className="rounded-[12px] border border-[#D8DCE2] bg-white p-6 text-center space-y-3">
                  <p className="text-sm text-[#44474B]">
                    Belum ada produk dipilih dari Keranjang Saya.
                  </p>
                  <div className="flex flex-wrap items-center justify-center gap-2.5">
                    <Link
                      to="/pembeli/keranjang"
                      className="inline-flex items-center justify-center rounded-[8px] border border-[#D8DCE2] bg-white hover:bg-[#EFF1F4] h-[38px] px-4 text-xs font-semibold text-[#141A21] transition-colors"
                    >
                      Buka Keranjang Saya
                    </Link>
                    <Link
                      to="/pembeli/katalog"
                      className="inline-flex items-center justify-center rounded-[8px] bg-[#AE2D3F] hover:bg-[#932333] h-[38px] px-4 text-xs font-semibold text-white transition-colors"
                    >
                      Kembali ke E-Katalog
                    </Link>
                  </div>
                </section>
              ) : (
                <div className="space-y-4">
                  {activeItems.map((item) => {
                    const displayTitle = formatCatalogDisplayTitle(item)
                    const productImage = getCatalogProductImage(item)
                    const latestProd = catalogById.get(
                      item.product_id || item.catalog_key
                    )
                    const availStock = Number(
                      latestProd?.available_stock_kg ?? item.available_kg ?? 0
                    )
                    const isFlashInPreOrder =
                      isPreOrder &&
                      (item.category || '').toUpperCase() === 'FLASH_SALE'

                    return (
                      <section
                        key={item.catalog_key}
                        className={[
                          'rounded-[12px] border bg-white p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4',
                          isFlashInPreOrder
                            ? 'border-[#AE2D3F]/45'
                            : 'border-[#D8DCE2]',
                        ].join(' ')}
                      >
                        <div className="flex items-center gap-4 min-w-0">
                          <div className="w-[56px] h-[56px] rounded-[12px] overflow-hidden bg-[#E6E9EE] shrink-0">
                            <img
                              src={productImage}
                              alt={displayTitle}
                              className="w-full h-full object-cover"
                            />
                          </div>

                          <div className="min-w-0 space-y-0.5">
                            <p className="text-[15px] font-semibold leading-[22px] text-[#141A21] truncate">
                              {displayTitle}
                            </p>
                            <p className="text-[13px] leading-[19px] text-[#44474B] tabular-nums">
                              {formatRupiah(item.price_per_kg)} / kg
                              {isPreOrder
                                ? ` · Stok katalog ${formatWeight(availStock)}`
                                : ''}
                            </p>
                            {isFlashInPreOrder ? (
                              <p className="text-[11.5px] font-medium text-[#AE2D3F]">
                                Pre-Order khusus produk Premium; hapus item ini.
                              </p>
                            ) : null}
                          </div>
                        </div>

                        {isPreOrder ? (
                          <div className="flex items-center justify-end gap-2 shrink-0">
                            <div className="inline-flex items-center rounded-[8px] border border-[#D8DCE2] bg-[#EFF1F4] px-1.5 py-1">
                              <button
                                type="button"
                                onClick={() =>
                                  handleUpdatePreOrderItemQty(
                                    item.catalog_key,
                                    Math.max(1, roundKgValue(item.qty_kg - 5))
                                  )
                                }
                                aria-label={`Kurangi ${displayTitle}`}
                                className="inline-flex h-7 w-7 items-center justify-center rounded-full text-[#141A21] hover:bg-white transition-colors"
                              >
                                <Minus className="w-3 h-3" />
                              </button>
                              <input
                                type="number"
                                min="0.01"
                                step="0.01"
                                inputMode="decimal"
                                aria-label={`Jumlah kg ${displayTitle}`}
                                value={item.qty_kg}
                                onChange={(e) => {
                                  const parsed = roundKgValue(e.target.value)
                                  if (parsed > 0) {
                                    handleUpdatePreOrderItemQty(
                                      item.catalog_key,
                                      parsed
                                    )
                                  }
                                }}
                                className="w-12 bg-transparent text-center font-mono text-[14px] font-semibold text-[#141A21] focus:outline-none tabular-nums"
                              />
                              <span className="pr-1 font-mono text-[13px] font-semibold text-[#141A21]">
                                kg
                              </span>
                              <button
                                type="button"
                                onClick={() =>
                                  handleUpdatePreOrderItemQty(
                                    item.catalog_key,
                                    roundKgValue(item.qty_kg + 5)
                                  )
                                }
                                aria-label={`Tambah ${displayTitle}`}
                                className="inline-flex h-7 w-7 items-center justify-center rounded-full text-[#141A21] hover:bg-white transition-colors"
                              >
                                <Plus className="w-3 h-3" />
                              </button>
                            </div>

                            {activeItems.length > 1 || isFlashInPreOrder ? (
                              <button
                                type="button"
                                onClick={() =>
                                  handleRemovePreOrderItem(item.catalog_key)
                                }
                                aria-label={`Hapus ${displayTitle}`}
                                className="inline-flex h-8 w-8 items-center justify-center rounded-full text-[#44474B] hover:bg-[#FDF2F4] hover:text-[#AE2D3F] transition-colors"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            ) : null}
                          </div>
                        ) : (
                          <span className="text-[15px] font-semibold leading-[22px] text-[#141A21] tabular-nums shrink-0 self-end sm:self-center">
                            {formatWeight(item.qty_kg)}
                          </span>
                        )}
                      </section>
                    )
                  })}
                </div>
              )}

              {/* Panel Tambah Produk khusus Mode PRE_ORDER (Multi-Item Premium) */}
              {isAddProductPanelVisible ? (
                <section className="rounded-[12px] border border-dashed border-[#B8C0CC] bg-white p-5 space-y-3">
                  <p className="text-xs font-semibold text-[#141A21]">
                    + Tambah produk ke pengajuan (khusus kategori Premium)
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end">
                    <div className="sm:col-span-6 space-y-1">
                      <label
                        htmlFor="preorder-product-select"
                        className="block text-[11px] font-medium text-[#44474B]"
                      >
                        Produk Premium
                      </label>
                      <select
                        id="preorder-product-select"
                        value={preOrderProductId}
                        onChange={(e) => setPreOrderProductId(e.target.value)}
                        className="w-full h-10 rounded-[8px] border border-[#D8DCE2] bg-white px-3 text-xs sm:text-sm text-[#141A21] focus:outline-none focus:border-[#004E5E]"
                      >
                        {preOrderSelectableProducts.map((prod) => (
                          <option key={prod.product_id} value={prod.product_id}>
                            {formatCatalogDisplayTitle(prod)} (
                            {formatRupiah(prod.price_per_kg)}/kg · stok{' '}
                            {formatWeight(prod.available_stock_kg)})
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="sm:col-span-3 space-y-1">
                      <label
                        htmlFor="preorder-qty-input"
                        className="block text-[11px] font-medium text-[#44474B]"
                      >
                        Jumlah (kg)
                      </label>
                      <input
                        id="preorder-qty-input"
                        type="number"
                        min="0.01"
                        step="0.01"
                        inputMode="decimal"
                        value={preOrderQtyInput}
                        onChange={(e) => setPreOrderQtyInput(e.target.value)}
                        className="w-full h-10 rounded-[8px] border border-[#D8DCE2] bg-white px-3 font-mono text-xs sm:text-sm text-[#141A21] focus:outline-none focus:border-[#004E5E]"
                      />
                    </div>

                    <div className="sm:col-span-3">
                      <button
                        type="button"
                        onClick={handleAddPreOrderProduct}
                        className="w-full h-10 rounded-[8px] bg-[#004E5E] hover:bg-[#003A46] text-xs font-semibold text-white transition-colors"
                      >
                        Tambah
                      </button>
                    </div>
                  </div>
                </section>
              ) : null}

              {/* Kartu Data penerima (Grid 2 kolom + Lokasi & Tanggal) */}
              <section className="rounded-[12px] border border-[#D8DCE2] bg-white p-5 sm:p-6 space-y-4">
                <h2 className="text-[15px] font-semibold leading-[22px] text-[#141A21]">
                  Data penerima
                </h2>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {/* Nama usaha / pembeli */}
                  <div className="space-y-1.5">
                    <label
                      htmlFor="buyer-business-name"
                      className="block text-[12px] font-medium leading-[16px] tracking-[0.1px] text-[#44474B]"
                    >
                      Nama usaha / pembeli
                    </label>
                    <input
                      id="buyer-business-name"
                      type="text"
                      readOnly
                      value={selectedLocation?.name || ''}
                      placeholder="Pilih lokasi pengiriman"
                      className="w-full h-11 rounded-[8px] border border-[#D8DCE2] bg-white px-3.5 text-[14px] text-[#141A21] focus:outline-none cursor-default"
                    />
                  </div>

                  {/* Jenis pembeli */}
                  <div className="space-y-1.5">
                    <label
                      htmlFor="buyer-business-type"
                      className="block text-[12px] font-medium leading-[16px] tracking-[0.1px] text-[#44474B]"
                    >
                      Jenis pembeli
                    </label>
                    <input
                      id="buyer-business-type"
                      type="text"
                      readOnly
                      value={buyerTypeDisplay}
                      className="w-full h-11 rounded-[8px] border border-[#D8DCE2] bg-white px-3.5 text-[14px] text-[#141A21] focus:outline-none cursor-default"
                    />
                  </div>

                  {/* Nama penerima */}
                  <div className="space-y-1.5">
                    <label
                      htmlFor="recipient-name"
                      className="block text-[12px] font-medium leading-[16px] tracking-[0.1px] text-[#44474B]"
                    >
                      Nama penerima
                    </label>
                    <input
                      id="recipient-name"
                      type="text"
                      required
                      placeholder="Pak Made Santosa"
                      value={recipientName}
                      onChange={(e) => setRecipientName(e.target.value)}
                      className="w-full h-11 rounded-[8px] border border-[#D8DCE2] bg-white px-3.5 text-[14px] text-[#141A21] placeholder:text-[#94A3B8] focus:outline-none focus:border-[#004E5E] transition-colors"
                    />
                  </div>

                  {/* Nomor HP penerima */}
                  <div className="space-y-1.5">
                    <label
                      htmlFor="recipient-phone"
                      className="block text-[12px] font-medium leading-[16px] tracking-[0.1px] text-[#44474B]"
                    >
                      Nomor HP penerima
                    </label>
                    <input
                      id="recipient-phone"
                      type="tel"
                      required
                      placeholder="081200000001"
                      value={recipientPhone}
                      aria-invalid={Boolean(phoneTouched && recipientPhoneError)}
                      onChange={(e) => {
                        setPhoneTouched(true)
                        setRecipientPhone(e.target.value)
                      }}
                      onBlur={() => setPhoneTouched(true)}
                      className={[
                        'w-full h-11 rounded-[8px] border bg-white px-3.5 font-mono text-[14px] text-[#141A21] placeholder:text-[#94A3B8] focus:outline-none transition-colors',
                        phoneTouched && recipientPhoneError
                          ? 'border-[#AE2D3F] ring-1 ring-[#AE2D3F]/20 focus:border-[#AE2D3F]'
                          : 'border-[#D8DCE2] focus:border-[#004E5E]',
                      ].join(' ')}
                    />
                    {phoneTouched && recipientPhoneError ? (
                      <p
                        role="alert"
                        className="text-[11.5px] leading-snug text-[#AE2D3F] font-medium"
                      >
                        {recipientPhoneError}
                      </p>
                    ) : null}
                  </div>
                </div>

                {/* Lokasi pengiriman */}
                <div className="space-y-1.5">
                  <label
                    htmlFor="delivery-location"
                    className="block text-[12px] font-medium leading-[16px] tracking-[0.1px] text-[#44474B]"
                  >
                    Lokasi pengiriman
                  </label>
                  <select
                    id="delivery-location"
                    required
                    disabled={loadingInit || locations.length === 0}
                    value={deliveryLocationId}
                    onChange={handleLocationChange}
                    className="w-full h-11 rounded-[8px] border border-[#D8DCE2] bg-white px-3.5 text-[14px] text-[#141A21] focus:outline-none focus:border-[#004E5E] disabled:opacity-50 transition-colors"
                  >
                    {locations.map((loc) => (
                      <option key={loc.location_id} value={loc.location_id}>
                        {loc.name}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Tanggal kirim / Tanggal kirim yang diminta */}
                <div className="space-y-1.5">
                  <label
                    htmlFor="checkout-delivery-date"
                    className="block text-[12px] font-medium leading-[16px] tracking-[0.1px] text-[#44474B]"
                  >
                    {isPreOrder
                      ? 'Tanggal kirim yang diminta'
                      : 'Tanggal kirim'}
                  </label>
                  <BerrySlateDatePicker
                    id="checkout-delivery-date"
                    value={selectedDeliveryDate}
                    minDate={todayStr}
                    recommendedMinDate={recommendedMinDate}
                    footerHint={calendarFooterHint}
                    onChange={handleDateChange}
                  />
                  <p className="text-[13px] leading-[19px] text-[#44474B]">
                    {isPreOrder
                      ? 'Jadwal akhir ditentukan setelah negosiasi.'
                      : 'Tanggal kirim mengikuti lead time kategori produk; tanggal yang terlalu dekat akan ditolak dengan penjelasan.'}
                  </p>
                </div>
              </section>
            </div>

            {/* Kolom Kanan: Ringkasan, Pembayaran Disimulasikan, Info Pre-Order, Aksi */}
            <div className="lg:col-span-5 space-y-4">
              {/* Kartu Ringkasan */}
              <section className="rounded-[12px] border border-[#D8DCE2] bg-white p-5 sm:p-6 space-y-4">
                <h2 className="text-[15px] font-semibold leading-[22px] text-[#141A21]">
                  Ringkasan
                </h2>

                {itemSubtotals.length === 0 ? (
                  <div className="flex items-center justify-between text-[14px] text-[#44474B]">
                    <span>Belum ada item dipilih</span>
                    <span className="tabular-nums">Rp0</span>
                  </div>
                ) : (
                  <div className="space-y-2">
                    {!isPreOrder ? (
                      <p className="text-[14px] leading-[21px] text-[#44474B]">
                        Subtotal
                      </p>
                    ) : null}
                    {itemSubtotals.map((item) => (
                      <div
                        key={item.catalog_key}
                        className="flex items-center justify-between gap-3 text-[14px] leading-[21px]"
                      >
                        <span
                          className={
                            isPreOrder
                              ? 'text-[#44474B]'
                              : 'font-semibold text-[#44474B]'
                          }
                        >
                          {isPreOrder
                            ? `Subtotal ${formatWeight(item.qty_kg)} ${formatShortProductLabel(item)}`
                            : formatCatalogDisplayTitle(item)}
                        </span>
                        <span className="text-[#141A21] tabular-nums shrink-0">
                          {formatRupiah(item.subtotal)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}

                {/* Kotak Sorotan Total */}
                <div className="rounded-[12px] bg-[#EFF1F4] p-4 flex items-center justify-between gap-3">
                  <span className="text-[15px] font-semibold leading-[22px] text-[#141A21]">
                    {isPreOrder ? 'Perkiraan (belum final)' : 'Total'}
                  </span>
                  <span className="font-display text-[24px] font-semibold leading-[30px] tracking-[-0.25px] text-[#141A21] tabular-nums">
                    {formatRupiah(grandTotal)}
                  </span>
                </div>
              </section>

              {/* Kartu Pembayaran Disimulasikan */}
              <SimulatedPaymentBar />

              {/* Khusus PRE_ORDER: Kartu Info Setelah Pengajuan Dikirim */}
              {isPreOrder ? (
                <section className="rounded-[12px] border border-[#D8DCE2] bg-white p-5 sm:p-6 space-y-2">
                  <h2 className="text-[15px] font-semibold leading-[22px] text-[#141A21]">
                    Setelah pengajuan dikirim
                  </h2>
                  <p className="text-[13px] leading-[19px] text-[#44474B]">
                    Harga dan jumlah akan dinegosiasikan. Pengelola hub
                    menghubungi Anda lewat WhatsApp; pantau statusnya di Pesanan
                    Saya.
                  </p>
                </section>
              ) : null}

              {/* Baris Tombol Aksi Kanan Bawah (Desktop >= md) */}
              <div className="hidden md:flex items-center justify-end gap-4 pt-2">
                <Link
                  to="/pembeli/katalog"
                  className="inline-flex items-center justify-center rounded-[8px] border border-[#D8DCE2] bg-white hover:bg-[#F8FAFC] h-[40px] px-6 text-[12px] font-semibold leading-[16px] tracking-[0.1px] text-[#141A21] transition-colors"
                >
                  Kembali ke Katalog
                </Link>

                <button
                  type="submit"
                  disabled={
                    submitting ||
                    loadingInit ||
                    activeItems.length === 0 ||
                    Boolean(checkoutValidationError)
                  }
                  className="inline-flex items-center justify-center gap-2 rounded-[8px] bg-[#AE2D3F] hover:bg-[#932333] h-[40px] px-6 text-[12px] font-semibold leading-[16px] tracking-[0.1px] text-white transition-colors disabled:opacity-55 disabled:cursor-not-allowed focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#AE2D3F]"
                >
                  {submitting ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : null}
                  <span>{submitButtonLabel}</span>
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Sticky Bottom CTA Mobile (< md) */}
        <div className="fixed bottom-0 inset-x-0 z-30 border-t border-[#D8DCE2] bg-white px-4 py-3.5 md:hidden">
          <button
            type="submit"
            disabled={
              submitting ||
              loadingInit ||
              activeItems.length === 0 ||
              Boolean(checkoutValidationError)
            }
            className="w-full inline-flex items-center justify-center gap-2 rounded-[8px] bg-[#AE2D3F] hover:bg-[#932333] py-3 text-sm font-semibold text-white transition-colors disabled:opacity-55 disabled:cursor-not-allowed"
          >
            {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
            <span>{submitButtonLabel}</span>
          </button>
        </div>
      </form>

      {/* Modal Overlay Sukses Bergaya Berry Slate setelah Buat Pesanan / Kirim Pengajuan */}
      {successOrderModal ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="order-success-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F172A]/55 backdrop-blur-[2px] p-4"
        >
          <div className="w-full max-w-sm rounded-2xl border border-[#E2E8F0] bg-white p-7 text-center shadow-2xl">
            <div className="mx-auto inline-flex h-14 w-14 items-center justify-center rounded-full bg-[#E0F4F8] text-[#004E5E] ring-8 ring-[#E0F4F8]/50 animate-pulse">
              <Check className="w-7 h-7" strokeWidth={2.75} />
            </div>

            <h2
              id="order-success-modal-title"
              className="mt-4 font-display text-[26px] font-bold leading-tight text-[#141A21]"
            >
              {successOrderModal.isPreOrder
                ? 'Pengajuan Pre-Order Terkirim!'
                : 'Pesanan Berhasil Dibuat!'}
            </h2>

            {successOrderModal.orderId ? (
              <p className="mt-2 inline-flex items-center rounded-full bg-[#E0F4F8] px-3 py-1 font-mono text-xs font-semibold text-[#004E5E] tabular-nums">
                {successOrderModal.orderId}
              </p>
            ) : null}

            <p className="mt-2.5 text-xs sm:text-[13px] leading-relaxed text-[#44474B]">
              {successOrderModal.isPreOrder
                ? 'Pengelola hub akan segera menghubungi Anda via WhatsApp. Mengalihkan ke Pesanan Saya...'
                : 'Pesanan Anda sedang diproses oleh hub. Mengalihkan ke Pesanan Saya...'}
            </p>

            <button
              type="button"
              onClick={handleNavigateToOrdersNow}
              className="mt-5 w-full inline-flex items-center justify-center rounded-xl bg-[#004E5E] hover:bg-[#003A46] py-2.5 px-4 text-sm font-semibold text-white transition-colors"
            >
              Lihat Pesanan Saya
            </button>
          </div>
        </div>
      ) : null}
    </>
  )
}
