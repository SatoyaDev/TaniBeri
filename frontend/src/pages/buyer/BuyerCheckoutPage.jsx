import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import {
  Calendar,
  Check,
  ChevronLeft,
  ChevronRight,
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
  formatWitaDate,
  roundHalfUp,
  roundWeight,
  validateRecipientPhone,
} from '../../utils/formatters'
import SimulatedPaymentBar from '../../components/buyer/SimulatedPaymentBar'
import {
  DEFAULT_LOCATION_CONTACTS,
  buildPreOrderWhatsAppPreview,
  formatCatalogDisplayTitle,
  formatMobileCatalogTitle,
  formatShortDayMonth,
  formatShortProductLabel,
  inferBuyerType,
  roundKgValue,
} from '../../components/buyer/buyerHelpers'

const BUYER_TYPE_LABELS = {
  DAPUR_MBG: 'Dapur MBG',
  HOTEL_RITEL: 'Hotel / Ritel',
  KAFE_BAKERY: 'Kafe / Bakery',
  LAINNYA: 'Lainnya',
}

const MONTH_NAMES_ID = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
]

const WEEKDAY_HEADERS_ID = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min']

function parseIsoYmd(ymd) {
  if (!ymd || !/^\d{4}-\d{2}-\d{2}$/.test(ymd)) {
    return null
  }
  const [y, m, d] = ymd.split('-').map(Number)
  return { year: y, month: m - 1, day: d }
}

function toIsoYmd(year, monthIndex, day) {
  const pad = (n) => String(n).padStart(2, '0')
  return `${year}-${pad(monthIndex + 1)}-${pad(day)}`
}

/**
 * Thumbnail produk stroberi hangat bergaya Berry Slate untuk baris item checkout & keranjang.
 */
function CheckoutItemThumb({ item }) {
  const isFlash =
    (item?.category || item?.tier || '').toUpperCase() === 'FLASH_SALE'
  return (
    <div
      aria-hidden="true"
      className="w-12 h-12 rounded-xl overflow-hidden border border-[#E8E2DA] bg-gradient-to-br from-[#F4EFEA] to-[#E6DDD3] flex items-center justify-center shrink-0"
    >
      <svg viewBox="0 0 48 48" fill="none" className="w-full h-full">
        <rect x="0" y="31" width="48" height="17" fill="#E6DDD3" />
        {isFlash ? (
          <>
            <ellipse cx="17" cy="23" rx="6" ry="7" fill="#C43447" />
            <ellipse cx="26" cy="20" rx="6.5" ry="7.5" fill="#AE2D3F" />
            <ellipse cx="33" cy="24" rx="5.5" ry="6.5" fill="#C9384B" />
            <path d="M12 28 L36 28 L34 38 L14 38 Z" fill="#C49A6C" />
          </>
        ) : (
          <>
            <ellipse cx="16" cy="20" rx="5.5" ry="6.5" fill="#B5293B" />
            <ellipse cx="24" cy="18" rx="6.5" ry="7.5" fill="#AE2D3F" />
            <ellipse cx="32" cy="20" rx="5.5" ry="6.5" fill="#C83447" />
            <rect x="8" y="25" width="32" height="13" rx="2" fill="#B08968" />
            <line x1="8" y1="31" x2="40" y2="31" stroke="#7A563B" strokeWidth="1" />
          </>
        )}
      </svg>
    </div>
  )
}

/**
 * Date Picker Popover bergaya Berry Slate sesuai desain Figma (tanggal terpilih #004E5E).
 */
function BerrySlateDatePicker({
  id,
  value,
  minDate,
  recommendedMinDate,
  footerHint,
  onChange,
}) {
  const [open, setOpen] = useState(false)
  const containerRef = useRef(null)

  const initialParts = parseIsoYmd(value) ||
    parseIsoYmd(minDate) || { year: 2026, month: 11, day: 23 }
  const [viewYear, setViewYear] = useState(initialParts.year)
  const [viewMonth, setViewMonth] = useState(initialParts.month)

  const handleToggleOpen = () => {
    setOpen((prev) => {
      if (!prev) {
        const nextParts = parseIsoYmd(value) || parseIsoYmd(minDate)
        if (nextParts) {
          setViewYear(nextParts.year)
          setViewMonth(nextParts.month)
        }
      }
      return !prev
    })
  }

  useEffect(() => {
    if (!open) {
      return undefined
    }
    const handleClickOutside = (event) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target)
      ) {
        setOpen(false)
      }
    }
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        setOpen(false)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    window.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('mousedown', handleClickOutside)
      window.removeEventListener('keydown', handleKeyDown)
    }
  }, [open])

  const calendarCells = useMemo(() => {
    const firstDayJs = new Date(Date.UTC(viewYear, viewMonth, 1)).getUTCDay()
    // Konversi Sunday=0..Saturday=6 ke Monday=0..Sunday=6
    const leadingBlanks = (firstDayJs + 6) % 7
    const daysInMonth = new Date(
      Date.UTC(viewYear, viewMonth + 1, 0)
    ).getUTCDate()

    const cells = []
    for (let i = 0; i < leadingBlanks; i += 1) {
      cells.push(null)
    }
    for (let d = 1; d <= daysInMonth; d += 1) {
      cells.push({
        day: d,
        iso: toIsoYmd(viewYear, viewMonth, d),
      })
    }
    return cells
  }, [viewYear, viewMonth])

  const handlePrevMonth = () => {
    if (viewMonth === 0) {
      setViewMonth(11)
      setViewYear((y) => y - 1)
    } else {
      setViewMonth((m) => m - 1)
    }
  }

  const handleNextMonth = () => {
    if (viewMonth === 11) {
      setViewMonth(0)
      setViewYear((y) => y + 1)
    } else {
      setViewMonth((m) => m + 1)
    }
  }

  const formattedDisplay = value ? formatWitaDate(value) : 'Pilih tanggal kirim'

  return (
    <div ref={containerRef} className="relative">
      <button
        id={id}
        type="button"
        onClick={handleToggleOpen}
        aria-expanded={open}
        aria-haspopup="dialog"
        className="w-full h-11 rounded-xl border border-[#D8DCE2] bg-white px-3.5 text-sm text-[#141A21] flex items-center justify-between gap-2 hover:border-[#94A3B8] focus:outline-none focus:border-[#004E5E] transition-colors"
      >
        <span className="font-mono text-[13.5px] tabular-nums">
          {formattedDisplay}
        </span>
        <Calendar className="w-4 h-4 text-[#44474B] shrink-0" />
      </button>

      {open ? (
        <div
          role="dialog"
          aria-label="Pilih tanggal pengiriman"
          className="absolute left-0 sm:left-auto sm:right-0 bottom-full mb-2 z-40 w-[300px] rounded-2xl border border-[#E2E8F0] bg-white p-4 shadow-[0_18px_48px_rgba(15,23,42,0.16)]"
        >
          {/* Header Bulan */}
          <div className="flex items-center justify-between gap-2 mb-3">
            <button
              type="button"
              onClick={handlePrevMonth}
              aria-label="Bulan sebelumnya"
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[#44474B] hover:bg-[#EFF1F4] hover:text-[#141A21] transition-colors"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="text-sm font-bold text-[#141A21]">
              {MONTH_NAMES_ID[viewMonth]} {viewYear}
            </span>
            <button
              type="button"
              onClick={handleNextMonth}
              aria-label="Bulan berikutnya"
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[#44474B] hover:bg-[#EFF1F4] hover:text-[#141A21] transition-colors"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          {/* Nama Hari */}
          <div className="grid grid-cols-7 gap-1 mb-1.5 text-center">
            {WEEKDAY_HEADERS_ID.map((wd) => (
              <span
                key={wd}
                className="text-[11px] font-medium text-[#64748B] py-1"
              >
                {wd}
              </span>
            ))}
          </div>

          {/* Grid Tanggal */}
          <div className="grid grid-cols-7 gap-1 text-center">
            {calendarCells.map((cell, idx) => {
              if (!cell) {
                return <span key={`empty-${idx}`} className="h-8 w-8" />
              }
              const isPast = Boolean(minDate && cell.iso < minDate)
              const isBeforeRecommended = Boolean(
                !isPast && recommendedMinDate && cell.iso < recommendedMinDate
              )
              const isSelected = cell.iso === value

              return (
                <button
                  key={cell.iso}
                  type="button"
                  disabled={isPast}
                  onClick={() => {
                    onChange(cell.iso)
                    setOpen(false)
                  }}
                  className={[
                    'h-8 w-full rounded-lg font-mono text-xs tabular-nums transition-colors flex items-center justify-center',
                    isSelected
                      ? 'bg-[#004E5E] text-white font-semibold shadow-sm'
                      : isPast
                        ? 'text-[#CBD5E1] cursor-not-allowed'
                        : isBeforeRecommended
                          ? 'text-[#94A3B8] hover:bg-[#EFF1F4]'
                          : 'text-[#141A21] font-medium hover:bg-[#E0F4F8] hover:text-[#004E5E]',
                  ].join(' ')}
                >
                  {cell.day}
                </button>
              )
            })}
          </div>

          {/* Footer Hint */}
          {footerHint ? (
            <p className="mt-3 pt-2.5 border-t border-[#F1F5F9] text-center text-[11px] text-[#64748B]">
              {footerHint}
            </p>
          ) : null}
        </div>
      ) : null}
    </div>
  )
}

/**
 * Halaman Checkout Dual-Mode Pembeli (REGULER & PRE_ORDER) bertema Berry Slate.
 */
export default function BuyerCheckoutPage() {
  const [searchParams, setSearchParams] = useSearchParams()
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
    cartItems,
    selectedDeliveryDate,
    setSelectedDeliveryDate,
    addItem,
    updateQty,
    removeItem,
    syncCatalogPricesAndStock,
    clearCart,
  } = useCart()

  const isPreOrder =
    String(searchParams.get('mode') || '').toUpperCase() === 'PRE_ORDER'
  const isMobileCartView =
    String(searchParams.get('view') || '').toLowerCase() === 'cart'
  const cameFromCart =
    String(searchParams.get('from') || '').toLowerCase() === 'cart'

  const [todayStr, setTodayStr] = useState('')
  const [locations, setLocations] = useState([])
  const [catalogProducts, setCatalogProducts] = useState([])
  const [loadingInit, setLoadingInit] = useState(true)
  const [submitting, setSubmitting] = useState(false)

  // State Modal Sukses pasca submit pesanan
  const [successOrderModal, setSuccessOrderModal] = useState(null)
  const redirectTimerRef = useRef(null)

  // Seleksi item & panel editor khusus tampilan mobile
  const [deselectedKeys, setDeselectedKeys] = useState([])
  const [mobilePreOrderEditorOpen, setMobilePreOrderEditorOpen] =
    useState(false)
  const [showWaPreview, setShowWaPreview] = useState(false)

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

  // Pemilih tambah produk khusus mode PRE_ORDER
  const [showAddProductRow, setShowAddProductRow] = useState(false)
  const [preOrderProductId, setPreOrderProductId] = useState('CAT-PREM-A')
  const [preOrderQtyInput, setPreOrderQtyInput] = useState('50')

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

        if (
          !selectedDeliveryDate ||
          (currentToday && selectedDeliveryDate < currentToday)
        ) {
          const defaultDate = simNow ? addDaysWita(simNow, 2) : ''
          if (defaultDate) {
            setSelectedDeliveryDate(defaultDate)
          }
        }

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
    selectedDeliveryDate,
    setSelectedDeliveryDate,
    syncCatalogPricesAndStock,
    handleApiError,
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

  const catalogById = useMemo(() => {
    const map = new Map()
    catalogProducts.forEach((p) => {
      map.set(p.product_id, p)
    })
    return map
  }, [catalogProducts])

  // Lead time terpanjang dari item aktif untuk petunjuk kalender (BR-17)
  const maxLeadDays = useMemo(() => {
    if (isPreOrder) {
      return 0
    }
    return cartItems.reduce((maxDays, item) => {
      const latest = catalogById.get(item.product_id || item.catalog_key)
      const lead = Number(
        latest?.min_lead_time_days ??
          ((item.category || '').toUpperCase() === 'PREMIUM' ? 2 : 0)
      )
      return Math.max(maxDays, lead)
    }, 0)
  }, [cartItems, catalogById, isPreOrder])

  const recommendedMinDate = useMemo(() => {
    if (!todayStr || isPreOrder || maxLeadDays <= 0) {
      return todayStr
    }
    return addDaysWita(todayStr, maxLeadDays)
  }, [todayStr, isPreOrder, maxLeadDays])

  const calendarFooterHint = useMemo(() => {
    if (isPreOrder) {
      return 'Tanggal final disepakati saat negosiasi'
    }
    if (maxLeadDays > 0 && recommendedMinDate) {
      return `Paling cepat ${formatShortDayMonth(recommendedMinDate)} (H+${maxLeadDays})`
    }
    return 'Bisa dikirim hari ini (H+0)'
  }, [isPreOrder, maxLeadDays, recommendedMinDate])

  // Produk Premium untuk pengajuan Pre-Order (BR-16)
  const preOrderSelectableProducts = useMemo(
    () =>
      catalogProducts.filter(
        (p) => p.preorder_allowed ?? p.tier === 'PREMIUM'
      ),
    [catalogProducts]
  )

  const itemSubtotals = useMemo(
    () =>
      cartItems.map((item) => ({
        ...item,
        subtotal: roundHalfUp(Number(item.qty_kg) * Number(item.price_per_kg)),
      })),
    [cartItems]
  )

  const grandTotal = useMemo(
    () => itemSubtotals.reduce((sum, item) => sum + item.subtotal, 0),
    [itemSubtotals]
  )

  const whatsappPreviewText = useMemo(
    () =>
      buildPreOrderWhatsAppPreview({
        items: cartItems,
        deliveryDate: selectedDeliveryDate,
        locationName: selectedLocation?.name || '',
        recipientName,
        recipientPhone,
      }),
    [
      cartItems,
      selectedDeliveryDate,
      selectedLocation,
      recipientName,
      recipientPhone,
    ]
  )

  const mobileSelectedItems = useMemo(
    () =>
      cartItems.filter((item) => !deselectedKeys.includes(item.catalog_key)),
    [cartItems, deselectedKeys]
  )

  const mobileSelectedSubtotals = useMemo(
    () =>
      mobileSelectedItems.map((item) => ({
        ...item,
        subtotal: roundHalfUp(Number(item.qty_kg) * Number(item.price_per_kg)),
      })),
    [mobileSelectedItems]
  )

  const mobileSelectedGrandTotal = useMemo(
    () =>
      mobileSelectedSubtotals.reduce((sum, item) => sum + item.subtotal, 0),
    [mobileSelectedSubtotals]
  )

  const mobileSelectedTotalKg = useMemo(
    () =>
      roundKgValue(
        mobileSelectedItems.reduce(
          (sum, item) => sum + Number(item.qty_kg || 0),
          0
        )
      ),
    [mobileSelectedItems]
  )

  const mobileSummaryItemsText = useMemo(() => {
    if (mobileSelectedItems.length === 0) {
      return 'Belum ada item dipilih'
    }
    return mobileSelectedItems
      .map(
        (item) =>
          `${formatWeight(item.qty_kg)} ${formatShortProductLabel(item)}`
      )
      .join(', ')
  }, [mobileSelectedItems])

  const mobileWhatsappPreviewText = useMemo(
    () =>
      buildPreOrderWhatsAppPreview({
        items: mobileSelectedItems,
        deliveryDate: selectedDeliveryDate,
        locationName: selectedLocation?.name || '',
        recipientName,
        recipientPhone,
      }),
    [
      mobileSelectedItems,
      selectedDeliveryDate,
      selectedLocation,
      recipientName,
      recipientPhone,
    ]
  )

  const toggleMobileItemSelection = (catalogKey) => {
    setDeselectedKeys((prev) =>
      prev.includes(catalogKey)
        ? prev.filter((key) => key !== catalogKey)
        : [...prev, catalogKey]
    )
  }

  const handleMobileCheckoutBack = () => {
    if (cameFromCart || (!isPreOrder && cartItems.length > 0)) {
      setSearchParams({ view: 'cart' })
      return
    }
    navigate('/pembeli/katalog')
  }

  const handleToggleMode = (nextMode) => {
    if (nextMode === 'PRE_ORDER') {
      setSearchParams({ mode: 'PRE_ORDER' })
    } else {
      setSearchParams({})
    }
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

  const handleAddPreOrderProduct = () => {
    const prod = catalogById.get(preOrderProductId)
    if (!prod) {
      showToast('Pilih produk Premium yang ingin diajukan.', 'error')
      return
    }
    const qty = roundKgValue(preOrderQtyInput)
    if (qty <= 0) {
      showToast('Masukkan jumlah berat (kg) lebih dari 0.', 'error')
      return
    }
    addItem(prod, qty)
    const addedKey = prod.catalog_key || prod.product_id || prod.category_code
    if (addedKey) {
      setDeselectedKeys((prev) => prev.filter((key) => key !== addedKey))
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

  const handleSubmitOrder = async (
    event,
    itemsToSubmit = cartItems,
    isSubsetSubmit = false
  ) => {
    event.preventDefault()

    if (itemsToSubmit.length === 0) {
      showToast(
        isPreOrder
          ? 'Tambahkan minimal satu produk Premium untuk pengajuan Pre-Order.'
          : 'Keranjang masih kosong. Pilih produk di E-Katalog terlebih dahulu.',
        'error'
      )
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

    // Validasi keselarasan mode Checkout terhadap aturan BR-16 di API
    if (isPreOrder) {
      const hasFlashSale = itemsToSubmit.some(
        (item) => (item.category || '').toUpperCase() === 'FLASH_SALE'
      )
      if (hasFlashSale) {
        showToast(
          'Pre-Order hanya berlaku untuk produk Premium. Hapus item Flash Sale atau pindah ke Checkout Reguler.',
          'error',
          6000
        )
        return
      }

      const exceedsCurrentStock = itemsToSubmit.some((item) => {
        const latestProd = catalogById.get(item.product_id || item.catalog_key)
        const avail = Number(
          latestProd?.available_stock_kg ?? item.available_kg ?? 0
        )
        return Number(item.qty_kg) > avail
      })

      if (!exceedsCurrentStock) {
        showToast(
          'Jumlah pengajuan masih dapat dipenuhi stok katalog saat ini. Naikkan jumlah melebihi stok tersedia untuk mengajukan Pre-Order, atau pindah ke Checkout Reguler.',
          'error',
          6000
        )
        return
      }
    } else {
      const exceedingPremium = itemsToSubmit.find((item) => {
        if ((item.category || '').toUpperCase() !== 'PREMIUM') {
          return false
        }
        const latestProd = catalogById.get(item.product_id || item.catalog_key)
        const avail = Number(
          latestProd?.available_stock_kg ?? item.available_kg ?? 0
        )
        return Number(item.qty_kg) > avail
      })

      if (exceedingPremium) {
        const latestProd = catalogById.get(
          exceedingPremium.product_id || exceedingPremium.catalog_key
        )
        const avail = Number(
          latestProd?.available_stock_kg ?? exceedingPremium.available_kg ?? 0
        )
        showToast(
          `Stok ${formatCatalogDisplayTitle(
            exceedingPremium
          )} saat ini hanya ${formatWeight(
            avail
          )}. Kurangi jumlah atau ajukan lewat mode Pre-Order.`,
          'error',
          6000
        )
        return
      }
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
        items: itemsToSubmit.map((item) => ({
          product_id: item.product_id || item.catalog_key,
          qty_kg: roundWeight(item.qty_kg),
        })),
      }

      const createdOrder = await createOrder(payload)

      setBuyerProfile({
        buyer_name: selectedLocation.name,
        recipient_phone: recipientPhone.trim(),
      })

      if (isPreOrder && createdOrder?.whatsapp_url) {
        window.open(createdOrder.whatsapp_url, '_blank', 'noopener,noreferrer')
      }

      if (isSubsetSubmit && itemsToSubmit.length < cartItems.length) {
        itemsToSubmit.forEach((item) => removeItem(item.catalog_key))
      } else {
        clearCart()
      }
      setDeselectedKeys([])
      await triggerRefresh()

      // Tampilkan modal sukses Berry Slate ~1,4 detik lalu arahkan ke Pesanan Saya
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
    isPreOrder && (cartItems.length === 0 || showAddProductRow)
  const isMobilePreOrderPanelVisible =
    isPreOrder &&
    (mobileSelectedItems.length === 0 || mobilePreOrderEditorOpen)

  const submitButtonLabel = submitting
    ? isPreOrder
      ? 'Mengirim pengajuan...'
      : 'Memproses pesanan...'
    : isPreOrder
      ? 'Kirim Pengajuan'
      : 'Buat Pesanan'

  return (
    <>
      {/* ==================== TAMPILAN MOBILE (< md) ==================== */}
      {isMobileCartView ? (
        /* Layar Fokus Mobile: Keranjang Saya */
        <div className="md:hidden">
          <header className="sticky top-0 z-20 border-b border-[#E2E8F0] bg-white px-4 py-3 flex items-center gap-3">
            <Link
              to="/pembeli/katalog"
              aria-label="Kembali ke E-Katalog"
              className="inline-flex items-center justify-center w-9 h-9 rounded-lg border border-[#E2E8F0] bg-white text-[#141A21] hover:bg-[#EFF1F4] shrink-0"
            >
              <ChevronLeft className="w-4 h-4" />
            </Link>
            <div className="min-w-0 leading-tight">
              <h1 className="font-display text-lg font-bold tracking-tight text-[#141A21] truncate">
                Keranjang Saya
              </h1>
              <p className="font-mono text-xs text-[#64748B] tabular-nums truncate">
                {cartItems.length} item
              </p>
            </div>
          </header>

          {cartItems.length === 0 ? (
            <div className="px-4 py-5">
              <section className="rounded-2xl border border-[#E2E8F0] bg-white p-6 text-center space-y-3">
                <h2 className="text-base font-bold text-[#141A21]">
                  Keranjang masih kosong
                </h2>
                <p className="text-xs leading-relaxed text-[#44474B]">
                  Tambahkan stroberi segar dari E-Katalog untuk mulai memesan
                  atau ajukan Pre-Order untuk jumlah besar.
                </p>
                <div className="pt-1 space-y-2">
                  <Link
                    to="/pembeli/katalog"
                    className="w-full inline-flex items-center justify-center rounded-xl bg-[#AE2D3F] hover:bg-[#932333] py-3 text-sm font-semibold text-white transition-colors"
                  >
                    Kembali ke E-Katalog
                  </Link>
                  <Link
                    to="/pembeli/checkout?mode=PRE_ORDER&from=cart"
                    className="w-full inline-flex items-center justify-center rounded-xl bg-[#004E5E] hover:bg-[#003A46] py-3 text-sm font-semibold text-white transition-colors"
                  >
                    Ajukan Pre-Order
                  </Link>
                </div>
              </section>
            </div>
          ) : (
            <>
              <div className="px-4 py-4 pb-40 space-y-3">
                <div className="space-y-3">
                  {cartItems.map((item) => {
                    const mobileTitle = formatMobileCatalogTitle(item)
                    const latestProd = catalogById.get(
                      item.product_id || item.catalog_key
                    )
                    const availStock = Number(
                      latestProd?.available_stock_kg ?? item.available_kg ?? 0
                    )
                    const isChecked = !deselectedKeys.includes(item.catalog_key)

                    return (
                      <article
                        key={item.catalog_key}
                        className="rounded-2xl border border-[#E2E8F0] bg-white p-4 space-y-3"
                      >
                        <div className="flex items-center gap-3">
                          <label className="relative inline-flex items-center justify-center shrink-0 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={isChecked}
                              onChange={() =>
                                toggleMobileItemSelection(item.catalog_key)
                              }
                              aria-label={`Pilih ${mobileTitle}`}
                              className="sr-only"
                            />
                            <span
                              aria-hidden="true"
                              className={[
                                'inline-flex h-5 w-5 items-center justify-center rounded-md border transition-colors',
                                isChecked
                                  ? 'border-[#004E5E] bg-[#004E5E] text-white'
                                  : 'border-[#CBD5E1] bg-white text-transparent',
                              ].join(' ')}
                            >
                              <Check className="w-3.5 h-3.5 stroke-[2.5]" />
                            </span>
                          </label>

                          <CheckoutItemThumb item={item} />

                          <div className="min-w-0 flex-1">
                            <h2 className="text-sm font-bold text-[#141A21] truncate">
                              {mobileTitle}
                            </h2>
                            <p className="mt-0.5 font-mono text-xs text-[#44474B] tabular-nums truncate">
                              {formatRupiah(item.price_per_kg)} / kg · stok{' '}
                              {formatWeight(availStock)}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center justify-between gap-3">
                          <div className="inline-flex items-center h-10 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-1">
                            <button
                              type="button"
                              onClick={() =>
                                updateQty(
                                  item.catalog_key,
                                  Math.max(0.5, roundKgValue(item.qty_kg - 1))
                                )
                              }
                              aria-label={`Kurangi ${mobileTitle}`}
                              className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-white border border-[#E2E8F0] text-[#141A21]"
                            >
                              <Minus className="w-3.5 h-3.5" />
                            </button>

                            <span className="px-3 font-mono text-sm font-semibold text-[#141A21] tabular-nums whitespace-nowrap">
                              {formatWeight(item.qty_kg)}
                            </span>

                            <button
                              type="button"
                              onClick={() =>
                                updateQty(
                                  item.catalog_key,
                                  roundKgValue(item.qty_kg + 1)
                                )
                              }
                              aria-label={`Tambah ${mobileTitle}`}
                              className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-white border border-[#E2E8F0] text-[#141A21]"
                            >
                              <Plus className="w-3.5 h-3.5" />
                            </button>
                          </div>

                          <button
                            type="button"
                            onClick={() => removeItem(item.catalog_key)}
                            className="rounded-xl border border-[#D8DCE2] bg-white hover:bg-[#FDF2F4] hover:border-[#AE2D3F] hover:text-[#AE2D3F] px-4 h-10 text-xs font-semibold text-[#44474B] transition-colors shrink-0"
                          >
                            Hapus
                          </button>
                        </div>
                      </article>
                    )
                  })}
                </div>

                <SimulatedPaymentBar compact />
              </div>

              <div className="fixed bottom-0 inset-x-0 z-30 border-t border-[#E2E8F0] bg-white px-4 py-3.5 space-y-3 md:hidden">
                <div className="flex items-baseline justify-between gap-3">
                  <span className="text-xs text-[#64748B]">
                    Total ({mobileSelectedItems.length} item dipilih)
                  </span>
                  <span className="font-mono text-xl font-bold tracking-tight text-[#141A21] tabular-nums">
                    {formatRupiah(mobileSelectedGrandTotal)}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() =>
                      setSearchParams({ mode: 'PRE_ORDER', from: 'cart' })
                    }
                    className="rounded-xl bg-[#004E5E] hover:bg-[#003A46] py-3 text-sm font-semibold text-white transition-colors"
                  >
                    Pre-Order
                  </button>
                  <button
                    type="button"
                    disabled={mobileSelectedItems.length === 0}
                    onClick={() => setSearchParams({ from: 'cart' })}
                    className="rounded-xl bg-[#AE2D3F] hover:bg-[#932333] py-3 text-sm font-semibold text-white transition-colors disabled:opacity-50"
                  >
                    Checkout
                  </button>
                </div>
              </div>
            </>
          )}
        </div>
      ) : (
        /* Layar Fokus Mobile: Checkout (Mode REGULER & Mode PRE_ORDER) */
        <form
          onSubmit={(event) =>
            handleSubmitOrder(
              event,
              mobileSelectedItems,
              deselectedKeys.length > 0
            )
          }
          className="md:hidden"
        >
          <header className="sticky top-0 z-20 border-b border-[#E2E8F0] bg-white px-4 py-3 flex items-center gap-3">
            <button
              type="button"
              onClick={handleMobileCheckoutBack}
              aria-label="Kembali"
              className="inline-flex items-center justify-center w-9 h-9 rounded-lg border border-[#E2E8F0] bg-white text-[#141A21] hover:bg-[#EFF1F4] shrink-0"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <div className="min-w-0 leading-tight">
              <h1 className="font-display text-lg font-bold tracking-tight text-[#141A21] truncate">
                {isPreOrder ? 'Ajukan Pre-Order' : 'Checkout Pesanan'}
              </h1>
              <p className="text-xs text-[#64748B] truncate">
                {isPreOrder ? 'Negosiasi via WhatsApp' : 'Pesanan reguler'}
              </p>
            </div>
          </header>

          <div className="px-4 py-4 pb-36 space-y-4">
            {/* Ringkasan Item Mobile */}
            <section
              aria-label="Ringkasan item pesanan"
              className="rounded-2xl border border-[#E2E8F0] bg-white p-4 space-y-3"
            >
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-mono text-sm font-bold text-[#141A21] tabular-nums">
                    {mobileSelectedItems.length} item ·{' '}
                    {formatWeight(mobileSelectedTotalKg)}
                  </p>
                  <p className="mt-0.5 text-xs text-[#64748B] truncate">
                    {mobileSummaryItemsText}
                  </p>
                </div>

                <div className="text-right shrink-0">
                  <p className="text-[11px] text-[#64748B]">
                    {isPreOrder ? 'Perkiraan' : 'Total'}
                  </p>
                  <p className="font-mono text-lg font-bold tracking-tight text-[#141A21] tabular-nums">
                    {formatRupiah(mobileSelectedGrandTotal)}
                  </p>
                </div>
              </div>

              {isPreOrder && mobileSelectedItems.length > 0 ? (
                <div className="border-t border-[#F1F5F9] pt-2.5 flex items-center justify-between gap-2">
                  <span className="text-[11px] text-[#64748B]">
                    {mobileSelectedItems.some(
                      (item) =>
                        (item.category || '').toUpperCase() === 'FLASH_SALE'
                    )
                      ? 'Pre-Order khusus produk Premium.'
                      : 'Perlu ubah jumlah atau tambah item?'}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setMobilePreOrderEditorOpen((prev) => !prev)
                    }
                    className="text-xs font-semibold text-[#004E5E] underline underline-offset-2 shrink-0"
                  >
                    {mobilePreOrderEditorOpen ? 'Selesai' : 'Ubah / + Produk'}
                  </button>
                </div>
              ) : null}

              {isMobilePreOrderPanelVisible ? (
                <div className="border-t border-[#F1F5F9] pt-3 space-y-3">
                  {mobileSelectedItems.length > 0 ? (
                    <div className="space-y-2">
                      {mobileSelectedItems.map((item) => {
                        const mobileTitle = formatMobileCatalogTitle(item)
                        const isFlashSale =
                          (item.category || '').toUpperCase() === 'FLASH_SALE'

                        return (
                          <div
                            key={item.catalog_key}
                            className="rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] p-3 flex items-center justify-between gap-2"
                          >
                            <div className="min-w-0">
                              <p className="text-xs font-bold text-[#141A21] truncate">
                                {mobileTitle}
                              </p>
                              <p
                                className={[
                                  'font-mono text-[11px]',
                                  isFlashSale
                                    ? 'text-[#AE2D3F] font-medium'
                                    : 'text-[#64748B]',
                                ].join(' ')}
                              >
                                {isFlashSale
                                  ? 'Hapus item Flash Sale ini'
                                  : `${formatRupiah(item.price_per_kg)} / kg`}
                              </p>
                            </div>

                            <div className="flex items-center gap-1.5 shrink-0">
                              <div className="inline-flex items-center rounded-lg border border-[#E2E8F0] bg-white h-8 px-0.5">
                                <button
                                  type="button"
                                  onClick={() =>
                                    updateQty(
                                      item.catalog_key,
                                      Math.max(
                                        0.5,
                                        roundKgValue(item.qty_kg - 5)
                                      )
                                    )
                                  }
                                  aria-label={`Kurangi ${mobileTitle}`}
                                  className="inline-flex h-7 w-7 items-center justify-center rounded-md text-[#141A21]"
                                >
                                  <Minus className="w-3 h-3" />
                                </button>
                                <input
                                  type="number"
                                  min="0.01"
                                  step="0.01"
                                  inputMode="decimal"
                                  aria-label={`Jumlah kg ${mobileTitle}`}
                                  value={item.qty_kg}
                                  onChange={(e) => {
                                    const parsed = roundKgValue(e.target.value)
                                    if (parsed > 0) {
                                      updateQty(item.catalog_key, parsed)
                                    }
                                  }}
                                  className="w-11 bg-transparent text-center font-mono text-xs font-semibold text-[#141A21] focus:outline-none"
                                />
                                <button
                                  type="button"
                                  onClick={() =>
                                    updateQty(
                                      item.catalog_key,
                                      roundKgValue(item.qty_kg + 5)
                                    )
                                  }
                                  aria-label={`Tambah ${mobileTitle}`}
                                  className="inline-flex h-7 w-7 items-center justify-center rounded-md text-[#141A21]"
                                >
                                  <Plus className="w-3 h-3" />
                                </button>
                              </div>

                              <button
                                type="button"
                                onClick={() => removeItem(item.catalog_key)}
                                aria-label={`Hapus ${mobileTitle}`}
                                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#E2E8F0] bg-white text-[#64748B] hover:text-[#AE2D3F]"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        )
                      })}
                    </div>
                  ) : null}

                  <div className="rounded-xl border border-dashed border-[#CBD5E1] bg-[#F8FAFC] p-3 space-y-2.5">
                    <p className="text-xs font-semibold text-[#141A21]">
                      + Tambah produk Premium ke pengajuan
                    </p>
                    <div className="space-y-2">
                      <select
                        id="mobile-preorder-product-select"
                        aria-label="Produk Premium"
                        value={preOrderProductId}
                        onChange={(e) => setPreOrderProductId(e.target.value)}
                        className="w-full h-10 rounded-xl border border-[#D8DCE2] bg-white px-3 text-xs text-[#141A21] focus:outline-none focus:border-[#004E5E]"
                      >
                        {preOrderSelectableProducts.map((prod) => (
                          <option key={prod.product_id} value={prod.product_id}>
                            {formatMobileCatalogTitle(prod)} (
                            {formatRupiah(prod.price_per_kg)}/kg · stok{' '}
                            {formatWeight(prod.available_stock_kg)})
                          </option>
                        ))}
                      </select>

                      <div className="grid grid-cols-2 gap-2">
                        <input
                          id="mobile-preorder-qty-input"
                          type="number"
                          min="0.01"
                          step="0.01"
                          inputMode="decimal"
                          aria-label="Jumlah pre-order (kg)"
                          placeholder="Jumlah (kg)"
                          value={preOrderQtyInput}
                          onChange={(e) => setPreOrderQtyInput(e.target.value)}
                          className="w-full h-10 rounded-xl border border-[#D8DCE2] bg-white px-3 font-mono text-xs text-[#141A21] focus:outline-none focus:border-[#004E5E]"
                        />
                        <button
                          type="button"
                          onClick={handleAddPreOrderProduct}
                          className="w-full h-10 rounded-xl bg-[#004E5E] hover:bg-[#003A46] text-xs font-semibold text-white transition-colors"
                        >
                          Tambah
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              ) : null}

              {!isPreOrder && mobileSelectedItems.length === 0 ? (
                <div className="border-t border-[#F1F5F9] pt-3 flex items-center justify-between gap-2">
                  <span className="text-xs text-[#64748B]">
                    Belum ada produk dipilih.
                  </span>
                  <Link
                    to="/pembeli/katalog"
                    className="text-xs font-semibold text-[#004E5E] underline"
                  >
                    Ke E-Katalog
                  </Link>
                </div>
              ) : null}
            </section>

            {/* Form Data Penerima Mobile */}
            <section
              aria-label="Data penerima mobile"
              className="rounded-2xl border border-[#E2E8F0] bg-white p-4 space-y-3.5"
            >
              <h2 className="text-sm font-bold text-[#141A21]">Data penerima</h2>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label
                    htmlFor="mobile-recipient-name"
                    className="block text-xs text-[#44474B]"
                  >
                    Nama penerima
                  </label>
                  <input
                    id="mobile-recipient-name"
                    type="text"
                    required
                    placeholder="Pak Made Santosa"
                    value={recipientName}
                    onChange={(e) => setRecipientName(e.target.value)}
                    className="w-full h-11 rounded-xl border border-[#D8DCE2] bg-white px-3 text-sm text-[#141A21] focus:outline-none focus:border-[#004E5E]"
                  />
                </div>

                <div className="space-y-1">
                  <label
                    htmlFor="mobile-recipient-phone"
                    className="block text-xs text-[#44474B]"
                  >
                    Nomor HP
                  </label>
                  <input
                    id="mobile-recipient-phone"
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
                      'w-full h-11 rounded-xl border bg-white px-3 font-mono text-sm text-[#141A21] focus:outline-none transition-colors',
                      phoneTouched && recipientPhoneError
                        ? 'border-[#AE2D3F] ring-1 ring-[#AE2D3F]/20 focus:border-[#AE2D3F]'
                        : 'border-[#D8DCE2] focus:border-[#004E5E]',
                    ].join(' ')}
                  />
                  {phoneTouched && recipientPhoneError ? (
                    <p
                      role="alert"
                      className="text-[11px] leading-snug text-[#AE2D3F] font-medium"
                    >
                      {recipientPhoneError}
                    </p>
                  ) : null}
                </div>
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="mobile-delivery-location"
                  className="block text-xs text-[#44474B]"
                >
                  Lokasi pengiriman
                </label>
                <select
                  id="mobile-delivery-location"
                  required
                  disabled={loadingInit || locations.length === 0}
                  value={deliveryLocationId}
                  onChange={handleLocationChange}
                  className="w-full h-11 rounded-xl border border-[#D8DCE2] bg-white px-3 text-sm text-[#141A21] focus:outline-none focus:border-[#004E5E] disabled:opacity-50"
                >
                  {locations.map((loc) => (
                    <option key={loc.location_id} value={loc.location_id}>
                      {loc.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="mobile-checkout-delivery-date"
                  className="block text-xs text-[#44474B]"
                >
                  {isPreOrder ? 'Tanggal kirim yang diminta' : 'Tanggal kirim'}
                </label>
                <BerrySlateDatePicker
                  id="mobile-checkout-delivery-date"
                  value={selectedDeliveryDate}
                  minDate={todayStr}
                  recommendedMinDate={recommendedMinDate}
                  footerHint={calendarFooterHint}
                  onChange={setSelectedDeliveryDate}
                />
                <p className="text-xs leading-relaxed text-[#64748B]">
                  {isPreOrder
                    ? 'Jadwal akhir ditentukan setelah negosiasi.'
                    : 'Tanggal mengikuti lead time kategori; tanggal yang terlalu dekat ditolak dengan penjelasan.'}
                </p>
              </div>
            </section>

            <SimulatedPaymentBar compact />

            {isPreOrder ? (
              <section className="rounded-2xl border border-[#E2E8F0] bg-white p-4 space-y-2">
                <h2 className="text-sm font-bold text-[#141A21]">
                  Setelah pengajuan dikirim
                </h2>
                <p className="text-xs leading-relaxed text-[#44474B]">
                  Harga dan jumlah akan dinegosiasikan. Pengelola hub
                  menghubungi Anda lewat WhatsApp; pantau statusnya di Pesanan
                  Saya.
                </p>
                <div className="rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] p-3 text-xs leading-relaxed text-[#44474B]">
                  {mobileWhatsappPreviewText}
                </div>
              </section>
            ) : null}
          </div>

          <div className="fixed bottom-0 inset-x-0 z-30 border-t border-[#E2E8F0] bg-white px-4 py-3.5 md:hidden">
            <button
              type="submit"
              disabled={
                submitting || loadingInit || mobileSelectedItems.length === 0
              }
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#AE2D3F] hover:bg-[#932333] py-3.5 text-sm font-semibold text-white transition-colors disabled:opacity-55 disabled:cursor-not-allowed"
            >
              {submitting ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : null}
              <span>{submitButtonLabel}</span>
            </button>
          </div>
        </form>
      )}

      {/* ==================== TAMPILAN TABLET & DESKTOP (>= md) ==================== */}
      <form
        onSubmit={(event) => handleSubmitOrder(event, cartItems, false)}
        className="hidden md:block space-y-6"
      >
        {/* Header & Breadcrumb */}
        <header className="space-y-1.5">
          <nav
            aria-label="Breadcrumb"
            className="flex items-center gap-1.5 text-xs text-[#64748B]"
          >
            <Link
              to="/pembeli/katalog"
              className="hover:text-[#141A21] hover:underline"
            >
              Keranjang
            </Link>
            <span aria-hidden="true">›</span>
            <span className="text-[#141A21] font-medium">
              {isPreOrder ? 'Checkout' : 'Check Out'}
            </span>
          </nav>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <h1 className="font-display font-bold text-[32px] sm:text-[36px] leading-[1.1] tracking-[-0.015em] text-[#141A21]">
              {isPreOrder
                ? 'Pre-Order: Ajukan ke Pengelola'
                : 'Checkout Pesanan'}
            </h1>

            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() =>
                  handleToggleMode(isPreOrder ? 'REGULER' : 'PRE_ORDER')
                }
                className="text-xs font-medium text-[#004E5E] hover:underline underline-offset-2"
              >
                {isPreOrder ? 'Ubah ke Reguler' : 'Ubah ke Pre-Order'}
              </button>
              <span
                className={[
                  'inline-flex items-center rounded-lg px-2.5 py-1 text-[11px] font-semibold border',
                  isPreOrder
                    ? 'bg-[#E0F4F8] text-[#004E5E] border-[#B6E3EE]'
                    : 'bg-white text-[#44474B] border-[#E2E8F0]',
                ].join(' ')}
              >
                {isPreOrder ? 'Pre-order' : 'Reguler'}
              </span>
            </div>
          </div>
        </header>

        {/* Grid 2 Kolom (7/12 kiri, 5/12 kanan) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Kolom Kiri: Item Pesanan + Data Penerima */}
          <div className="lg:col-span-7 space-y-5">
            {/* Kartu 1: Item pesanan */}
            <section className="rounded-2xl border border-[#E2E8F0] bg-white p-5 sm:p-6 space-y-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-[15px] font-bold text-[#141A21]">
                  Item pesanan
                </h2>
                {isPreOrder && cartItems.length > 0 ? (
                  <button
                    type="button"
                    onClick={() => setShowAddProductRow((prev) => !prev)}
                    className="text-xs font-semibold text-[#004E5E] hover:underline underline-offset-2"
                  >
                    {showAddProductRow
                      ? 'Tutup pemilih produk'
                      : '+ Tambah produk ke pengajuan'}
                  </button>
                ) : null}
              </div>

              {cartItems.length === 0 && !isPreOrder ? (
                <div className="rounded-xl border border-dashed border-[#CBD5E1] bg-[#F8FAFC] p-6 text-center space-y-3">
                  <p className="text-sm text-[#44474B]">
                    Keranjang belanja masih kosong.
                  </p>
                  <Link
                    to="/pembeli/katalog"
                    className="inline-flex items-center justify-center rounded-xl border border-[#D8DCE2] bg-white hover:bg-[#EFF1F4] px-4 py-2 text-xs font-semibold text-[#141A21] transition-colors"
                  >
                    Kembali ke E-Katalog
                  </Link>
                </div>
              ) : (
                <div className="divide-y divide-[#F1F5F9]">
                  {cartItems.map((item) => {
                    const displayTitle = formatCatalogDisplayTitle(item)
                    const latestProd = catalogById.get(
                      item.product_id || item.catalog_key
                    )
                    const availStock = Number(
                      latestProd?.available_stock_kg ?? item.available_kg ?? 0
                    )
                    const isFlashSaleInPreOrder =
                      isPreOrder &&
                      (item.category || '').toUpperCase() === 'FLASH_SALE'

                    return (
                      <div
                        key={item.catalog_key}
                        className="py-3.5 first:pt-0 last:pb-0 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
                      >
                        <div className="flex items-center gap-3.5 min-w-0">
                          <CheckoutItemThumb item={item} />
                          <div className="min-w-0">
                            <p className="text-sm font-bold text-[#141A21] truncate">
                              {displayTitle}
                            </p>
                            <p className="mt-0.5 font-mono text-xs text-[#64748B] tabular-nums">
                              {formatRupiah(item.price_per_kg)} / kg
                              {isPreOrder
                                ? ` · Stok saat ini ${formatWeight(availStock)}`
                                : ''}
                            </p>
                            {isFlashSaleInPreOrder ? (
                              <p className="mt-0.5 text-[11px] font-medium text-[#AE2D3F]">
                                Pre-Order hanya untuk produk Premium; hapus item
                                ini untuk melanjutkan pengajuan.
                              </p>
                            ) : null}
                          </div>
                        </div>

                        <div className="flex items-center justify-end gap-2 shrink-0">
                          <div className="inline-flex items-center rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-1 py-0.5">
                            <button
                              type="button"
                              onClick={() =>
                                updateQty(
                                  item.catalog_key,
                                  Math.max(0.5, roundKgValue(item.qty_kg - 1))
                                )
                              }
                              aria-label={`Kurangi ${displayTitle}`}
                              className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-[#44474B] hover:bg-white hover:text-[#141A21] transition-colors"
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
                                  updateQty(item.catalog_key, parsed)
                                }
                              }}
                              className="w-12 bg-transparent text-center font-mono text-sm font-bold text-[#141A21] focus:outline-none tabular-nums"
                            />
                            <span className="pr-1.5 font-mono text-xs font-semibold text-[#44474B]">
                              kg
                            </span>

                            <button
                              type="button"
                              onClick={() =>
                                updateQty(
                                  item.catalog_key,
                                  roundKgValue(item.qty_kg + 1)
                                )
                              }
                              aria-label={`Tambah ${displayTitle}`}
                              className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-[#44474B] hover:bg-white hover:text-[#141A21] transition-colors"
                            >
                              <Plus className="w-3 h-3" />
                            </button>
                          </div>

                          <button
                            type="button"
                            onClick={() => removeItem(item.catalog_key)}
                            aria-label={`Hapus ${displayTitle}`}
                            className="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-[#E2E8F0] bg-white text-[#64748B] hover:border-[#AE2D3F] hover:bg-[#FDF2F4] hover:text-[#AE2D3F] transition-colors"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    )
                  })}
                </div>
              )}

              {/* Panel Tambah Produk khusus Mode PRE_ORDER */}
              {isAddProductPanelVisible ? (
                <div className="rounded-xl border border-dashed border-[#CBD5E1] bg-[#F8FAFC] p-4 space-y-3">
                  <p className="text-xs font-semibold text-[#141A21]">
                    + Tambah produk ke pengajuan (khusus kategori Premium)
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end">
                    <div className="sm:col-span-6 space-y-1">
                      <label
                        htmlFor="preorder-product-select"
                        className="block text-[11px] font-medium text-[#64748B]"
                      >
                        Produk Premium
                      </label>
                      <select
                        id="preorder-product-select"
                        value={preOrderProductId}
                        onChange={(e) => setPreOrderProductId(e.target.value)}
                        className="w-full h-10 rounded-xl border border-[#D8DCE2] bg-white px-3 text-xs sm:text-sm text-[#141A21] focus:outline-none focus:border-[#004E5E]"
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
                        className="block text-[11px] font-medium text-[#64748B]"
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
                        className="w-full h-10 rounded-xl border border-[#D8DCE2] bg-white px-3 font-mono text-xs sm:text-sm text-[#141A21] focus:outline-none focus:border-[#004E5E]"
                      />
                    </div>

                    <div className="sm:col-span-3">
                      <button
                        type="button"
                        onClick={handleAddPreOrderProduct}
                        className="w-full h-10 rounded-xl bg-[#004E5E] hover:bg-[#003A46] text-xs font-semibold text-white transition-colors"
                      >
                        Tambah
                      </button>
                    </div>
                  </div>
                </div>
              ) : null}
            </section>

            {/* Kartu 2: Data penerima (Grid 2 kolom + Lokasi & Tanggal) */}
            <section className="rounded-2xl border border-[#E2E8F0] bg-white p-5 sm:p-6 space-y-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
              <h2 className="text-[15px] font-bold text-[#141A21]">
                Data penerima
              </h2>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {/* Nama usaha / pembeli */}
                <div className="space-y-1.5">
                  <label
                    htmlFor="buyer-business-name"
                    className="block text-xs font-medium text-[#44474B]"
                  >
                    Nama usaha / pembeli
                  </label>
                  <input
                    id="buyer-business-name"
                    type="text"
                    readOnly
                    value={selectedLocation?.name || ''}
                    placeholder="Pilih lokasi pengiriman"
                    className="w-full h-11 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 text-sm text-[#141A21] focus:outline-none cursor-default"
                  />
                </div>

                {/* Jenis pembeli */}
                <div className="space-y-1.5">
                  <label
                    htmlFor="buyer-business-type"
                    className="block text-xs font-medium text-[#44474B]"
                  >
                    Jenis pembeli
                  </label>
                  <input
                    id="buyer-business-type"
                    type="text"
                    readOnly
                    value={buyerTypeDisplay}
                    className="w-full h-11 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 text-sm text-[#141A21] focus:outline-none cursor-default"
                  />
                </div>

                {/* Nama penerima */}
                <div className="space-y-1.5">
                  <label
                    htmlFor="recipient-name"
                    className="block text-xs font-medium text-[#44474B]"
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
                    className="w-full h-11 rounded-xl border border-[#D8DCE2] bg-white px-3.5 text-sm text-[#141A21] placeholder:text-[#94A3B8] focus:outline-none focus:border-[#004E5E] transition-colors"
                  />
                </div>

                {/* Nomor HP penerima */}
                <div className="space-y-1.5">
                  <label
                    htmlFor="recipient-phone"
                    className="block text-xs font-medium text-[#44474B]"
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
                      'w-full h-11 rounded-xl border bg-white px-3.5 font-mono text-sm text-[#141A21] placeholder:text-[#94A3B8] focus:outline-none transition-colors',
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
                  className="block text-xs font-medium text-[#44474B]"
                >
                  Lokasi pengiriman
                </label>
                <select
                  id="delivery-location"
                  required
                  disabled={loadingInit || locations.length === 0}
                  value={deliveryLocationId}
                  onChange={handleLocationChange}
                  className="w-full h-11 rounded-xl border border-[#D8DCE2] bg-white px-3.5 text-sm text-[#141A21] focus:outline-none focus:border-[#004E5E] disabled:opacity-50 transition-colors"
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
                  className="block text-xs font-medium text-[#44474B]"
                >
                  {isPreOrder ? 'Tanggal kirim yang diminta' : 'Tanggal kirim'}
                </label>
                <BerrySlateDatePicker
                  id="checkout-delivery-date"
                  value={selectedDeliveryDate}
                  minDate={todayStr}
                  recommendedMinDate={recommendedMinDate}
                  footerHint={calendarFooterHint}
                  onChange={setSelectedDeliveryDate}
                />
                <p className="text-xs leading-relaxed text-[#64748B]">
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
            <section className="rounded-2xl border border-[#E2E8F0] bg-white p-5 sm:p-6 space-y-3.5 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
              <h2 className="text-[15px] font-bold text-[#141A21]">
                Ringkasan
              </h2>

              {itemSubtotals.length === 0 ? (
                <div className="flex items-center justify-between text-xs sm:text-sm text-[#64748B]">
                  <span>Belum ada item dipilih</span>
                  <span className="font-mono tabular-nums">Rp0</span>
                </div>
              ) : (
                <div className="space-y-2">
                  {!isPreOrder ? (
                    <p className="text-xs text-[#64748B]">Subtotal</p>
                  ) : null}
                  {itemSubtotals.map((item) => (
                    <div
                      key={item.catalog_key}
                      className="flex items-center justify-between gap-3 text-[13px]"
                    >
                      <span
                        className={
                          isPreOrder
                            ? 'text-[#44474B]'
                            : 'font-medium text-[#141A21]'
                        }
                      >
                        {isPreOrder
                          ? `Subtotal ${formatWeight(item.qty_kg)} ${formatShortProductLabel(item)}`
                          : formatCatalogDisplayTitle(item)}
                      </span>
                      <span className="font-mono font-medium text-[#141A21] tabular-nums shrink-0">
                        {formatRupiah(item.subtotal)}
                      </span>
                    </div>
                  ))}
                </div>
              )}

              {/* Kotak Sorotan Total */}
              <div className="rounded-xl bg-[#F1F5F9] px-4 py-3.5 flex items-center justify-between gap-3">
                <span className="text-sm font-bold text-[#141A21]">
                  {isPreOrder ? 'Perkiraan (belum final)' : 'Total'}
                </span>
                <span className="font-mono text-xl font-bold tracking-tight text-[#141A21] tabular-nums">
                  {formatRupiah(grandTotal)}
                </span>
              </div>
            </section>

            {/* Kartu Pembayaran Disimulasikan */}
            <SimulatedPaymentBar />

            {/* Khusus PRE_ORDER: Kartu Info Setelah Pengajuan Dikirim */}
            {isPreOrder ? (
              <section className="rounded-2xl border border-[#E2E8F0] bg-white p-5 space-y-2.5 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
                <h2 className="text-[15px] font-bold text-[#141A21]">
                  Setelah pengajuan dikirim
                </h2>
                <p className="text-xs sm:text-[13px] leading-relaxed text-[#44474B]">
                  Harga dan jumlah akan dinegosiasikan. Pengelola hub
                  menghubungi Anda lewat WhatsApp; pantau statusnya di Pesanan
                  Saya.
                </p>

                <div className="pt-1">
                  <button
                    type="button"
                    onClick={() => setShowWaPreview((prev) => !prev)}
                    className="text-xs font-semibold text-[#004E5E] hover:underline underline-offset-2"
                  >
                    {showWaPreview
                      ? 'Sembunyikan pratinjau pesan WhatsApp'
                      : 'Lihat pratinjau pesan WhatsApp'}
                  </button>
                  {showWaPreview ? (
                    <div className="mt-2 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3 text-xs leading-relaxed text-[#44474B]">
                      {whatsappPreviewText}
                    </div>
                  ) : null}
                </div>
              </section>
            ) : null}

            {/* Baris Tombol Aksi Kanan Bawah */}
            <div className="flex items-center justify-end gap-3 pt-1">
              <Link
                to="/pembeli/katalog"
                className="inline-flex items-center justify-center rounded-xl border border-[#D8DCE2] bg-white hover:bg-[#F8FAFC] px-5 py-2.5 text-[13px] font-semibold text-[#141A21] transition-colors"
              >
                Kembali ke Katalog
              </Link>

              <button
                type="submit"
                disabled={submitting || loadingInit || cartItems.length === 0}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#AE2D3F] hover:bg-[#932333] px-6 py-2.5 text-[13px] font-semibold text-white transition-colors disabled:opacity-55 disabled:cursor-not-allowed focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#AE2D3F]"
              >
                {submitting ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : null}
                <span>{submitButtonLabel}</span>
              </button>
            </div>
          </div>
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
