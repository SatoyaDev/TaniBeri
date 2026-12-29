"""Tes mesin harga: floor BR-01, rekomendasi BR-18, margin BR-09, jadwal flash sale BR-21."""

import dataclasses
from decimal import Decimal

import pytest

from app.domain.config import DiscountTier, DomainConfig
from app.domain.errors import DomainRuleError
from app.domain.pricing import (
    PriceBelowFloorError,
    build_flash_sale_schedule,
    evaluate_final_price,
    exponential_smoothing,
    flash_tier_for,
    floor_price,
    forecast_premium_share,
    format_rupiah,
    margin_projection,
    recommend_price,
    round_half_up,
    route_margin,
    selling_price,
)
from app.models.enums import Grade, ProductCategory

FLOOR_A = 35000  # 28000 + 7000 (farmer_price_reference A)
FLOOR_B = 27500  # 22000 + 5500 (farmer_price_reference B)


# --- pembulatan & format -------------------------------------------------------------------


def test_round_half_up_is_not_bankers_rounding() -> None:
    assert round_half_up(Decimal("0.5")) == 1
    assert round_half_up(Decimal("1.5")) == 2
    assert round_half_up(Decimal("2.5")) == 3  # pembulatan bankir akan menghasilkan 2
    assert round_half_up(2.5) == 3
    assert round_half_up("703.5") == 704
    assert round_half_up(Decimal("2.4999")) == 2


def test_format_rupiah_uses_dot_thousands() -> None:
    assert format_rupiah(35000) == "Rp35.000"
    assert format_rupiah(1234567) == "Rp1.234.567"
    assert format_rupiah(500) == "Rp500"


# --- floor & margin ------------------------------------------------------------------------


def test_floor_price_is_cost_plus_farmer_margin() -> None:
    assert floor_price(28000, 7000) == 35000


@pytest.mark.parametrize(("cost", "margin"), [(0, 7000), (28000, 0), (-1, 7000), (28000, -5)])
def test_floor_price_rejects_non_positive_inputs(cost: int, margin: int) -> None:
    with pytest.raises(DomainRuleError):
        floor_price(cost, margin)


def test_route_margin_direct_and_export(cfg: DomainConfig) -> None:
    zero = Decimal(0)
    direct = route_margin(55000, 35000, cfg.pricing, cold_storage_per_kg=zero)
    assert direct == 3660
    export = route_margin(48000, 35000, cfg.pricing, cold_storage_per_kg=zero, fixed_price=True)
    assert export == 2350


def test_route_margin_may_be_negative(cfg: DomainConfig) -> None:
    got = route_margin(36000, 37000, cfg.pricing, cold_storage_per_kg=Decimal(0), fixed_price=True)
    assert got == -10450  # harga ekspor di bawah floor tidak diangkat ke floor


# --- forecast exponential smoothing --------------------------------------------------------


def test_exponential_smoothing_exact_value(cfg: DomainConfig) -> None:
    pr = cfg.pricing
    got = exponential_smoothing(pr.premium_share_history, pr.forecast_alpha)
    assert got == Decimal("0.597613")


def test_forecast_premium_share_is_rounded_to_4_decimals(cfg: DomainConfig) -> None:
    pr = cfg.pricing
    assert forecast_premium_share(pr.premium_share_history, pr.forecast_alpha) == Decimal("0.5976")


def test_exponential_smoothing_edge_cases() -> None:
    assert exponential_smoothing((Decimal("0.4"),), Decimal("0.3")) == Decimal("0.4")
    history = (Decimal("0.1"), Decimal("0.9"))
    assert exponential_smoothing(history, Decimal("1")) == Decimal(
        "0.9"
    )  # alpha 1 = nilai terakhir


# --- mekanisme eskalasi (satu fungsi, placeholder Yogi) ------------------------------------


# --- harga aman minimum (BR-18) --------------------------------------------------------------


@pytest.mark.parametrize(
    ("grade", "floor", "safe"),
    [
        (Grade.A, 35000, 52701),  # syarat impas menang: 42.650 / 0,80928
        (Grade.A, 38000, 56408),
        (Grade.B, 32000, 48994),
        (Grade.A, 60000, 85714),  # syarat diskon menang: 60.000 / 0,7
    ],
)
def test_minimum_safe_price(cfg: DomainConfig, grade, floor, safe) -> None:
    rec = recommend_price(grade, floor, cfg.pricing)
    assert rec.recommended_price_per_kg == safe
    assert rec.is_feasible is (safe <= rec.market_reference_price_per_kg)
    # Diskon terdalam (30%) pada harga aman tidak menyentuh harga dasar.
    assert round_half_up(Decimal(safe) * Decimal("0.7")) >= floor


def test_forecast_shares_come_from_history(cfg: DomainConfig) -> None:
    rec = recommend_price(Grade.A, FLOOR_A, cfg.pricing)
    assert (rec.p_premium, rec.p_susut, rec.p_flash) == (
        Decimal("0.5976"),
        Decimal("0.1000"),
        Decimal("0.3024"),
    )
    worse = dataclasses.replace(cfg.pricing, susut_share_history=(Decimal("0.2"),))
    assert recommend_price(Grade.A, FLOOR_A, worse).recommended_price_per_kg > 52701


def test_default_susut_is_used_without_history(cfg: DomainConfig) -> None:
    new_hub = dataclasses.replace(cfg.pricing, susut_share_history=())
    assert recommend_price(Grade.A, FLOOR_A, new_hub).p_susut == cfg.pricing.p_susut


@pytest.mark.parametrize(
    ("price", "expected", "worst"),
    [(55000, 1860, -8000), (52701, 0, -9448), (36000, -10552, -11150)],
)
def test_margin_per_kg_deposited(cfg: DomainConfig, price, expected, worst) -> None:
    got = margin_projection(price, FLOOR_A, cfg.pricing)
    assert (got.expected_per_kg, got.worst_per_kg) == (expected, worst)


def test_warns_when_market_below_safe_price(cfg: DomainConfig) -> None:
    rec = recommend_price(Grade.B, 32000, cfg.pricing)
    assert "Rp48.994" in rec.warnings[0] and "Rp42.000" in rec.warnings[0]


# --- harga final -----------------------------------------------------------------------------


def test_final_price_below_floor_is_rejected_with_contract_message(cfg: DomainConfig) -> None:
    rec = recommend_price(Grade.A, FLOOR_A, cfg.pricing)
    with pytest.raises(PriceBelowFloorError) as exc:
        evaluate_final_price(34999, rec)
    assert str(exc.value) == "Harga jual tidak boleh di bawah harga dasar petani (Rp35.000)."
    assert isinstance(exc.value, DomainRuleError)


def test_final_price_below_safe_price_only_warns(cfg: DomainConfig) -> None:
    rec = recommend_price(Grade.A, FLOOR_A, cfg.pricing)
    check = evaluate_final_price(36000, rec)
    assert check.final_price_per_kg == 36000
    assert check.warnings == (
        "Harga final Rp36.000 di bawah harga aman minimum Rp52.701; hub berpotensi rugi.",
    )


@pytest.mark.parametrize("price", [52701, 60000])
def test_final_price_at_or_above_safe_price_has_no_warning(cfg: DomainConfig, price) -> None:
    rec = recommend_price(Grade.A, FLOOR_A, cfg.pricing)
    assert evaluate_final_price(price, rec).warnings == ()


def test_final_price_defaults_to_safe_price(cfg: DomainConfig) -> None:
    rec = recommend_price(Grade.A, FLOOR_A, cfg.pricing)
    assert evaluate_final_price(None, rec).final_price_per_kg == 52701


# --- jadwal flash sale BR-21 -----------------------------------------------------------------


def test_flash_sale_schedule_matches_contract_example(cfg: DomainConfig) -> None:
    schedule = build_flash_sale_schedule(55000, FLOOR_A, cfg.pricing.flash_sale_tiers)
    got = [(t.max_hours, t.discount_percent, t.price_per_kg, t.is_at_floor_price) for t in schedule]
    assert got == [
        (48.0, Decimal("30"), 38500, False),
        (96.0, Decimal("20"), 44000, False),
    ]


def test_schedule_never_below_floor_even_with_high_floor(cfg: DomainConfig) -> None:
    schedule = build_flash_sale_schedule(55000, 50000, cfg.pricing.flash_sale_tiers)
    assert all(t.price_per_kg >= 50000 for t in schedule)
    assert schedule[0].is_at_floor_price is True
    assert all(t.is_at_floor_price for t in schedule)  # 38.500/44.000 < 50.000


def test_schedule_rounds_half_up() -> None:
    tiers = (DiscountTier(96.0, Decimal("30")),)
    schedule = build_flash_sale_schedule(1015, 1, tiers)  # 1015 * 0,7 = 710,5
    assert schedule[0].price_per_kg == 711  # pembulatan bankir akan menghasilkan 710


def test_flash_tier_for_picks_smallest_tier_at_or_above_remaining(cfg: DomainConfig) -> None:
    schedule = build_flash_sale_schedule(55000, FLOOR_A, cfg.pricing.flash_sale_tiers)
    assert flash_tier_for(24.0, schedule).max_hours == 48.0
    assert flash_tier_for(48.0, schedule).max_hours == 48.0
    assert flash_tier_for(96.0, schedule).max_hours == 96.0
    assert flash_tier_for(-10.0, schedule).max_hours == 48.0
    assert flash_tier_for(200.0, schedule).max_hours == 96.0  # PREMIUM: tier tertinggi


def test_selling_price_by_remaining_life(cfg: DomainConfig) -> None:
    schedule = build_flash_sale_schedule(55000, FLOOR_A, cfg.pricing.flash_sale_tiers)

    def at(hours: float) -> tuple[ProductCategory, int]:
        return selling_price(hours, 55000, schedule, cfg.shelf_life)

    assert at(96.01) == (ProductCategory.PREMIUM, 55000)
    assert at(96.0) == (ProductCategory.FLASH_SALE, 44000)
    assert at(48.01) == (ProductCategory.FLASH_SALE, 44000)
    assert at(48.0) == (ProductCategory.FLASH_SALE, 38500)
    assert at(24.0) == (ProductCategory.FLASH_SALE, 38500)
    assert at(-3.0) == (ProductCategory.FLASH_SALE, 38500)


# =============================================================================================
# Pass perbaikan tinjauan Gemini
# =============================================================================================


def test_cold_storage_cost_follows_average_storage_days(cfg: DomainConfig) -> None:
    def safe(days: str) -> int:
        pricing = dataclasses.replace(cfg.pricing, average_storage_days=Decimal(days))
        return recommend_price(Grade.A, FLOOR_A, pricing).recommended_price_per_kg

    assert (safe("0"), safe("1"), safe("2")) == (50477, 52701, 54925)
    assert recommend_price(Grade.A, FLOOR_A, cfg.pricing).c_cold_storage_per_kg == 2000


def test_safe_price_changes_with_cost_and_spoilage_params(cfg: DomainConfig) -> None:
    base = cfg.pricing

    def safe(pricing) -> int:
        return recommend_price(Grade.A, FLOOR_A, pricing).recommended_price_per_kg

    assert safe(dataclasses.replace(base, c_logistik_per_kg=6000)) > safe(base)
    assert safe(dataclasses.replace(base, c_operasional_per_kg=500)) < safe(base)
    less_spoilage = dataclasses.replace(base, susut_share_history=(Decimal("0.05"),))
    assert safe(less_spoilage) < safe(base)


def test_final_price_equal_to_safe_price_has_no_warning(cfg: DomainConfig) -> None:
    rec = recommend_price(Grade.A, FLOOR_A, cfg.pricing)
    check = evaluate_final_price(rec.recommended_price_per_kg, rec)
    assert check.final_price_per_kg == 52701
    assert check.warnings == ()
    assert check.is_at_floor_price is False


def test_schedule_with_unsorted_tiers_is_returned_sorted(cfg: DomainConfig) -> None:
    tiers = (
        DiscountTier(96.0, Decimal("20")),
        DiscountTier(48.0, Decimal("30")),
    )
    schedule = build_flash_sale_schedule(55000, FLOOR_A, tiers)
    assert [t.max_hours for t in schedule] == [48.0, 96.0]
    assert [t.price_per_kg for t in schedule] == [38500, 44000]


def test_schedule_with_no_tiers_raises() -> None:
    with pytest.raises(DomainRuleError):
        build_flash_sale_schedule(55000, FLOOR_A, ())


def test_flash_tier_for_does_not_depend_on_schedule_order(cfg: DomainConfig) -> None:
    ordered = build_flash_sale_schedule(55000, FLOOR_A, cfg.pricing.flash_sale_tiers)
    shuffled = (ordered[1], ordered[0])
    for hours in (-5.0, 24.0, 24.01, 48.0, 48.01, 96.0, 200.0):
        assert flash_tier_for(hours, shuffled) == flash_tier_for(hours, ordered)
    assert flash_tier_for(200.0, shuffled).max_hours == 96.0  # fallback = tier tertinggi


def test_flash_tier_for_empty_schedule_raises() -> None:
    with pytest.raises(DomainRuleError):
        flash_tier_for(10.0, ())


def test_exponential_smoothing_empty_history_raises() -> None:
    with pytest.raises(DomainRuleError):
        exponential_smoothing((), Decimal("0.3"))
