"""NL -> ConstraintIR translator with self-healing Pydantic retry and offline fallback."""

import json
import re
from typing import Any, Literal

import httpx
from pydantic import TypeAdapter, ValidationError

from cadence_sat.schemas.ir import (
    AssignPairRule,
    AvailabilityRule,
    ConstraintRule,
    MaxTasksRule,
    NoBackToBackRule,
    Resource,
    Task,
    TranslateRequest,
    TranslateResponse,
)

_RULE_LIST_ADAPTER: TypeAdapter[list[ConstraintRule]] = TypeAdapter(list[ConstraintRule])

_DAY_TO_INDEX: dict[str, int] = {
    "mon": 0,
    "monday": 0,
    "tue": 1,
    "tues": 1,
    "tuesday": 1,
    "wed": 2,
    "wednesday": 2,
    "thu": 3,
    "thur": 3,
    "thurs": 3,
    "thursday": 3,
    "fri": 4,
    "friday": 4,
    "sat": 5,
    "saturday": 5,
    "sun": 6,
    "sunday": 6,
}

_WILDCARD_PATTERNS = (
    "all drivers",
    "every driver",
    "no driver",
    "all clinicians",
    "every clinician",
    "no clinician",
    "all nurses",
    "every nurse",
    "no nurse",
    "everyone",
    "everybody",
    "all resources",
)


def _validate_rule_references(
    rules: list[ConstraintRule],
    resources: list[Resource],
    tasks: list[Task],
) -> None:
    """Ensure LLM-emitted rules reference only valid resource/task IDs and unique rule IDs."""
    resource_ids = {r.id for r in resources}
    task_ids = {t.id for t in tasks}
    seen_rule_ids: set[str] = set()

    for rule in rules:
        if rule.rule_id in seen_rule_ids:
            raise ValueError(f"Duplicate rule_id '{rule.rule_id}' in translated rules.")
        seen_rule_ids.add(rule.rule_id)

        if isinstance(rule, (MaxTasksRule, NoBackToBackRule)):
            if rule.resource_id != "*" and rule.resource_id not in resource_ids:
                raise ValueError(
                    f"Rule '{rule.rule_id}' references unknown resource_id '{rule.resource_id}'."
                )
        elif rule.resource_id not in resource_ids:
            raise ValueError(
                f"Rule '{rule.rule_id}' references unknown resource_id '{rule.resource_id}'."
            )

        if isinstance(rule, AssignPairRule) and rule.task_id not in task_ids:
            raise ValueError(
                f"Rule '{rule.rule_id}' references unknown task_id '{rule.task_id}'."
            )


def _match_resource_id(
    clause_lower: str,
    resources: list[Resource],
    allow_wildcard: bool,
) -> str | None:
    """Find a matching resource ID (or '*') in a natural-language clause."""
    if allow_wildcard and any(pat in clause_lower for pat in _WILDCARD_PATTERNS):
        return "*"

    # Prefer longest name/id match first to avoid partial collisions
    candidates: list[tuple[int, str]] = []
    for res in resources:
        res_id_lower = res.id.lower()
        res_name_lower = res.name.lower()
        if re.search(rf"\b{re.escape(res_id_lower)}\b", clause_lower):
            candidates.append((len(res_id_lower) + 100, res.id))
        if res_name_lower in clause_lower:
            candidates.append((len(res_name_lower) + 50, res.id))
        # Match stripped title/role tokens (e.g., "Sam" from "Driver Sam")
        tokens = [
            tok
            for tok in re.split(r"[\s.]+", res_name_lower)
            if tok and tok not in {"driver", "dr", "rn", "mr", "ms"} and len(tok) >= 3
        ]
        for tok in tokens:
            if re.search(rf"\b{re.escape(tok)}\b", clause_lower):
                candidates.append((len(tok), res.id))

    if not candidates:
        return None
    candidates.sort(key=lambda item: item[0], reverse=True)
    return candidates[0][1]


def _match_task(clause_lower: str, tasks: list[Task]) -> Task | None:
    """Find a matching Task by ID or name in a natural-language clause."""
    candidates: list[tuple[int, Task]] = []
    for task in tasks:
        tid_lower = task.id.lower()
        tname_lower = task.name.lower()
        if re.search(rf"\b{re.escape(tid_lower)}\b", clause_lower):
            candidates.append((len(tid_lower) + 100, task))
        if tname_lower in clause_lower:
            candidates.append((len(tname_lower) + 50, task))
        # Match full stripped day+shift/route phrases when exact tokens appear
        words = [w for w in re.split(r"\s+", tname_lower) if len(w) >= 2]
        if words and all(re.search(rf"\b{re.escape(w)}\b", clause_lower) for w in words):
            candidates.append((sum(len(w) for w in words), task))

    if not candidates:
        return None
    candidates.sort(key=lambda item: item[0], reverse=True)
    return candidates[0][1]


def _extract_allowed_slots(clause_lower: str, tasks: list[Task]) -> list[int]:
    """Extract discrete slot indices from day ranges, day names, or shift words."""
    max_slot = max((t.slot for t in tasks), default=6)
    is_tri_shift = max_slot >= 10  # Clinic 7x3=21 slots vs Freight 0..6

    # Check explicit numeric slot list: e.g. "slots 0, 1, 2" or "slots 0-2"
    explicit_range = re.search(r"slots?\s+(\d+)\s*[-–to]+\s*(\d+)", clause_lower)
    if explicit_range:
        start = int(explicit_range.group(1))
        end = int(explicit_range.group(2))
        if start <= end:
            return list(range(start, end + 1))

    explicit_nums = re.search(r"slots?\s+([\d,\s]+)", clause_lower)
    if explicit_nums:
        nums = [int(n) for n in re.findall(r"\d+", explicit_nums.group(1))]
        if nums:
            return sorted(set(nums))

    # Day range like Mon-Wed or Thu-Sun
    days: set[int] = set()
    day_pattern = (
        r"\b(mon(?:day)?|tue(?:s|sday)?|wed(?:nesday)?|thu(?:r|rs|rsday)?|"
        r"fri(?:day)?|sat(?:urday)?|sun(?:day)?)\b"
    )
    range_match = re.search(
        rf"{day_pattern}\s*(?:-|–|to|through)\s*{day_pattern}",
        clause_lower,
    )
    if range_match:
        d_start = _DAY_TO_INDEX[range_match.group(1)]
        d_end = _DAY_TO_INDEX[range_match.group(2)]
        if d_start <= d_end:
            days.update(range(d_start, d_end + 1))
        else:
            days.update(range(d_start, 7))
            days.update(range(0, d_end + 1))
    else:
        for match in re.finditer(day_pattern, clause_lower):
            days.add(_DAY_TO_INDEX[match.group(1)])

    shift_offsets: list[int] = []
    if re.search(r"\b(morning|am)\b", clause_lower):
        shift_offsets.append(0)
    if re.search(r"\b(evening|pm|afternoon)\b", clause_lower):
        shift_offsets.append(1)
    if re.search(r"\b(night|overnight)\b", clause_lower):
        shift_offsets.append(2)

    if not is_tri_shift:
        return sorted(days)

    target_days = sorted(days) if days else list(range(7))
    target_offsets = shift_offsets if shift_offsets else [0, 1, 2]
    if not days and not shift_offsets:
        return []
    return sorted(day * 3 + offset for day in target_days for offset in target_offsets)


def deterministic_parse_rules(request: TranslateRequest) -> TranslateResponse:
    """Deterministically compile common NL scheduling constraints into ConstraintIR."""
    raw_clauses = re.split(r"[;\n]+|(?<!Dr)(?<!Mr)(?<!Ms)\.\s+", request.natural_language)
    clauses = [c.strip().rstrip(".") for c in raw_clauses if c.strip()]

    rules: list[ConstraintRule] = []
    warnings: list[str] = []

    for idx, clause in enumerate(clauses, start=1):
        low = clause.lower()
        is_soft = any(kw in low for kw in ("prefer", "ideally", "try to", "soft", "if possible"))
        hard = not is_soft
        weight = 15 if is_soft else 10
        rule_id = f"nl-rule-{idx}"

        # 1. NO_BACK_TO_BACK
        if any(
            kw in low
            for kw in ("back-to-back", "back to back", "consecutive", "rest between", "slot gap")
        ):
            res_id = _match_resource_id(low, request.resources, allow_wildcard=True) or "*"
            gap_match = re.search(r"(\d+)\s*(?:day|slot|shift)", low)
            gap = int(gap_match.group(1)) if gap_match else 1
            gap = max(1, min(10, gap))
            rules.append(
                NoBackToBackRule(
                    rule_id=rule_id,
                    resource_id=res_id,
                    min_gap_slots=gap,
                    hard=hard,
                    weight=weight,
                    source_text=clause,
                )
            )
            continue

        # 2. MAX_TASKS
        max_match = re.search(
            r"(?:at most|max(?:imum)?|no more than|up to)\s+(\d+)\s*"
            r"(?:routes?|shifts?|tasks?|assignments?)?"
            r"|(\d+)\s*(?:routes?|shifts?|tasks?|assignments?)?\s+max(?:imum)?\b",
            low,
        )
        if max_match:
            max_res_id = _match_resource_id(low, request.resources, allow_wildcard=True)
            if max_res_id is None:
                warnings.append(f"Could not identify a resource in clause: '{clause}'.")
                continue
            max_val_str = max_match.group(1) or max_match.group(2)
            max_val = int(max_val_str)
            rules.append(
                MaxTasksRule(
                    rule_id=rule_id,
                    resource_id=max_res_id,
                    max_tasks=max_val,
                    hard=hard,
                    weight=weight,
                    source_text=clause,
                )
            )
            continue

        # 3. Specific Task Pair (REQUIRE_ASSIGNMENT / FORBID_ASSIGNMENT)
        matched_task = _match_task(low, request.tasks)
        matched_res = _match_resource_id(low, request.resources, allow_wildcard=False)
        is_negative = any(
            kw in low
            for kw in (
                "cannot",
                "can't",
                "cant",
                "forbid",
                "never",
                "must not",
                "not work",
                "not take",
            )
        )
        is_positive = any(kw in low for kw in ("must", "require", "needs to", "has to", "assign"))

        if matched_task is not None and matched_res is not None and (is_negative or is_positive):
            pair_kind: Literal["REQUIRE_ASSIGNMENT", "FORBID_ASSIGNMENT"] = (
                "FORBID_ASSIGNMENT" if is_negative else "REQUIRE_ASSIGNMENT"
            )
            rules.append(
                AssignPairRule(
                    rule_id=rule_id,
                    kind=pair_kind,
                    resource_id=matched_res,
                    task_id=matched_task.id,
                    hard=hard,
                    weight=weight,
                    source_text=clause,
                )
            )
            continue

        # 4. AVAILABILITY
        if matched_res is not None and any(
            kw in low for kw in ("only work", "available", "only take", "only cover", "cannot work")
        ):
            slots = _extract_allowed_slots(low, request.tasks)
            if "cannot work" in low and slots:
                all_slots = sorted({t.slot for t in request.tasks})
                slots = [s for s in all_slots if s not in set(slots)]
            if slots:
                rules.append(
                    AvailabilityRule(
                        rule_id=rule_id,
                        resource_id=matched_res,
                        allowed_slots=slots,
                        hard=hard,
                        weight=weight,
                        source_text=clause,
                    )
                )
                continue

        warnings.append(
            f"Skipped clause '{clause}': no matching resource, task, or supported rule pattern."
        )

    return TranslateResponse(
        rules=rules,
        warnings=warnings,
        compiler_mode="deterministic_fallback",
        retries_used=0,
    )


class RuleTranslator:
    """Translates natural language into strict ConstraintIR via LLM or offline fallback."""

    def __init__(
        self,
        *,
        base_url: str = "",
        api_key: str = "",
        model: str = "llama-3.1-8b-instant",
        http_client: httpx.AsyncClient | None = None,
        max_retries: int = 2,
    ) -> None:
        self.base_url = base_url.strip().rstrip("/")
        self.api_key = api_key.strip()
        self.model = model.strip()
        self.http_client = http_client
        self.max_retries = max_retries

    def _build_system_prompt(self, request: TranslateRequest) -> str:
        """Build the strict JSON-schema prompt grounding resource and task IDs."""
        resources_json = json.dumps(
            [{"id": r.id, "name": r.name, "skills": r.skills} for r in request.resources]
        )
        tasks_json = json.dumps(
            [{"id": t.id, "name": t.name, "slot": t.slot} for t in request.tasks]
        )
        return (
            "You are the CadenceSAT ConstraintIR compiler. Convert the user's scheduling rules "
            "into a JSON object with keys 'rules' (list) and 'warnings' (list of strings). "
            "NEVER output a schedule or assignments.\n"
            "Allowed rule schemas (discriminated by 'kind'):\n"
            "1. AVAILABILITY: {rule_id, kind:'AVAILABILITY', resource_id, allowed_slots:int[], "
            "hard:bool, weight:1..100, source_text}\n"
            "2. MAX_TASKS: {rule_id, kind:'MAX_TASKS', resource_id (or '*'), max_tasks:int>=0, "
            "hard:bool, weight:1..100, source_text}\n"
            "3. REQUIRE_ASSIGNMENT / FORBID_ASSIGNMENT: {rule_id, kind, resource_id, task_id, "
            "hard:bool, weight:1..100, source_text}\n"
            "4. NO_BACK_TO_BACK: {rule_id, kind:'NO_BACK_TO_BACK', resource_id (or '*'), "
            "min_gap_slots:1..10, hard:bool, weight:1..100, source_text}\n"
            f"Valid resources: {resources_json}\n"
            f"Valid tasks: {tasks_json}\n"
            "Use exact IDs from above. Set hard=false for preferences ('prefer', 'ideally'). "
            "Respond with strict JSON only."
        )

    async def translate(self, request: TranslateRequest) -> TranslateResponse:
        """Compile natural language into validated ConstraintIR rules."""
        if not self.api_key and self.http_client is None:
            return deterministic_parse_rules(request)

        messages: list[dict[str, str]] = [
            {"role": "system", "content": self._build_system_prompt(request)},
            {"role": "user", "content": request.natural_language},
        ]

        endpoint = f"{self.base_url}/chat/completions"
        headers = {
            "Authorization": f"Bearer {self.api_key}",
            "Content-Type": "application/json",
        }

        owns_client = self.http_client is None
        client = self.http_client or httpx.AsyncClient(timeout=15.0)
        last_error = ""

        try:
            for attempt in range(self.max_retries + 1):
                payload: dict[str, Any] = {
                    "model": self.model,
                    "messages": messages,
                    "temperature": 0.0,
                    "response_format": {"type": "json_object"},
                }
                response = await client.post(endpoint, headers=headers, json=payload)
                response.raise_for_status()
                body = response.json()
                raw_content = str(body["choices"][0]["message"]["content"])

                try:
                    parsed = json.loads(raw_content)
                    if not isinstance(parsed, dict) or "rules" not in parsed:
                        raise ValueError("JSON root must be an object containing a 'rules' array.")
                    rules = _RULE_LIST_ADAPTER.validate_python(parsed["rules"])
                    _validate_rule_references(rules, request.resources, request.tasks)
                    raw_warnings = parsed.get("warnings", [])
                    warnings = (
                        [str(w) for w in raw_warnings] if isinstance(raw_warnings, list) else []
                    )
                    return TranslateResponse(
                        rules=rules,
                        warnings=warnings,
                        compiler_mode="llm",
                        retries_used=attempt,
                    )
                except (json.JSONDecodeError, ValidationError, ValueError, KeyError) as exc:
                    last_error = str(exc)
                    if attempt < self.max_retries:
                        messages.append({"role": "assistant", "content": raw_content})
                        messages.append(
                            {
                                "role": "user",
                                "content": (
                                    "Your previous JSON failed Pydantic/schema validation with "
                                    f"error:\n{last_error}\nReturn corrected strict JSON only."
                                ),
                            }
                        )
        except httpx.HTTPStatusError as exc:
            detail = exc.response.text.strip()[:300]
            fallback = deterministic_parse_rules(request)
            fallback.warnings.insert(
                0,
                f"LLM endpoint HTTP {exc.response.status_code} ({detail}); "
                "used deterministic offline fallback parser.",
            )
            return fallback
        except httpx.HTTPError as exc:
            fallback = deterministic_parse_rules(request)
            fallback.warnings.insert(
                0,
                f"LLM endpoint unavailable ({exc}); used deterministic offline fallback parser.",
            )
            return fallback
        finally:
            if owns_client:
                await client.aclose()

        fallback = deterministic_parse_rules(request)
        fallback.retries_used = self.max_retries
        fallback.warnings.insert(
            0,
            f"LLM output failed validation after {self.max_retries} retries ({last_error}); "
            "used deterministic fallback parser.",
        )
        return fallback
