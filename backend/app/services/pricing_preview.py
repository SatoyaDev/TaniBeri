"""Pratinjau harga (BR-01, BR-18, BR-21); tidak menyimpan apa pun.

``floor = biaya + margin``; rekomendasi = harga aman minimum; harga final bebas di atas floor.
"""

from app.core.params import load_domain_config
from app.domain.pricing import (
    build_flash_sale_schedule,
    entry_discount_percent,
    evaluate_final_price,
    floor_price,
    format_rupiah,
    margin_projection,
    recommend_price,
)
from app.schemas.batch import BreakdownOut, PricePreviewIn, PricePreviewOut
from app.services.shelf_state import tier_to_dict
from app.services.whatsapp import whatsapp_url


def preview(data: PricePreviewIn) -> PricePreviewOut:
    domain = load_domain_config()
    cfg = domain.pricing
    floor = floor_price(data.production_cost_per_kg, data.farmer_margin_per_kg)
    levels = data.maturity_levels or []
    discounts_at_entry = [
        entry_discount_percent(level, domain.shelf_life, cfg.flash_sale_tiers) for level in levels
    ]
    ripe = next((d for d in discounts_at_entry if d is not None), None)
    all_ripe = bool(levels) and None not in discounts_at_entry
    rec = recommend_price(data.grade, floor, cfg, starts_flash=all_ripe)
    check = evaluate_final_price(data.final_price_per_kg, rec)
    schedule = build_flash_sale_schedule(check.final_price_per_kg, floor, cfg.flash_sale_tiers)
    margin = margin_projection(
        check.final_price_per_kg, floor, cfg, entry_discount=ripe if all_ripe else None
    )
    ripe_warnings = []
    if ripe is not None:
        ripe_margin = margin_projection(check.final_price_per_kg, floor, cfg, entry_discount=ripe)
        safe = recommend_price(data.grade, floor, cfg, starts_flash=True).recommended_price_per_kg
        ripe_warnings.append(
            "Stroberi sangat matang langsung masuk flash sale. Pada harga jual "
            f"{format_rupiah(check.final_price_per_kg)}, perkiraan margin "
            f"{format_rupiah(ripe_margin.expected_per_kg)}/kg (terburuk "
            f"{format_rupiah(ripe_margin.worst_per_kg)}/kg); harga aman minimum untuk batch ini "
            f"{format_rupiah(safe)}."
        )
    message = url = None
    if data.farmer_phone:
        greeting = f"Halo Bapak/Ibu {data.farmer_name}" if data.farmer_name else "Halo Bapak/Ibu"
        discounts = " / ".join(
            f"{t.discount_percent:f}%" for t in sorted(schedule, key=lambda t: t.discount_percent)
        )
        message = (
            f"{greeting}, untuk stroberi Grade {data.grade.value}: harga dasar "
            f"{format_rupiah(floor)}/kg dibayarkan untuk seluruh setoran. Harga jual "
            f"{format_rupiah(check.final_price_per_kg)}/kg, diskon flash sale bertahap menyusul "
            f"sisa umur simpan ({discounts}, tidak pernah di bawah harga dasar)."
        )
        url = whatsapp_url(data.farmer_phone, message)
    return PricePreviewOut(
        grade=data.grade,
        floor_price_per_kg=floor,
        market_reference_price_per_kg=rec.market_reference_price_per_kg,
        recommended_price_per_kg=rec.recommended_price_per_kg,
        minimum_safe_price_per_kg=rec.recommended_price_per_kg,
        final_price_per_kg=check.final_price_per_kg,
        expected_margin_per_kg=margin.expected_per_kg,
        worst_margin_per_kg=margin.worst_per_kg,
        is_feasible=rec.is_feasible,
        starts_in_flash_sale=all_ripe,
        breakdown=BreakdownOut(
            forecast_method=rec.forecast_method,
            p_premium=float(rec.p_premium),
            p_flash=float(rec.p_flash),
            p_susut=float(rec.p_susut),
            adjusted_market_price_per_kg=rec.adjusted_market_price_per_kg,
            p_flash_price_per_kg=rec.p_flash_price_per_kg,
            c_logistik_per_kg=rec.c_logistik_per_kg,
            c_operasional_per_kg=rec.c_operasional_per_kg,
            c_cold_storage_per_kg=rec.c_cold_storage_per_kg,
            average_storage_days=float(rec.average_storage_days),
            escalation_steps=0,
            break_even_price_per_kg=rec.break_even_price_per_kg,
            discount_safe_price_per_kg=rec.discount_safe_price_per_kg,
            premium_share_history=[float(x) for x in rec.premium_share_history],
            susut_share_history=[float(x) for x in rec.susut_share_history],
        ),
        flash_sale_schedule=[tier_to_dict(t) for t in schedule],
        warnings=ripe_warnings + list(rec.warnings + check.warnings),
        farmer_whatsapp_draft_message=message,
        farmer_whatsapp_url=url,
    )
