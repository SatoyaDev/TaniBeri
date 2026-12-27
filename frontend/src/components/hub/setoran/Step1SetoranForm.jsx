import { useState } from 'react'
import { ChevronDown, Plus, X } from 'lucide-react'
import { MATURITY_LABELS } from '../../../utils/formatters'
import Button from '../../ui/Button'

const MATURITY_OPTIONS = [
  { value: 'SANGAT_MATANG', label: MATURITY_LABELS.SANGAT_MATANG },
  { value: 'CUKUP_MATANG', label: MATURITY_LABELS.CUKUP_MATANG },
  { value: 'SIAP_EKSPOR', label: MATURITY_LABELS.SIAP_EKSPOR },
]

/**
 * Input tanggal opsional yang menampilkan teks "Otomatis dari sistem"
 * saat kosong agar tampilan identik dengan desain Berry Slate.
 */
function OptionalExportDateInput({ value, minDate, onChange, rowId }) {
  const [editingDate, setEditingDate] = useState(false)
  const showDateInput = editingDate || Boolean(value)

  if (!showDateInput) {
    return (
      <button
        type="button"
        onClick={() => setEditingDate(true)}
        aria-label={`Tanggal serah ekspor baris ${rowId}`}
        className="w-full h-[40px] flex items-center justify-between gap-2 rounded-lg border border-[#D8DCE2] bg-white px-3 text-left text-[13.5px] text-[#44474B] hover:border-[#B8C0CC] focus:outline-none focus:border-[#004E5E]"
      >
        <span className="truncate">Otomatis dari sistem</span>
        <ChevronDown className="w-3.5 h-3.5 shrink-0 text-[#44474B]" />
      </button>
    )
  }

  return (
    <div className="relative flex items-center">
      <input
        type="date"
        min={minDate || undefined}
        value={value}
        autoFocus={editingDate && !value}
        onBlur={() => {
          if (!value) {
            setEditingDate(false)
          }
        }}
        onChange={(event) => onChange(event.target.value)}
        aria-label={`Tanggal serah ekspor baris ${rowId}`}
        className="w-full h-[40px] rounded-lg border border-[#D8DCE2] bg-white pl-3 pr-8 text-[13.5px] font-mono text-[#141A21] focus:outline-none focus:border-[#004E5E]"
      />
      {value ? (
        <button
          type="button"
          onClick={() => {
            onChange('')
            setEditingDate(false)
          }}
          title="Kembalikan ke otomatis dari sistem"
          aria-label="Hapus tanggal serah ekspor"
          className="absolute right-2 p-0.5 rounded text-[#44474B] hover:text-[#141A21] hover:bg-[#EFF1F4]"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      ) : null}
    </div>
  )
}

/**
 * Langkah 1 Input Setoran: Daftar Setoran (Berry Slate).
 * Kolom: Nama petani, No. WhatsApp petani, Grade, Tingkat kematangan, Jumlah (kg), Tanggal serah ekspor (opsional), Hapus.
 */
export default function Step1SetoranForm({
  rows,
  rowErrors,
  todayWita,
  onUpdateRow,
  onAddRow,
  onRemoveRow,
  onCancel,
  onNext,
}) {
  const [expandedRowId, setExpandedRowId] = useState(() => rows[0]?.id ?? null)

  const activeExpandedId = rows.some((row) => row.id === expandedRowId)
    ? expandedRowId
    : (rows[0]?.id ?? null)

  const handleMobileAddRow = () => {
    const createdId = onAddRow()
    if (createdId !== undefined && createdId !== null) {
      setExpandedRowId(createdId)
    }
  }

  const handleMobileNext = () => {
    const firstInvalid = rows.find((row) => {
      const weight = Number(row.weight_kg)
      const hasInvalidDate =
        row.export_handover_date &&
        todayWita &&
        row.export_handover_date < todayWita
      const hasInvalidPhone = !/\d/.test(String(row.farmer_phone || ''))
      return (
        !String(row.farmer_name || '').trim() ||
        hasInvalidPhone ||
        !Number.isFinite(weight) ||
        weight <= 0 ||
        hasInvalidDate
      )
    })
    if (firstInvalid) {
      setExpandedRowId(firstInvalid.id)
    }
    onNext()
  }

  return (
    <>
      {/* Tampilan Mobile (< md) */}
      <div className="md:hidden space-y-3.5 pb-28">
        <p className="text-xs text-[#44474B]">
          Catat petani, nomor WhatsApp, grade, kematangan, dan jumlah setoran.
        </p>

        <div className="space-y-3">
          {rows.map((row, index) => {
            const err = rowErrors[row.id] || {}
            const isExpanded = row.id === activeExpandedId
            const hasRowError = Object.keys(err).length > 0

            if (!isExpanded) {
              const maturityLabel =
                MATURITY_LABELS[row.maturity_level] || row.maturity_level
              const weightLabel = row.weight_kg ? `${row.weight_kg} kg` : '0 kg'
              return (
                <section
                  key={row.id}
                  className={[
                    'rounded-xl border bg-white px-4 py-3.5 flex items-center justify-between gap-3',
                    hasRowError ? 'border-[#AE2D3F]' : 'border-[#D8DCE2]',
                  ].join(' ')}
                >
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[#141A21] truncate">
                      Setoran {index + 1} ·{' '}
                      {String(row.farmer_name || '').trim() || 'Belum diisi'}
                    </p>
                    <p className="mt-0.5 text-xs text-[#44474B] truncate">
                      Grade {row.grade} · {maturityLabel} ·{' '}
                      <span className="font-mono">{weightLabel}</span>
                    </p>
                    {hasRowError ? (
                      <p className="mt-1 text-[11px] font-medium text-[#AE2D3F]">
                        Data perlu dilengkapi
                      </p>
                    ) : null}
                  </div>

                  <button
                    type="button"
                    onClick={() => setExpandedRowId(row.id)}
                    className="shrink-0 text-xs font-semibold text-[#004E5E] px-2.5 py-1 rounded-lg hover:bg-[#EFF1F4]"
                  >
                    Ubah
                  </button>
                </section>
              )
            }

            return (
              <section
                key={row.id}
                className="rounded-xl border border-[#D8DCE2] bg-white p-4 space-y-3.5"
              >
                <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#EFF1F4]">
                  <h2 className="text-sm font-semibold text-[#141A21]">
                    Setoran {index + 1}
                  </h2>
                  {rows.length > 1 ? (
                    <button
                      type="button"
                      onClick={() => onRemoveRow(row.id)}
                      className="text-xs font-medium text-[#44474B] hover:text-[#AE2D3F] px-2 py-1 rounded-lg hover:bg-[#FDEAE9]"
                    >
                      Hapus
                    </button>
                  ) : null}
                </div>

                {/* Nama petani */}
                <div className="space-y-1">
                  <label className="block text-xs font-medium text-[#44474B]">
                    Nama petani
                  </label>
                  <input
                    type="text"
                    value={row.farmer_name}
                    placeholder={
                      index === 0 ? 'I Wayan Sudarma' : 'Nama petani'
                    }
                    aria-label={`Nama petani setoran ${index + 1}`}
                    onChange={(event) =>
                      onUpdateRow(row.id, 'farmer_name', event.target.value)
                    }
                    className={[
                      'w-full h-[40px] rounded-lg border bg-white px-3 text-sm text-[#141A21] placeholder:text-[#44474B]/60 focus:outline-none focus:border-[#004E5E]',
                      err.farmer_name ? 'border-[#AE2D3F]' : 'border-[#D8DCE2]',
                    ].join(' ')}
                  />
                  {err.farmer_name ? (
                    <p className="text-[11px] font-medium text-[#AE2D3F]">
                      {err.farmer_name}
                    </p>
                  ) : null}
                </div>

                {/* No. WhatsApp petani */}
                <div className="space-y-1">
                  <label className="block text-xs font-medium text-[#44474B]">
                    No. WhatsApp petani
                  </label>
                  <input
                    type="tel"
                    value={row.farmer_phone ?? ''}
                    placeholder="081200000101"
                    aria-label={`No. WhatsApp petani setoran ${index + 1}`}
                    onChange={(event) =>
                      onUpdateRow(row.id, 'farmer_phone', event.target.value)
                    }
                    className={[
                      'w-full h-[40px] rounded-lg border bg-white px-3 text-sm font-mono text-[#141A21] placeholder:text-[#44474B]/60 focus:outline-none focus:border-[#004E5E]',
                      err.farmer_phone
                        ? 'border-[#AE2D3F]'
                        : 'border-[#D8DCE2]',
                    ].join(' ')}
                  />
                  {err.farmer_phone ? (
                    <p className="text-[11px] font-medium text-[#AE2D3F]">
                      {err.farmer_phone}
                    </p>
                  ) : null}
                </div>

                {/* Baris 2 kolom: Grade + Jumlah (kg) */}
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="block text-xs font-medium text-[#44474B]">
                      Grade
                    </label>
                    <select
                      value={row.grade}
                      aria-label={`Grade setoran ${index + 1}`}
                      onChange={(event) =>
                        onUpdateRow(row.id, 'grade', event.target.value)
                      }
                      className="w-full h-[40px] rounded-lg border border-[#D8DCE2] bg-white px-3 text-sm text-[#141A21] focus:outline-none focus:border-[#004E5E]"
                    >
                      <option value="A">A</option>
                      <option value="B">B</option>
                    </select>
                  </div>

                  <div className="space-y-1">
                    <label className="block text-xs font-medium text-[#44474B]">
                      Jumlah (kg)
                    </label>
                    <input
                      type="number"
                      min="0.01"
                      step="0.01"
                      value={row.weight_kg}
                      placeholder="40"
                      aria-label={`Jumlah kg setoran ${index + 1}`}
                      onChange={(event) =>
                        onUpdateRow(row.id, 'weight_kg', event.target.value)
                      }
                      className={[
                        'w-full h-[40px] rounded-lg border bg-white px-3 text-sm font-mono text-[#141A21] placeholder:text-[#44474B]/60 focus:outline-none focus:border-[#004E5E]',
                        err.weight_kg ? 'border-[#AE2D3F]' : 'border-[#D8DCE2]',
                      ].join(' ')}
                    />
                    {err.weight_kg ? (
                      <p className="text-[11px] font-medium text-[#AE2D3F]">
                        {err.weight_kg}
                      </p>
                    ) : null}
                  </div>
                </div>

                {/* Tingkat kematangan */}
                <div className="space-y-1">
                  <label className="block text-xs font-medium text-[#44474B]">
                    Tingkat kematangan
                  </label>
                  <select
                    value={row.maturity_level}
                    aria-label={`Tingkat kematangan setoran ${index + 1}`}
                    onChange={(event) =>
                      onUpdateRow(row.id, 'maturity_level', event.target.value)
                    }
                    className="w-full h-[40px] rounded-lg border border-[#D8DCE2] bg-white px-3 text-sm text-[#141A21] focus:outline-none focus:border-[#004E5E]"
                  >
                    {MATURITY_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Tanggal serah ekspor (opsional) */}
                <div className="space-y-1">
                  <label className="block text-xs font-medium text-[#44474B]">
                    Tanggal serah ekspor (opsional)
                  </label>
                  <OptionalExportDateInput
                    rowId={index + 1}
                    value={row.export_handover_date}
                    minDate={todayWita}
                    onChange={(nextVal) =>
                      onUpdateRow(row.id, 'export_handover_date', nextVal)
                    }
                  />
                  {err.export_handover_date ? (
                    <p className="text-[11px] font-medium text-[#AE2D3F]">
                      {err.export_handover_date}
                    </p>
                  ) : null}
                </div>
              </section>
            )
          })}
        </div>

        {/* Tombol solid Teal + Tambah setoran lain */}
        <Button
          variant="teal"
          fullWidth
          onClick={handleMobileAddRow}
          className="rounded-lg py-2.5 text-sm font-medium"
        >
          <Plus className="w-4 h-4" />
          Tambah setoran lain
        </Button>

        {/* Sticky Bottom CTA Mobile */}
        <div className="fixed bottom-0 inset-x-0 z-30 md:hidden border-t border-[#D8DCE2] bg-white px-4 py-3">
          <Button
            variant="primary"
            fullWidth
            onClick={handleMobileNext}
            className="rounded-lg py-3 text-sm font-medium"
          >
            Berikutnya: Harga
          </Button>
        </div>
      </div>

      {/* Tampilan Tablet (md sampai < lg) */}
      <div className="hidden md:block lg:hidden space-y-5">
        <section className="rounded-xl border border-[#D8DCE2] bg-white p-6">
          <h2 className="text-[17px] font-semibold text-[#141A21] border-b border-[#D8DCE2] pb-4 mb-5">
            Setoran panen petani
          </h2>

          <div className="space-y-4">
            {rows.map((row, index) => {
              const err = rowErrors[row.id] || {}
              return (
                <div
                  key={row.id}
                  className="rounded-xl border border-[#D8DCE2] bg-[#EFF1F4]/40 p-4 space-y-3.5"
                >
                  <div className="flex items-center justify-between gap-3">
                    <h3 className="text-sm font-semibold text-[#141A21]">
                      Setoran {index + 1}
                    </h3>
                    <Button
                      variant="secondary"
                      size="sm"
                      disabled={rows.length <= 1}
                      onClick={() => onRemoveRow(row.id)}
                      className="rounded-lg px-4"
                    >
                      Hapus
                    </Button>
                  </div>

                  {/* Baris 1: Nama petani, No. WhatsApp, Grade */}
                  <div className="grid grid-cols-3 gap-3 items-start">
                    <div className="space-y-1">
                      <label className="block text-xs font-medium text-[#44474B]">
                        Nama petani
                      </label>
                      <input
                        type="text"
                        value={row.farmer_name}
                        placeholder={
                          index === 0 ? 'I Wayan Sudarma' : 'Nama petani'
                        }
                        aria-label={`Nama petani tablet setoran ${index + 1}`}
                        onChange={(event) =>
                          onUpdateRow(row.id, 'farmer_name', event.target.value)
                        }
                        className={[
                          'w-full h-[40px] rounded-lg border bg-white px-3 text-sm text-[#141A21] placeholder:text-[#44474B]/60 focus:outline-none focus:border-[#004E5E]',
                          err.farmer_name
                            ? 'border-[#AE2D3F]'
                            : 'border-[#D8DCE2]',
                        ].join(' ')}
                      />
                      {err.farmer_name ? (
                        <p className="text-[11px] font-medium text-[#AE2D3F]">
                          {err.farmer_name}
                        </p>
                      ) : null}
                    </div>

                    <div className="space-y-1">
                      <label className="block text-xs font-medium text-[#44474B]">
                        No. WhatsApp petani
                      </label>
                      <input
                        type="tel"
                        value={row.farmer_phone ?? ''}
                        placeholder="081200000101"
                        aria-label={`No. WhatsApp petani tablet setoran ${index + 1}`}
                        onChange={(event) =>
                          onUpdateRow(
                            row.id,
                            'farmer_phone',
                            event.target.value
                          )
                        }
                        className={[
                          'w-full h-[40px] rounded-lg border bg-white px-3 text-sm font-mono text-[#141A21] placeholder:text-[#44474B]/60 focus:outline-none focus:border-[#004E5E]',
                          err.farmer_phone
                            ? 'border-[#AE2D3F]'
                            : 'border-[#D8DCE2]',
                        ].join(' ')}
                      />
                      {err.farmer_phone ? (
                        <p className="text-[11px] font-medium text-[#AE2D3F]">
                          {err.farmer_phone}
                        </p>
                      ) : null}
                    </div>

                    <div className="space-y-1">
                      <label className="block text-xs font-medium text-[#44474B]">
                        Grade
                      </label>
                      <select
                        value={row.grade}
                        aria-label={`Grade tablet setoran ${index + 1}`}
                        onChange={(event) =>
                          onUpdateRow(row.id, 'grade', event.target.value)
                        }
                        className="w-full h-[40px] rounded-lg border border-[#D8DCE2] bg-white px-3 text-sm text-[#141A21] focus:outline-none focus:border-[#004E5E]"
                      >
                        <option value="A">A</option>
                        <option value="B">B</option>
                      </select>
                    </div>
                  </div>

                  {/* Baris 2: Tingkat kematangan, Jumlah (kg), Tanggal serah ekspor */}
                  <div className="grid grid-cols-3 gap-3 items-start">
                    <div className="space-y-1">
                      <label className="block text-xs font-medium text-[#44474B]">
                        Tingkat kematangan
                      </label>
                      <select
                        value={row.maturity_level}
                        aria-label={`Tingkat kematangan tablet setoran ${index + 1}`}
                        onChange={(event) =>
                          onUpdateRow(
                            row.id,
                            'maturity_level',
                            event.target.value
                          )
                        }
                        className="w-full h-[40px] rounded-lg border border-[#D8DCE2] bg-white px-3 text-sm text-[#141A21] focus:outline-none focus:border-[#004E5E]"
                      >
                        {MATURITY_OPTIONS.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="space-y-1">
                      <label className="block text-xs font-medium text-[#44474B]">
                        Jumlah (kg)
                      </label>
                      <input
                        type="number"
                        min="0.01"
                        step="0.01"
                        value={row.weight_kg}
                        placeholder="40"
                        aria-label={`Jumlah kg tablet setoran ${index + 1}`}
                        onChange={(event) =>
                          onUpdateRow(row.id, 'weight_kg', event.target.value)
                        }
                        className={[
                          'w-full h-[40px] rounded-lg border bg-white px-3 text-sm font-mono text-[#141A21] placeholder:text-[#44474B]/60 focus:outline-none focus:border-[#004E5E]',
                          err.weight_kg
                            ? 'border-[#AE2D3F]'
                            : 'border-[#D8DCE2]',
                        ].join(' ')}
                      />
                      {err.weight_kg ? (
                        <p className="text-[11px] font-medium text-[#AE2D3F]">
                          {err.weight_kg}
                        </p>
                      ) : null}
                    </div>

                    <div className="space-y-1">
                      <label className="block text-xs font-medium text-[#44474B]">
                        Tanggal serah ekspor (opsional)
                      </label>
                      <OptionalExportDateInput
                        rowId={`tablet-${index + 1}`}
                        value={row.export_handover_date}
                        minDate={todayWita}
                        onChange={(nextVal) =>
                          onUpdateRow(row.id, 'export_handover_date', nextVal)
                        }
                      />
                      {err.export_handover_date ? (
                        <p className="text-[11px] font-medium text-[#AE2D3F]">
                          {err.export_handover_date}
                        </p>
                      ) : null}
                    </div>
                  </div>
                </div>
              )
            })}
          </div>

          <div className="mt-5 space-y-3">
            <Button
              variant="teal"
              size="sm"
              onClick={onAddRow}
              className="rounded-lg px-4 py-2.5 text-[13px] font-medium"
            >
              <Plus className="w-4 h-4" />
              Tambah setoran lain
            </Button>

            <p className="text-xs text-[#44474B] leading-relaxed">
              Tingkat kematangan: Sangat Matang · Matang · Cukup Matang (siap
              ekspor). Kematangan menjadi dasar umur simpan awal. Alokasi (jual
              langsung, cold storage, ekspor) diputuskan di langkah 3.
            </p>
          </div>
        </section>

        <div className="flex items-center justify-end gap-3">
          <Button variant="secondary" onClick={onCancel} className="px-5">
            Batalkan
          </Button>
          <Button variant="primary" onClick={onNext} className="px-6">
            Berikutnya
          </Button>
        </div>
      </div>

      {/* Tampilan Desktop (>= lg) persis Input Setoran 1 — Daftar Setoran (Berry Slate) */}
      <div className="hidden lg:block space-y-5">
        <section className="rounded-xl border border-[#D8DCE2] bg-white p-6">
          {/* Header Kartu dengan garis pembatas bawah */}
          <h2 className="text-[17px] font-semibold text-[#141A21] border-b border-[#D8DCE2] pb-4 mb-5">
            Setoran panen petani
          </h2>

          {/* Header Kolom Desktop: 6 kolom input + tombol Hapus */}
          <div className="grid grid-cols-[minmax(0,1.3fr)_minmax(0,1.15fr)_76px_minmax(0,1.25fr)_84px_minmax(0,1.35fr)_78px] gap-3 text-[12px] font-medium text-[#44474B] mb-2.5">
            <span>Nama petani</span>
            <span>No. WhatsApp petani</span>
            <span>Grade</span>
            <span>Tingkat kematangan</span>
            <span>Jumlah (kg)</span>
            <span>Tanggal serah ekspor (opsional)</span>
            <span className="sr-only">Aksi</span>
          </div>

          {/* Baris Setoran */}
          <div className="space-y-3">
            {rows.map((row, index) => {
              const err = rowErrors[row.id] || {}
              return (
                <div
                  key={row.id}
                  className="grid grid-cols-[minmax(0,1.3fr)_minmax(0,1.15fr)_76px_minmax(0,1.25fr)_84px_minmax(0,1.35fr)_78px] gap-3 items-start"
                >
                  {/* Kolom 1: Nama petani */}
                  <div className="space-y-1">
                    <input
                      type="text"
                      value={row.farmer_name}
                      placeholder={
                        index === 0 ? 'I Wayan Sudarma' : 'Nama petani'
                      }
                      aria-label={`Nama petani baris ${index + 1}`}
                      onChange={(event) =>
                        onUpdateRow(row.id, 'farmer_name', event.target.value)
                      }
                      className={[
                        'w-full h-[40px] rounded-lg border bg-white px-3 text-[13.5px] text-[#141A21] placeholder:text-[#44474B]/60 focus:outline-none focus:border-[#004E5E]',
                        err.farmer_name
                          ? 'border-[#AE2D3F]'
                          : 'border-[#D8DCE2]',
                      ].join(' ')}
                    />
                    {err.farmer_name ? (
                      <p className="text-[11px] font-medium text-[#AE2D3F]">
                        {err.farmer_name}
                      </p>
                    ) : null}
                  </div>

                  {/* Kolom 2: No. WhatsApp petani */}
                  <div className="space-y-1">
                    <input
                      type="tel"
                      value={row.farmer_phone ?? ''}
                      placeholder="081200000101"
                      aria-label={`No. WhatsApp petani baris ${index + 1}`}
                      onChange={(event) =>
                        onUpdateRow(row.id, 'farmer_phone', event.target.value)
                      }
                      className={[
                        'w-full h-[40px] rounded-lg border bg-white px-3 text-[13.5px] font-mono text-[#141A21] placeholder:text-[#44474B]/60 focus:outline-none focus:border-[#004E5E]',
                        err.farmer_phone
                          ? 'border-[#AE2D3F]'
                          : 'border-[#D8DCE2]',
                      ].join(' ')}
                    />
                    {err.farmer_phone ? (
                      <p className="text-[11px] font-medium text-[#AE2D3F]">
                        {err.farmer_phone}
                      </p>
                    ) : null}
                  </div>

                  {/* Kolom 3: Grade */}
                  <div className="space-y-1">
                    <select
                      value={row.grade}
                      aria-label={`Grade baris ${index + 1}`}
                      onChange={(event) =>
                        onUpdateRow(row.id, 'grade', event.target.value)
                      }
                      className="w-full h-[40px] rounded-lg border border-[#D8DCE2] bg-white px-2.5 text-[13.5px] text-[#141A21] focus:outline-none focus:border-[#004E5E]"
                    >
                      <option value="A">A</option>
                      <option value="B">B</option>
                    </select>
                  </div>

                  {/* Kolom 4: Tingkat kematangan */}
                  <div className="space-y-1">
                    <select
                      value={row.maturity_level}
                      aria-label={`Tingkat kematangan baris ${index + 1}`}
                      onChange={(event) =>
                        onUpdateRow(
                          row.id,
                          'maturity_level',
                          event.target.value
                        )
                      }
                      className="w-full h-[40px] rounded-lg border border-[#D8DCE2] bg-white px-3 text-[13.5px] text-[#141A21] focus:outline-none focus:border-[#004E5E]"
                    >
                      {MATURITY_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Kolom 5: Jumlah (kg) (Chivo Mono) */}
                  <div className="space-y-1">
                    <input
                      type="number"
                      min="0.01"
                      step="0.01"
                      value={row.weight_kg}
                      placeholder="40"
                      aria-label={`Jumlah kg baris ${index + 1}`}
                      onChange={(event) =>
                        onUpdateRow(row.id, 'weight_kg', event.target.value)
                      }
                      className={[
                        'w-full h-[40px] rounded-lg border bg-white px-3 text-[13.5px] font-mono text-[#141A21] placeholder:text-[#44474B]/60 focus:outline-none focus:border-[#004E5E]',
                        err.weight_kg ? 'border-[#AE2D3F]' : 'border-[#D8DCE2]',
                      ].join(' ')}
                    />
                    {err.weight_kg ? (
                      <p className="text-[11px] font-medium text-[#AE2D3F]">
                        {err.weight_kg}
                      </p>
                    ) : null}
                  </div>

                  {/* Kolom 6: Tanggal serah ekspor (opsional) */}
                  <div className="space-y-1">
                    <OptionalExportDateInput
                      rowId={index + 1}
                      value={row.export_handover_date}
                      minDate={todayWita}
                      onChange={(nextVal) =>
                        onUpdateRow(row.id, 'export_handover_date', nextVal)
                      }
                    />
                    {err.export_handover_date ? (
                      <p className="text-[11px] font-medium text-[#AE2D3F]">
                        {err.export_handover_date}
                      </p>
                    ) : null}
                  </div>

                  {/* Kolom 7: Tombol Hapus */}
                  <div className="flex justify-end">
                    <Button
                      variant="secondary"
                      size="sm"
                      disabled={rows.length <= 1}
                      onClick={() => onRemoveRow(row.id)}
                      className="h-[40px] w-[78px] rounded-lg text-[13px] font-medium"
                    >
                      Hapus
                    </Button>
                  </div>
                </div>
              )
            })}
          </div>

          {/* Tombol Solid Teal + Tambah setoran lain & Catatan Bawah */}
          <div className="mt-5 space-y-3.5">
            <Button
              variant="teal"
              size="sm"
              onClick={onAddRow}
              className="rounded-lg px-4 py-2.5 text-[13px] font-medium"
            >
              <Plus className="w-4 h-4" />
              Tambah setoran lain
            </Button>

            <p className="text-[12.5px] text-[#44474B] leading-relaxed">
              Tingkat kematangan: Sangat Matang · Matang · Cukup Matang (siap
              ekspor). Kematangan menjadi dasar umur simpan awal. Alokasi (jual
              langsung, cold storage, ekspor) diputuskan di langkah 3.
            </p>
          </div>
        </section>

        {/* Footer Kanan Bawah di luar kartu */}
        <div className="flex items-center justify-end gap-3">
          <Button
            variant="secondary"
            onClick={onCancel}
            className="rounded-lg px-5 py-2.5 text-[13.5px] font-medium"
          >
            Batalkan
          </Button>
          <Button
            variant="primary"
            onClick={onNext}
            className="rounded-lg px-6 py-2.5 text-[13.5px] font-medium"
          >
            Berikutnya
          </Button>
        </div>
      </div>
    </>
  )
}
