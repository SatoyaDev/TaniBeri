import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
} from 'react'

import { roundWeight } from '../utils/formatters'

const CartContext = createContext(null)

function normalizeKg(value) {
  const num = Number(value)
  if (!Number.isFinite(num) || num <= 0) {
    return 0
  }
  return roundWeight(num)
}

function resolveProductKey(product) {
  return (
    product?.product_id ||
    product?.catalog_key ||
    product?.category_code ||
    ''
  )
}

/**
 * Context keranjang untuk alur 3 langkah Pembeli (E-Katalog -> Keranjang Saya -> Checkout).
 * Menjamin deduplikasi berdasarkan product_id (akumulasi qty_kg) dan menyimpan seleksi item aktif.
 */
export function CartProvider({ children }) {
  const [cartItems, setCartItems] = useState([])
  const [deselectedKeys, setDeselectedKeys] = useState([])
  const [selectedDeliveryDate, setSelectedDeliveryDate] = useState('')

  const addItem = useCallback((product, qtyKg) => {
    const validQty = normalizeKg(qtyKg)
    if (!product || validQty <= 0) {
      return
    }

    const productKey = resolveProductKey(product)
    if (!productKey) {
      return
    }

    setCartItems((prev) => {
      const existingIndex = prev.findIndex(
        (item) => (item.product_id || item.catalog_key) === productKey
      )
      if (existingIndex >= 0) {
        return prev.map((item, idx) =>
          idx === existingIndex
            ? {
                ...item,
                title: product.title || item.title,
                price_per_kg: Number(product.price_per_kg ?? item.price_per_kg),
                available_kg: Number(
                  product.available_stock_kg ??
                    product.available_kg ??
                    item.available_kg
                ),
                min_remaining_shelf_life_hours:
                  product.min_remaining_shelf_life_hours ??
                  item.min_remaining_shelf_life_hours ??
                  null,
                min_lead_time_days:
                  product.min_lead_time_days ??
                  item.min_lead_time_days ??
                  ((item.category || '').toUpperCase() === 'PREMIUM' ? 2 : 0),
                qty_kg: normalizeKg(item.qty_kg + validQty),
              }
            : item
        )
      }

      const category = (
        product.tier ||
        product.category ||
        'PREMIUM'
      ).toUpperCase()

      return [
        ...prev,
        {
          catalog_key: productKey,
          product_id: productKey,
          category_code: product.category_code || '',
          category,
          grade: product.grade || 'A',
          title: product.title || 'Stroberi Bedugul',
          price_per_kg: Number(product.price_per_kg || 0),
          qty_kg: validQty,
          available_kg: Number(
            product.available_stock_kg ?? product.available_kg ?? 0
          ),
          min_remaining_shelf_life_hours:
            product.min_remaining_shelf_life_hours ?? null,
          min_lead_time_days:
            product.min_lead_time_days ?? (category === 'PREMIUM' ? 2 : 0),
        },
      ]
    })

    // Pastikan item yang baru ditambahkan langsung tercentang di Keranjang Saya
    setDeselectedKeys((prev) => prev.filter((key) => key !== productKey))
  }, [])

  const updateQty = useCallback((catalogKey, nextQtyKg) => {
    const validQty = normalizeKg(nextQtyKg)
    if (validQty <= 0) {
      setCartItems((prev) =>
        prev.filter((item) => item.catalog_key !== catalogKey)
      )
      setDeselectedKeys((prev) => prev.filter((key) => key !== catalogKey))
      return
    }

    setCartItems((prev) =>
      prev.map((item) =>
        item.catalog_key === catalogKey ? { ...item, qty_kg: validQty } : item
      )
    )
  }, [])

  const removeItem = useCallback((catalogKey) => {
    setCartItems((prev) =>
      prev.filter((item) => item.catalog_key !== catalogKey)
    )
    setDeselectedKeys((prev) => prev.filter((key) => key !== catalogKey))
  }, [])

  const toggleItemSelected = useCallback((catalogKey) => {
    setDeselectedKeys((prev) =>
      prev.includes(catalogKey)
        ? prev.filter((key) => key !== catalogKey)
        : [...prev, catalogKey]
    )
  }, [])

  const toggleSelectAll = useCallback(() => {
    setDeselectedKeys((prev) => {
      const allKeys = cartItems.map((item) => item.catalog_key)
      const currentlyAllSelected =
        allKeys.length > 0 && allKeys.every((key) => !prev.includes(key))
      return currentlyAllSelected ? allKeys : []
    })
  }, [cartItems])

  const syncCatalogPricesAndStock = useCallback((catalogProducts) => {
    if (!Array.isArray(catalogProducts) || catalogProducts.length === 0) {
      return
    }
    const byId = new Map(catalogProducts.map((p) => [p.product_id, p]))
    setCartItems((prev) => {
      if (prev.length === 0) {
        return prev
      }
      let changed = false
      const updated = prev.map((item) => {
        const latest = byId.get(item.product_id || item.catalog_key)
        if (!latest) {
          return item
        }
        const nextPrice = Number(latest.price_per_kg ?? item.price_per_kg)
        const nextAvail = Number(
          latest.available_stock_kg ?? item.available_kg ?? 0
        )
        const nextShelf =
          latest.min_remaining_shelf_life_hours ??
          item.min_remaining_shelf_life_hours ??
          null
        const nextLead =
          latest.min_lead_time_days ?? item.min_lead_time_days ?? 0
        if (
          nextPrice !== item.price_per_kg ||
          nextAvail !== item.available_kg ||
          nextShelf !== item.min_remaining_shelf_life_hours ||
          nextLead !== item.min_lead_time_days
        ) {
          changed = true
          return {
            ...item,
            price_per_kg: nextPrice,
            available_kg: nextAvail,
            min_remaining_shelf_life_hours: nextShelf,
            min_lead_time_days: nextLead,
          }
        }
        return item
      })
      return changed ? updated : prev
    })
  }, [])

  const clearCart = useCallback((options = {}) => {
    setCartItems([])
    setDeselectedKeys([])
    if (options?.resetDeliveryDate) {
      setSelectedDeliveryDate('')
    }
  }, [])

  const clearSelectedItems = useCallback((submittedKeys = null) => {
    setCartItems((prev) => {
      const keysToRemove = new Set(
        Array.isArray(submittedKeys)
          ? submittedKeys
          : prev
              .filter((item) => !deselectedKeys.includes(item.catalog_key))
              .map((item) => item.catalog_key)
      )
      return prev.filter((item) => !keysToRemove.has(item.catalog_key))
    })
    setDeselectedKeys((prev) =>
      Array.isArray(submittedKeys)
        ? prev.filter((key) => !submittedKeys.includes(key))
        : prev
    )
  }, [deselectedKeys])

  const selectedCartItems = useMemo(
    () =>
      cartItems.filter((item) => !deselectedKeys.includes(item.catalog_key)),
    [cartItems, deselectedKeys]
  )

  const isAllSelected = useMemo(
    () =>
      cartItems.length > 0 && selectedCartItems.length === cartItems.length,
    [cartItems.length, selectedCartItems.length]
  )

  const isItemSelected = useCallback(
    (catalogKey) => !deselectedKeys.includes(catalogKey),
    [deselectedKeys]
  )

  const totalItemCount = cartItems.length

  const value = useMemo(
    () => ({
      cartItems,
      selectedCartItems,
      deselectedKeys,
      isAllSelected,
      isItemSelected,
      selectedDeliveryDate,
      setSelectedDeliveryDate,
      addItem,
      updateQty,
      removeItem,
      toggleItemSelected,
      toggleSelectAll,
      syncCatalogPricesAndStock,
      clearCart,
      clearSelectedItems,
      totalItemCount,
    }),
    [
      cartItems,
      selectedCartItems,
      deselectedKeys,
      isAllSelected,
      isItemSelected,
      selectedDeliveryDate,
      addItem,
      updateQty,
      removeItem,
      toggleItemSelected,
      toggleSelectAll,
      syncCatalogPricesAndStock,
      clearCart,
      clearSelectedItems,
      totalItemCount,
    ]
  )

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>
}

// eslint-disable-next-line react-refresh/only-export-components
export function useCart() {
  const ctx = useContext(CartContext)
  if (!ctx) {
    throw new Error('useCart harus digunakan di dalam CartProvider.')
  }
  return ctx
}
