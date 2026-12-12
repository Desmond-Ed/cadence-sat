"""Seeded Freight Dispatch and Clinic Nurse Rostering templates."""

from cadence_sat.schemas.ir import (
    AssignPairRule,
    AvailabilityRule,
    ConstraintRule,
    MaxTasksRule,
    NoBackToBackRule,
    Resource,
    ScenarioTemplate,
    Task,
)


def build_freight_weekly_template() -> ScenarioTemplate:
    """10 drivers, 24 weekly routes across 7 day-slots (Mon-Sun), 5 baseline rules."""
    all_days = list(range(7))
    resources: list[Resource] = [
        Resource(
            id="d1",
            name="Driver Sam",
            skills=["CDL", "Hazmat", "LongHaul"],
            available_slots=[0, 1, 2, 3, 4],
        ),
        Resource(
            id="d2",
            name="Driver Elena",
            skills=["CDL", "Hazmat", "Reefer"],
            available_slots=all_days,
        ),
        Resource(
            id="d3",
            name="Driver Marcus",
            skills=["CDL", "Reefer", "LongHaul"],
            available_slots=all_days,
        ),
        Resource(
            id="d4",
            name="Driver Ava",
            skills=["CDL", "Hazmat"],
            available_slots=[0, 2, 3, 4, 5, 6],
        ),
        Resource(
            id="d5",
            name="Driver Mateo",
            skills=["CDL", "Reefer", "LongHaul"],
            available_slots=all_days,
        ),
        Resource(
            id="d6",
            name="Driver Chloe",
            skills=["CDL", "Hazmat", "Reefer"],
            available_slots=[1, 2, 3, 4, 5, 6],
        ),
        Resource(
            id="d7",
            name="Driver Devon",
            skills=["CDL", "LongHaul"],
            available_slots=all_days,
        ),
        Resource(
            id="d8",
            name="Driver Maya",
            skills=["CDL", "Reefer"],
            available_slots=[0, 1, 2, 4, 5, 6],
        ),
        Resource(
            id="d9",
            name="Driver Omar",
            skills=["CDL", "Hazmat", "LongHaul"],
            available_slots=all_days,
        ),
        Resource(
            id="d10",
            name="Driver Zoe",
            skills=["CDL", "Reefer", "Hazmat"],
            available_slots=all_days,
        ),
    ]

    tasks: list[Task] = [
        # Monday (slot 0) - 4 routes
        Task(id="r-mon-haz", name="Mon Port Hazmat", slot=0, required_skills=["CDL", "Hazmat"]),
        Task(id="r-mon-rfr", name="Mon Cold Chain", slot=0, required_skills=["CDL", "Reefer"]),
        Task(
            id="r-mon-lh",
            name="Mon Interstate I-95",
            slot=0,
            required_skills=["CDL", "LongHaul"],
        ),
        Task(id="r-mon-loc", name="Mon Metro Shuttle", slot=0, required_skills=["CDL"]),
        # Tuesday (slot 1) - 3 routes
        Task(id="r-tue-haz", name="Tue Chemical Run", slot=1, required_skills=["CDL", "Hazmat"]),
        Task(id="r-tue-rfr", name="Tue Produce Express", slot=1, required_skills=["CDL", "Reefer"]),
        Task(
            id="r-tue-lh",
            name="Tue Midwest Corridor",
            slot=1,
            required_skills=["CDL", "LongHaul"],
        ),
        # Wednesday (slot 2) - 4 routes
        Task(id="r-wed-haz", name="Wed Refinery Haul", slot=2, required_skills=["CDL", "Hazmat"]),
        Task(
            id="r-wed-rfr",
            name="Wed Dairy Distribution",
            slot=2,
            required_skills=["CDL", "Reefer"],
        ),
        Task(
            id="r-wed-lh",
            name="Wed Cross-State Line",
            slot=2,
            required_skills=["CDL", "LongHaul"],
        ),
        Task(id="r-wed-loc", name="Wed Warehouse Loop", slot=2, required_skills=["CDL"]),
        # Thursday (slot 3) - 3 routes
        Task(id="r-thu-haz", name="Thu Fuel Depot Run", slot=3, required_skills=["CDL", "Hazmat"]),
        Task(id="r-thu-rfr", name="Thu Pharma Cold", slot=3, required_skills=["CDL", "Reefer"]),
        Task(id="r-thu-loc", name="Thu Hub Transfer", slot=3, required_skills=["CDL"]),
        # Friday (slot 4) - 4 routes
        Task(
            id="r-fri-haz",
            name="Fri Hazmat Priority",
            slot=4,
            required_skills=["CDL", "Hazmat"],
        ),
        Task(id="r-fri-rfr", name="Fri Seafood Express", slot=4, required_skills=["CDL", "Reefer"]),
        Task(
            id="r-fri-lh",
            name="Fri Southern Freight",
            slot=4,
            required_skills=["CDL", "LongHaul"],
        ),
        Task(id="r-fri-loc", name="Fri Retail Drop", slot=4, required_skills=["CDL"]),
        # Saturday (slot 5) - 3 routes
        Task(id="r-sat-haz", name="Sat Tanker Supply", slot=5, required_skills=["CDL", "Hazmat"]),
        Task(id="r-sat-rfr", name="Sat Grocery Reefer", slot=5, required_skills=["CDL", "Reefer"]),
        Task(id="r-sat-lh", name="Sat Weekend Haul", slot=5, required_skills=["CDL", "LongHaul"]),
        # Sunday (slot 6) - 3 routes
        Task(
            id="r-sun-haz",
            name="Sun Emergency Hazmat",
            slot=6,
            required_skills=["CDL", "Hazmat"],
        ),
        Task(id="r-sun-rfr", name="Sun Fresh Produce", slot=6, required_skills=["CDL", "Reefer"]),
        Task(id="r-sun-loc", name="Sun Night Staging", slot=6, required_skills=["CDL"]),
    ]

    rules: list[ConstraintRule] = [
        MaxTasksRule(
            rule_id="rule-freight-max-4",
            resource_id="*",
            max_tasks=4,
            hard=True,
            source_text="No driver may be assigned more than 4 routes per week",
        ),
        NoBackToBackRule(
            rule_id="rule-freight-rest-gap",
            resource_id="*",
            min_gap_slots=1,
            hard=True,
            source_text="All drivers require at least 1 day rest between routes",
        ),
        AvailabilityRule(
            rule_id="rule-freight-sam-mon-wed",
            resource_id="d1",
            allowed_slots=[0, 1, 2],
            hard=True,
            source_text="Driver Sam can only work Mon-Wed",
        ),
        AssignPairRule(
            rule_id="rule-freight-elena-forbid-sat",
            kind="FORBID_ASSIGNMENT",
            resource_id="d2",
            task_id="r-sat-haz",
            hard=True,
            source_text="Driver Elena cannot take Sat Tanker Supply",
        ),
        MaxTasksRule(
            rule_id="rule-freight-soft-marcus-max2",
            resource_id="d3",
            max_tasks=2,
            hard=False,
            weight=15,
            source_text="Prefer Driver Marcus works at most 2 routes",
        ),
    ]

    return ScenarioTemplate(
        id="freight_weekly",
        title="Freight & Fleet Dispatch",
        description=(
            "10 CDL/Hazmat/Reefer drivers across 24 weekly routes (Mon-Sun) with federal rest "
            "gaps, weekly route caps, and qualification matching."
        ),
        domain="freight",
        slot_labels=["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"],
        resources=resources,
        tasks=tasks,
        rules=rules,
        sample_prompts=[
            "Driver Sam must take Mon Port Hazmat",
            "Prefer Driver Ava works at most 2 routes",
            "Driver Omar can only work Thu-Sun",
            "Driver Sam must take Fri Hazmat Priority",
        ],
    )


def build_clinic_icu_template() -> ScenarioTemplate:
    """8 clinicians, 21 shifts (7 days x Morning/Evening/Night), 5 baseline rules."""
    all_shifts = list(range(21))
    day_names = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]
    shift_names = ["AM", "PM", "Night"]
    slot_labels = [f"{day} {shift}" for day in day_names for shift in shift_names]

    resources: list[Resource] = [
        Resource(
            id="c1",
            name="Dr. Nora Patel",
            skills=["RN", "ICU", "Charge"],
            available_slots=all_shifts,
        ),
        Resource(
            id="c2",
            name="Liam Chen RN",
            skills=["RN", "ICU", "Triage"],
            available_slots=all_shifts,
        ),
        Resource(
            id="c3",
            name="Priya Nair RN",
            skills=["RN", "ICU", "Charge"],
            available_slots=all_shifts,
        ),
        Resource(
            id="c4",
            name="Hannah Brooks RN",
            skills=["RN", "Triage", "ICU"],
            available_slots=[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17],
        ),
        Resource(
            id="c5",
            name="Carlos Vega RN",
            skills=["RN", "ICU", "Triage"],
            available_slots=all_shifts,
        ),
        Resource(
            id="c6",
            name="Sofia Rossi RN",
            skills=["RN", "Charge", "Triage"],
            available_slots=[3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20],
        ),
        Resource(
            id="c7",
            name="Ethan Kim RN",
            skills=["RN", "ICU"],
            available_slots=all_shifts,
        ),
        Resource(
            id="c8",
            name="Grace Okafor RN",
            skills=["RN", "Triage", "ICU", "Charge"],
            available_slots=all_shifts,
        ),
    ]

    tasks: list[Task] = []
    for day_idx, day in enumerate(day_names):
        base_slot = day_idx * 3
        day_key = day.lower()
        tasks.append(
            Task(
                id=f"s-{day_key}-am",
                name=f"{day} Morning ICU",
                slot=base_slot,
                required_skills=["RN", "ICU"],
            )
        )
        tasks.append(
            Task(
                id=f"s-{day_key}-pm",
                name=f"{day} Evening Triage",
                slot=base_slot + 1,
                required_skills=["RN", "Triage"],
            )
        )
        tasks.append(
            Task(
                id=f"s-{day_key}-night",
                name=f"{day} Night ICU",
                slot=base_slot + 2,
                required_skills=["RN", "ICU"],
            )
        )

    morning_slots = [day_idx * 3 for day_idx in range(7)]

    rules: list[ConstraintRule] = [
        NoBackToBackRule(
            rule_id="rule-clinic-rest-gap",
            resource_id="*",
            min_gap_slots=2,
            hard=True,
            source_text="All clinicians require at least 2 shift slots of rest between shifts",
        ),
        MaxTasksRule(
            rule_id="rule-clinic-max-4",
            resource_id="*",
            max_tasks=4,
            hard=True,
            source_text="No clinician may work more than 4 shifts per week",
        ),
        AvailabilityRule(
            rule_id="rule-clinic-nora-am-only",
            resource_id="c1",
            allowed_slots=morning_slots,
            hard=True,
            source_text="Dr. Nora Patel can only work Morning shifts",
        ),
        AssignPairRule(
            rule_id="rule-clinic-liam-mon-am",
            kind="REQUIRE_ASSIGNMENT",
            resource_id="c2",
            task_id="s-mon-am",
            hard=True,
            source_text="Liam Chen RN must cover Mon Morning ICU",
        ),
        MaxTasksRule(
            rule_id="rule-clinic-soft-priya-max3",
            resource_id="c3",
            max_tasks=3,
            hard=False,
            weight=20,
            source_text="Prefer Priya Nair RN works at most 3 shifts",
        ),
    ]

    return ScenarioTemplate(
        id="clinic_icu",
        title="Clinic & Nurse Rostering",
        description=(
            "8 ICU/Triage clinicians covering 21 weekly shifts (Morning, Evening, Night) with "
            "mandatory rest intervals and certification matching."
        ),
        domain="clinic",
        slot_labels=slot_labels,
        resources=resources,
        tasks=tasks,
        rules=rules,
        sample_prompts=[
            "Ethan Kim RN cannot work Mon Night ICU",
            "Prefer Grace Okafor RN works at most 2 shifts",
            "Carlos Vega RN can only work Mon-Thu",
            "Dr. Nora Patel must take Mon Night ICU",
        ],
    )


def get_templates() -> list[ScenarioTemplate]:
    """Return all built-in domain templates."""
    return [build_freight_weekly_template(), build_clinic_icu_template()]


def get_template_by_id(template_id: str) -> ScenarioTemplate | None:
    """Look up a built-in template by its ID."""
    for template in get_templates():
        if template.id == template_id:
            return template
    return None
