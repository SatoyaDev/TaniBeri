import stroberiPremiumA from '../../assets/catalog/stroberi-premium-a.jpg'
import stroberiPremiumB from '../../assets/catalog/stroberi-premium-b.jpg'
import stroberiFlashA from '../../assets/catalog/stroberi-flash-a.jpg'
import stroberiFlashB from '../../assets/catalog/stroberi-flash-b.jpg'

export const CATALOG_IMAGE_BY_PRODUCT_ID = {
  'CAT-PREM-A': stroberiPremiumA,
  'CAT-PREM-B': stroberiPremiumB,
  'CAT-FLASH-A': stroberiFlashA,
  'CAT-FLASH-B': stroberiFlashB,
}

/**
 * Mengembalikan URL gambar lokal stroberi sesuai product_id / kategori & grade.
 */
export function getCatalogProductImage(productOrItem) {
  const pid = productOrItem?.product_id || productOrItem?.catalog_key
  if (pid && CATALOG_IMAGE_BY_PRODUCT_ID[pid]) {
    return CATALOG_IMAGE_BY_PRODUCT_ID[pid]
  }
  const tier = String(
    productOrItem?.tier || productOrItem?.category || 'PREMIUM'
  ).toUpperCase()
  const grade = String(productOrItem?.grade || 'A').toUpperCase()
  if (tier === 'FLASH_SALE') {
    return grade === 'B' ? stroberiFlashB : stroberiFlashA
  }
  return grade === 'B' ? stroberiPremiumB : stroberiPremiumA
}
