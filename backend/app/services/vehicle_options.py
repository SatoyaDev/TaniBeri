"""Perbandingan armada untuk satu draf rencana (kontrak §6.3; BR-12, BR-14). Hanya membaca.

Muatan dan hari sama dengan "Susun Ulang" atas draf itu. Untuk tiap armada, perencana
deterministik dijalankan dengan armada tersebut saja; tanpa LLM. Rumus biaya (BR-14):
``biaya = base_fee + per_km_fee x jarak``; ``biaya per kg = biaya / kg terangkut``.
"""

from sqlalchemy.orm import Session

from app.core import clock
from app.models import TripRecommendation
from app.models.enums import CargoAction
from app.repositories import master as master_repo
from app.schemas.recommendation import GenerateIn, TripVehicleOut, VehicleOptionOut
from app.services import generate, planning
from app.services.locking import serialized
from app.services.stock import kg


@serialized
def vehicle_options(db: Session, recommendation_id: str) -> list[VehicleOptionOut]:
    """Satu baris per armada; ``404``/``400`` sama dengan mengganti draf."""
    data = GenerateIn(replace_recommendation_id=recommendation_id)
    found = generate.load_inputs(db, data, clock.now())
    current = db.get(TripRecommendation, recommendation_id).vehicle_id
    scenario = planning.scenario(
        db, found.day, found.members, clock.now(), found.booked, found.vehicles
    )
    usable = {v.vehicle_id for v in found.vehicles}
    recommended = scenario.plan().vehicle_id if found.members else None
    options = []
    for vehicle in master_repo.vehicles(db):
        plan = None
        if vehicle.vehicle_id in usable and found.members:
            plan = scenario.plan(vehicle_id=vehicle.vehicle_id)
        carries = plan is not None and bool(plan.stops)
        carried = sum(
            (c.qty_kg for s in plan.stops for c in s.cargos if c.action == CargoAction.LOAD)
            if carries
            else (),
            start=kg(0),
        )
        options.append(
            VehicleOptionOut(
                vehicle=TripVehicleOut.model_validate(vehicle, from_attributes=True),
                is_current=vehicle.vehicle_id == current,
                is_recommended=vehicle.vehicle_id == recommended,
                is_available=vehicle.vehicle_id in usable,
                total_cost=plan.total_cost if carries else None,
                cost_per_kg=plan.cost_per_kg if carries else None,
                total_distance_km=plan.total_distance_km if carries else None,
                departure_time=plan.departure_time if carries else None,
                estimated_return_time=plan.return_time if carries else None,
                carried_kg=carried,
                unassigned_items=[
                    {"type": u.item_type, "id": u.item_id, "reason": u.reason}
                    for u in (plan.unassigned if plan else ())
                ],
                warnings=list(plan.warnings) if plan else [],
            )
        )
    db.rollback()  # hanya membaca
    return options
