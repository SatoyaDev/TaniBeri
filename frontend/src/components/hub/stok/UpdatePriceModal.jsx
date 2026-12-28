import { useEffect, useState } from 'react'
import { AlertTriangle } from 'lucide-react'
import { updateBatchPrice } from '../../../services/api'
import {
  formatRupiah,
  getUpdatePriceDisabledReason,
} from '../../../utils/formatters'
import Button from '../../ui/Button'

function parseRupiahDigits(raw) {
  const digits = String(raw ?? '').replace(/\D/g, '')
  if (!digits) {
    return null
  }
  const num = Number(digits)
  return Number.isSafeInteger(num) ? num : null
}

function formatDigits(raw) {
  const num = parseRupiahDigits(raw)
  if (num === null) {
    return ''
  }
  return num.toLocaleString('id-ID')
}

function getCategorySubtitle(batch) {
  if (batch.category === 'FLASH_SALE') {
    return `Flash Sale ${batch.grade}`
  }
  if (batch.category === 'PREMIUM') {
    return `Premium ${batch.grade}`
  }
  return `Grade ${batch.grade}`
}

/**
 * Modal Ubah Harga bertema Berry Slate (BR-01 & BR-21):
 * - Harga jual baru tidak boleh di bawah harga dasar petani (floor).
 * - Wajib konfirmasi petani (`farmer_price_confirmed: true`).
 */
export default function UpdatePriceModal({
  batch,
  onClose,
  onSaved,
  showToast,
  handleApiError,
}) {
  const [priceDigits, setPriceDigits] = useState(
    String(batch?.recommended_price_per_kg ?? '')
  )
  const [confirmed, setConfirmed] = useState(false)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    const onKeyDown = (event) => {
      if (event.key === 'Escape' && !saving) {
        onClose()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [onClose, saving])

  if (!batch) {
    return null
  }

  const disabledReason = getUpdatePriceDisabledReason(batch)
  const isPriceUpdateAllowed = disabledReason === null
  const parsedPrice = parseRupiahDigits(priceDigits)
  const isBelowFloor =
    parsedPrice !== null && parsedPrice < Number(batch.floor_price_per_kg || 0)

  const handleSubmit = async (event) => {
    event.preventDefault()

    if (!isPriceUpdateAllowed) {
      showToast(disabledReason, 'error')
      return
    }
    if (!parsedPrice || parsedPrice <= 0) {
      showToast(
        'Harga jual baru per kg harus berupa angka bulat positif.',
        'error'
      )
      return
    }
    if (isBelowFloor) {
      showToast(
        `Harga jual tidak boleh di bawah harga dasar petani (${formatRupiah(batch.floor_price_per_kg)}).`,
        'error'
      )
      return
    }
    if (!confirmed) {
      showToast('Perubahan harga belum dikonfirmasi petani.', 'error')
      return
    }

    setSaving(true)
    try {
      await updateBatchPrice(batch.batch_id, {
        price_per_kg: parsedPrice,
        farmer_price_confirmed: true,
      })
      await onSaved()
      showToast(
        `Harga jual ${batch.batch_id} diperbarui menjadi ${formatRupiah(parsedPrice)}/kg.`,
        'success'
      )
      onClose()
    } catch (error) {
      handleApiError(error)
    } finally {
      setSaving(false)
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#141A21]/50 p-4 overflow-y-auto"
      onClick={() => {
        if (!saving) {
          onClose()
        }
      }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="update-price-modal-title"
    >
      <div
        className="max-w-[540px] w-full bg-white rounded-2xl p-5 sm:p-7 shadow-2xl space-y-5 my-auto"
        onClick={(event) => event.stopPropagation()}
      >
        {/* Header */}
        <header>
          <h2
            id="update-price-modal-title"
            className="font-display font-semibold text-[24px] md:text-[26px] leading-tight tracking-[-0.01em] text-[#141A21]"
          >
            Ubah Harga
          </h2>
          <p className="mt-1 font-mono text-[12px] leading-relaxed md:leading-normal text-[#44474B]">
            <span className="block md:inline">{batch.batch_id}</span>
            <span className="hidden md:inline"> · </span>
            <span className="block md:inline">{batch.farmer_name}</span>
            <span className="hidden md:inline"> · </span>
            <span className="block md:inline">
              {getCategorySubtitle(batch)}
            </span>
          </p>
        </header>

        {/* Form */}
        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Input read-only Harga saat ini / kg */}
          <div className="space-y-1.5">
            <label
              htmlFor="current-price-per-kg"
              className="block text-[12px] font-medium text-[#44474B]"
            >
              Harga saat ini / kg
            </label>
            <input
              id="current-price-per-kg"
              type="text"
              readOnly
              value={formatRupiah(batch.recommended_price_per_kg)}
              className="w-full h-[42px] rounded-lg border border-[#D8DCE2] bg-[#EFF1F4] md:bg-white px-3.5 text-[13.5px] font-mono text-[#141A21] focus:outline-none"
            />
          </div>

          {/* Input Harga baru / kg */}
          <div className="space-y-1.5">
            <label
              htmlFor="new-price-per-kg"
              className="block text-[12px] font-medium text-[#44474B]"
            >
              Harga baru / kg
            </label>
            <div
              className={[
                'flex items-center h-[42px] rounded-lg border bg-[#EFF1F4] md:bg-white px-3.5 focus-within:border-[#004E5E] transition-colors',
                isBelowFloor ? 'border-[#AE2D3F]' : 'border-[#D8DCE2]',
              ].join(' ')}
            >
              <span className="font-mono text-[13.5px] font-medium text-[#141A21] select-none">
                Rp
              </span>
              <input
                id="new-price-per-kg"
                type="text"
                inputMode="numeric"
                value={formatDigits(priceDigits)}
                disabled={saving}
                onChange={(event) =>
                  setPriceDigits(event.target.value.replace(/\D/g, ''))
                }
                className="w-full bg-transparent font-mono text-[13.5px] text-[#141A21] focus:outline-none"
              />
            </div>
          </div>

          {/* Kotak peringatan amber (berubah merah lembut jika < harga dasar) */}
          <div
            role="note"
            className={[
              'rounded-lg border px-4 py-3 flex items-center gap-2.5 text-[13px] font-medium',
              isBelowFloor
                ? 'bg-[#FDEAE9] border-[#AE2D3F]/40 text-[#AE2D3F]'
                : 'bg-[#FEF3C7] border-[#E0C68C] text-[#78350F]',
            ].join(' ')}
          >
            <AlertTriangle
              aria-hidden="true"
              className={[
                'w-4 h-4 shrink-0',
                isBelowFloor ? 'text-[#AE2D3F]' : 'text-[#B45309]',
              ].join(' ')}
            />
            <span>
              Harga tidak boleh di bawah harga dasar{' '}
              {formatRupiah(batch.floor_price_per_kg)}.
            </span>
          </div>

          {/* Checkbox Konfirmasi Petani (BR-21) dengan aksen #AE2D3F */}
          <label className="flex items-center gap-2.5 cursor-pointer select-none pt-0.5">
            <input
              type="checkbox"
              checked={confirmed}
              disabled={saving}
              onChange={(event) => setConfirmed(event.target.checked)}
              className="h-4 w-4 rounded border border-[#D8DCE2] accent-[#AE2D3F] cursor-pointer"
            />
            <span className="text-[13px] font-medium text-[#141A21]">
              Petani sudah menyetujui harga baru
            </span>
          </label>

          {!isPriceUpdateAllowed ? (
            <p className="text-xs font-medium text-[#AE2D3F]">
              Harga tidak dapat diubah: {disabledReason}
            </p>
          ) : null}

          {/* Tombol kanan bawah: 2 kolom sejajar di mobile, rata kanan di >= md */}
          <div className="pt-2 grid grid-cols-2 gap-2.5 w-full md:flex md:w-auto md:items-center md:justify-end">
            <Button
              variant="secondary"
              disabled={saving}
              onClick={onClose}
              className="w-full md:w-auto rounded-lg px-5 py-2.5 text-[13px] font-medium"
            >
              Batal
            </Button>
            <Button
              type="submit"
              variant="primary"
              loading={saving}
              disabled={
                saving ||
                !isPriceUpdateAllowed ||
                !confirmed ||
                isBelowFloor ||
                !parsedPrice
              }
              className="w-full md:w-auto rounded-lg px-5 py-2.5 text-[13px] font-medium"
            >
              Simpan Harga
            </Button>
          </div>
        </form>
      </div>
    </div>
  )
}
