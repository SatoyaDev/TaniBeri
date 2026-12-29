"""Mesin harga: harga dasar, harga aman minimum BR-18, margin BR-09, flash sale BR-21.

Fungsi murni (tanpa I/O). Semua parameter berasal dari ``PricingConfig`` (YAML).
Uang selalu ``int`` rupiah; hitungan antara memakai ``Decimal`` yang dibuat dari string
agar pembulatan ``ROUND_HALF_UP`` deterministik (kontrak §1, BR-14).

Alur harga (BR-01, BR-18): ``floor`` -> ``harga aman minimum`` -> ``harga final``.

* **Floor (BR-01):** ``floor = biaya_produksi + margin_petani``. Dibayarkan ke petani untuk
  seluruh kg yang disetor (BR-27), jadi susut ditanggung kas kelompok.
* **Harga aman minimum (BR-18)**, per kg setoran::

      n = porsi laku harga normal, s = porsi susut  (exponential smoothing atas riwayat)
      k = 1 - n - s (porsi flash sale), d = diskon terdalam
      C = logistik + operasional + tarif cold storage per hari x rata-rata hari simpan
      M = max( (floor + C*(n+k)) / (n + (1-d)*k),  floor / (1-d) )

  Suku pertama: kas impas. Suku kedua: diskon terdalam tidak menyentuh floor.
* **Harga final:** ditolak di bawah floor; di bawah ``M`` hanya ``warnings``.
* **Margin kas per kg setoran (BR-09)**::

      perkiraan = n*P + k*max((1-d)*P, floor) - floor - C*(n+k)
      terburuk  = (n+k)*max((1-d)*P, floor)   - floor - C*(n+k)   (semua laku diskon terdalam)
* **Jadwal flash sale (BR-21):** ``harga_tier = max(ROUND_HALF_UP(final*(1-diskon/100)), floor)``.
"""

from collections.abc import Sequence
from dataclasses import dataclass
from decimal import ROUND_HALF_UP, Decimal

from app.domain.config import DiscountTier, PricingConfig, ShelfLifeConfig
from app.domain.errors import DomainRuleError
from app.domain.shelf_life import categorize
from app.models.enums import Grade, MaturityLevel, ProductCategory

FORECAST_METHOD = "SIMPLE_EXPONENTIAL_SMOOTHING"
_FOUR_PLACES = Decimal("0.0001")


class PriceBelowFloorError(DomainRuleError):
    """Harga di bawah harga dasar petani (BR-01); pesan mengikuti kontrak §6.2."""

    def __init__(self, floor_price_per_kg: int) -> None:
        floor_text = format_rupiah(floor_price_per_kg)
        super().__init__(f"Harga jual tidak boleh di bawah harga dasar petani ({floor_text}).")
        self.floor_price_per_kg = floor_price_per_kg


@dataclass(frozen=True)
class PriceRecommendation:
    """Harga aman minimum (``recommended_price_per_kg``) beserta rinciannya (kontrak §6.2)."""

    grade: Grade
    floor_price_per_kg: int
    market_reference_price_per_kg: int
    adjusted_market_price_per_kg: int
    p_flash_price_per_kg: int
    recommended_price_per_kg: int
    p_premium: Decimal
    p_flash: Decimal
    p_susut: Decimal
    c_logistik_per_kg: int
    c_operasional_per_kg: int
    c_cold_storage_per_kg: int
    average_storage_days: Decimal
    break_even_price_per_kg: int
    discount_safe_price_per_kg: int
    premium_share_history: tuple[Decimal, ...]
    susut_share_history: tuple[Decimal, ...]
    is_feasible: bool
    is_at_floor_price: bool
    forecast_method: str
    warnings: tuple[str, ...]


@dataclass(frozen=True)
class FinalPriceCheck:
    """Hasil pengecekan harga final terhadap floor dan harga aman minimum."""

    final_price_per_kg: int
    is_at_floor_price: bool
    warnings: tuple[str, ...]


@dataclass(frozen=True)
class MarginProjection:
    """Margin kas per kg setoran (BR-09); boleh negatif."""

    expected_per_kg: int
    worst_per_kg: int


@dataclass(frozen=True)
class FlashSaleTier:
    """Satu baris ``flash_sale_schedule`` (snapshot per batch, BR-21)."""

    max_hours: float
    discount_percent: Decimal
    price_per_kg: int
    is_at_floor_price: bool


# --- utilitas uang -------------------------------------------------------------------------


def round_half_up(value: Decimal | float | int | str) -> int:
    """Membulatkan ke rupiah utuh dengan ``ROUND_HALF_UP`` (2,5 -> 3; bukan pembulatan bankir).

    Angka negatif dibulatkan menjauhi nol (``-2.5 -> -3``); aman untuk harga yang selalu positif.
    """
    return int(Decimal(str(value)).quantize(Decimal("1"), rounding=ROUND_HALF_UP))


def format_rupiah(amount: int) -> str:
    """Format rupiah berpemisah titik, mis. ``35000`` -> ``"Rp35.000"``."""
    sign = "-" if amount < 0 else ""
    return f"{sign}Rp{abs(amount):,}".replace(",", ".")


# --- floor & margin ------------------------------------------------------------------------


def floor_price(production_cost_per_kg: int, farmer_margin_per_kg: int) -> int:
    """Harga dasar petani (BR-01): ``biaya_produksi + margin_petani``.

    Margin petani ditentukan petani; sistem hanya menjumlahkannya, tidak menyarankannya.
    """
    if production_cost_per_kg <= 0 or farmer_margin_per_kg <= 0:
        raise DomainRuleError("Biaya produksi dan margin petani harus lebih dari 0.")
    return production_cost_per_kg + farmer_margin_per_kg


# --- forecast p_premium --------------------------------------------------------------------


def exponential_smoothing(history: Sequence[Decimal], alpha: Decimal) -> Decimal:
    """Simple exponential smoothing: ``s1 = x1; st = alpha*xt + (1-alpha)*s(t-1)``.

    Prakiraan = nilai ``s`` terakhir. ``alpha = 1`` berarti hanya nilai terakhir yang dipakai.
    """
    if not history:
        raise DomainRuleError("Riwayat penjualan premium tidak boleh kosong.")
    smoothed = history[0]
    for observed in history[1:]:
        smoothed = alpha * observed + (Decimal(1) - alpha) * smoothed
    return smoothed


def forecast_premium_share(history: Sequence[Decimal], alpha: Decimal) -> Decimal:
    """``p_premium`` untuk rumus BR-18, dibulatkan 4 desimal (``ROUND_HALF_UP``).

    Dibulatkan agar nilai pada ``breakdown`` (mis. 0,5976) cukup untuk mereproduksi
    rekomendasi persis seperti contoh kontrak §6.2 (Rp38.010).
    """
    return exponential_smoothing(history, alpha).quantize(_FOUR_PLACES, rounding=ROUND_HALF_UP)


# --- harga aman minimum BR-18 ----------------------------------------------------------------


@dataclass(frozen=True)
class _Shares:
    """Porsi per kg setoran: laku normal, laku flash sale, susut."""

    premium: Decimal
    flash: Decimal
    susut: Decimal


def _shares(cfg: PricingConfig, *, starts_flash: bool = False) -> _Shares:
    """Prakiraan porsi dari riwayat; susut memakai ``p_susut`` bila riwayat belum ada.

    ``starts_flash``: sejak setoran sudah flash sale, jadi tidak ada porsi harga penuh.
    """
    premium = forecast_premium_share(cfg.premium_share_history, cfg.forecast_alpha)
    susut = (
        forecast_premium_share(cfg.susut_share_history, cfg.forecast_alpha)
        if cfg.susut_share_history
        else cfg.p_susut
    )
    if starts_flash:
        premium = Decimal(0)
    return _Shares(premium, Decimal(1) - premium - susut, susut)


def _deepest_factor(cfg: PricingConfig) -> Decimal:
    """``1 - d`` dengan ``d`` = diskon flash sale terdalam."""
    deepest = max(t.discount_percent for t in cfg.flash_sale_tiers)
    return Decimal(1) - deepest / Decimal(100)


def _cold_storage_per_kg(cfg: PricingConfig) -> Decimal:
    """Rata-rata sewa cold storage per kg: tarif harian x rata-rata hari simpan."""
    return cfg.cold_storage_fee_per_kg_per_day * cfg.average_storage_days


def _costs_per_kg(
    floor_price_per_kg: int,
    shares: _Shares,
    cfg: PricingConfig,
    cold_storage_per_kg: Decimal | None = None,
) -> Decimal:
    """Floor untuk seluruh setoran + biaya angkut, operasional, simpan untuk kg terjual.

    ``cold_storage_per_kg`` ``None`` -> rata-rata dari parameter.
    """
    if cold_storage_per_kg is None:
        cold_storage_per_kg = _cold_storage_per_kg(cfg)
    overhead = cfg.c_logistik_per_kg + cfg.c_operasional_per_kg + cold_storage_per_kg
    return Decimal(floor_price_per_kg) + overhead * (shares.premium + shares.flash)


def entry_discount_percent(
    maturity: MaturityLevel, shelf_cfg: ShelfLifeConfig, tiers: Sequence[DiscountTier]
) -> Decimal | None:
    """Diskon flash sale yang sudah berlaku saat setoran (BR-02); ``None`` bila masih premium."""
    base = shelf_cfg.base_shelf_life_hours[maturity]
    if categorize(base, shelf_cfg) != ProductCategory.FLASH_SALE:
        return None
    return flash_tier_for(base, build_flash_sale_schedule(1, 0, tiers)).discount_percent


def recommend_price(
    grade: Grade, floor_price_per_kg: int, cfg: PricingConfig, *, starts_flash: bool = False
) -> PriceRecommendation:
    """Harga aman minimum (BR-18): ``max(syarat impas, syarat diskon)``.

    ``starts_flash``: seluruh kg layak jual dihitung di diskon terdalam, tanpa sewa simpan.
    """
    shares = _shares(cfg, starts_flash=starts_flash)
    cold_storage = Decimal(0) if starts_flash else _cold_storage_per_kg(cfg)
    factor = _deepest_factor(cfg)
    break_even = round_half_up(
        _costs_per_kg(floor_price_per_kg, shares, cfg, cold_storage)
        / (shares.premium + factor * shares.flash)
    )
    discount_safe = round_half_up(Decimal(floor_price_per_kg) / factor)
    safe = max(break_even, discount_safe)
    market = cfg.normal_price_per_kg[grade]

    warnings: tuple[str, ...] = ()
    if safe > market:
        warnings = (
            f"Harga aman minimum {format_rupiah(safe)} lebih tinggi daripada harga pasar "
            f"{format_rupiah(market)}; stroberi mungkin sulit laku.",
        )
    reference = Decimal(1) - cfg.p_flash_reference_discount_percent / Decimal(100)
    return PriceRecommendation(
        grade=grade,
        floor_price_per_kg=floor_price_per_kg,
        market_reference_price_per_kg=market,
        adjusted_market_price_per_kg=market,
        p_flash_price_per_kg=round_half_up(market * reference),
        recommended_price_per_kg=safe,
        p_premium=shares.premium,
        p_flash=shares.flash,
        p_susut=shares.susut,
        c_logistik_per_kg=cfg.c_logistik_per_kg,
        c_operasional_per_kg=cfg.c_operasional_per_kg,
        c_cold_storage_per_kg=round_half_up(cold_storage),
        average_storage_days=Decimal(0) if starts_flash else cfg.average_storage_days,
        break_even_price_per_kg=break_even,
        discount_safe_price_per_kg=discount_safe,
        premium_share_history=cfg.premium_share_history,
        susut_share_history=cfg.susut_share_history,
        is_feasible=safe <= market,
        is_at_floor_price=safe == floor_price_per_kg,
        forecast_method=FORECAST_METHOD,
        warnings=warnings,
    )


def margin_projection(
    price_per_kg: int,
    floor_price_per_kg: int,
    cfg: PricingConfig,
    *,
    fixed_price: bool = False,
    entry_discount: Decimal | None = None,
) -> MarginProjection:
    """Margin kas per kg setoran (BR-09) pada harga ``price_per_kg``.

    ``fixed_price``: harga manual yang tidak turun lagi saat flash sale.
    ``entry_discount``: batch sejak setoran sudah flash sale; perkiraan memakai diskon itu,
    kasus terburuk diskon terdalam, tanpa porsi harga penuh dan sewa simpan.
    """
    if entry_discount is not None:
        flash = (Decimal(1) - entry_discount / Decimal(100)) * price_per_kg
        entry_price = round_half_up(max(flash, Decimal(floor_price_per_kg)))
        deepest = max(Decimal(price_per_kg) * _deepest_factor(cfg), Decimal(floor_price_per_kg))
        shares = _shares(cfg, starts_flash=True)
        costs = _costs_per_kg(floor_price_per_kg, shares, cfg, Decimal(0))
        return MarginProjection(
            round_half_up(shares.flash * entry_price - costs),
            round_half_up(shares.flash * deepest - costs),
        )
    shares = _shares(cfg)
    factor = Decimal(1) if fixed_price else _deepest_factor(cfg)
    flash_price = max(Decimal(price_per_kg) * factor, Decimal(floor_price_per_kg))
    costs = _costs_per_kg(floor_price_per_kg, shares, cfg)
    expected = shares.premium * price_per_kg + shares.flash * flash_price - costs
    worst = (shares.premium + shares.flash) * flash_price - costs
    return MarginProjection(round_half_up(expected), round_half_up(worst))


def route_margin(
    price_per_kg: int,
    floor_price_per_kg: int,
    cfg: PricingConfig,
    *,
    cold_storage_per_kg: Decimal | None,
    fixed_price: bool = False,
) -> int:
    """Margin kas per kg setoran untuk satu rute (BR-09, BR-24); boleh negatif.

    Rumus sama dengan ``margin_projection``, tetapi sewa cold storage mengikuti rute
    (0 untuk jual langsung dan ekspor). ``fixed_price``: seluruh kg layak jual memakai
    ``price_per_kg`` (sudah flash sale, atau harga ekspor), tanpa diangkat ke floor.
    """
    shares = _shares(cfg)
    flash_price = Decimal(price_per_kg)
    if not fixed_price:
        flash_price = max(flash_price * _deepest_factor(cfg), Decimal(floor_price_per_kg))
    costs = _costs_per_kg(floor_price_per_kg, shares, cfg, cold_storage_per_kg)
    return round_half_up(shares.premium * price_per_kg + shares.flash * flash_price - costs)


def evaluate_final_price(
    final_price_per_kg: int | None, rec: PriceRecommendation
) -> FinalPriceCheck:
    """Memeriksa harga final (BR-01, BR-18).

    ``None`` -> harga aman minimum. Di bawah floor -> ``PriceBelowFloorError``.
    Di bawah harga aman minimum diizinkan dan hanya memberi ``warnings``.
    """
    safe = rec.recommended_price_per_kg
    final = safe if final_price_per_kg is None else final_price_per_kg
    if final < rec.floor_price_per_kg:
        raise PriceBelowFloorError(rec.floor_price_per_kg)
    warnings: tuple[str, ...] = ()
    if final < safe:
        warnings = (
            f"Harga final {format_rupiah(final)} di bawah harga aman minimum "
            f"{format_rupiah(safe)}; hub berpotensi rugi.",
        )
    return FinalPriceCheck(
        final_price_per_kg=final,
        is_at_floor_price=final == rec.floor_price_per_kg,
        warnings=warnings,
    )


# --- jadwal flash sale BR-21 ---------------------------------------------------------------


def build_flash_sale_schedule(
    final_price_per_kg: int, floor_price_per_kg: int, tiers: Sequence[DiscountTier]
) -> tuple[FlashSaleTier, ...]:
    """Jadwal harga flash sale (snapshot per batch, BR-21), urut naik menurut ``max_hours``.

    ``price = max(ROUND_HALF_UP(final * (1 - diskon/100)), floor)``; ``is_at_floor_price``
    bernilai true bila harga ditahan di floor. ``tiers`` kosong -> ``DomainRuleError``.
    """
    if not tiers:
        raise DomainRuleError("Tier diskon flash sale tidak tersedia.")
    schedule: list[FlashSaleTier] = []
    for tier in sorted(tiers, key=lambda t: t.max_hours):
        raw = Decimal(final_price_per_kg) * (Decimal(100) - tier.discount_percent) / Decimal(100)
        price = max(round_half_up(raw), floor_price_per_kg)
        schedule.append(
            FlashSaleTier(
                max_hours=tier.max_hours,
                discount_percent=tier.discount_percent,
                price_per_kg=price,
                is_at_floor_price=price == floor_price_per_kg,
            )
        )
    return tuple(schedule)


def flash_tier_for(remaining_hours: float, schedule: Sequence[FlashSaleTier]) -> FlashSaleTier:
    """Tier dengan ``max_hours`` terkecil yang ``>= sisa jam`` (BR-02/BR-21).

    Sisa umur <= 0 memakai tier terkecil; sisa umur di atas semua tier (batch masih PREMIUM)
    memakai tier tertinggi (sesuai ``flash_sale_price_per_kg`` pada kontrak §5.1).
    """
    if not schedule:
        raise DomainRuleError("Jadwal flash sale tidak tersedia.")
    ordered = sorted(schedule, key=lambda t: t.max_hours)  # tidak bergantung urutan masukan
    for tier in ordered:
        if tier.max_hours >= remaining_hours:
            return tier
    return ordered[-1]


def selling_price(
    remaining_hours: float,
    final_price_per_kg: int,
    schedule: Sequence[FlashSaleTier],
    shelf_life_cfg: ShelfLifeConfig,
) -> tuple[ProductCategory, int]:
    """Kategori dan harga jual per kg untuk sisa umur tertentu (BR-02).

    ``PREMIUM`` = harga final; ``FLASH_SALE`` = harga tier pada jadwal.
    """
    category = categorize(remaining_hours, shelf_life_cfg)
    if category == ProductCategory.PREMIUM:
        return category, final_price_per_kg
    return category, flash_tier_for(remaining_hours, schedule).price_per_kg
