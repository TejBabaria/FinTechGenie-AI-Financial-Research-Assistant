import re
from typing import Dict, List, Any, Optional, Tuple

OVERALL_FOCUS = {
    "id": "overall",
    "label": "Overall Company Analysis",
}

FOCUS_CATALOG: Dict[str, Dict[str, str]] = {
    "overall": OVERALL_FOCUS,
    # Financial Services / NBFC / Banking / Insurance
    "lending": {"id": "lending", "label": "Lending & Credit Growth"},
    "asset_management": {"id": "asset_management", "label": "Asset Management & Wealth"},
    "payments": {"id": "payments", "label": "Digital Payments & Banking"},
    "insurance": {"id": "insurance", "label": "Insurance Business"},
    "regulatory": {"id": "regulatory", "label": "Regulatory Developments"},
    # Automobile / Manufacturing
    "vehicle_demand": {"id": "vehicle_demand", "label": "Vehicle Demand & Volume Trends"},
    "ev_transition": {"id": "ev_transition", "label": "EV Transition & Mobility"},
    "operating_margins": {"id": "operating_margins", "label": "Operating Margins & Profitability"},
    "competitive_position": {"id": "competitive_position", "label": "Competitive Position"},
    # IT / Software / Tech Services
    "digital_services": {"id": "digital_services", "label": "Digital & Cloud Services"},
    "deal_pipeline": {"id": "deal_pipeline", "label": "Deal Pipeline & Client Demand"},
    # General / Other Resolved Equities
    "revenue_growth": {"id": "revenue_growth", "label": "Revenue Growth & Drivers"},
    "capex_expansion": {"id": "capex_expansion", "label": "Capital Allocation & Expansion"},
}

APPROVED_SECTIONS: List[Dict[str, str]] = [
    {"id": "executive_summary", "label": "Executive Summary"},
    {"id": "business_overview", "label": "Business Overview"},
    {"id": "financial_performance", "label": "Financial Performance"},
    {"id": "valuation", "label": "Valuation"},
    {"id": "recent_developments", "label": "Recent Developments"},
    {"id": "competitive_position", "label": "Competitive Position"},
    {"id": "risks", "label": "Risks"},
    {"id": "outlook", "label": "Outlook"},
    {"id": "sources", "label": "Sources"},
]

APPROVED_SECTION_MAP: Dict[str, str] = {s["id"]: s["label"] for s in APPROVED_SECTIONS}

DEFAULT_SECTIONS_BY_TYPE: Dict[str, List[str]] = {
    "general": [
        "executive_summary",
        "business_overview",
        "financial_performance",
        "recent_developments",
        "risks",
        "outlook",
    ],
    "equity": [
        "executive_summary",
        "financial_performance",
        "recent_developments",
        "competitive_position",
        "risks",
        "outlook",
    ],
    "venture_capital": [
        "executive_summary",
        "business_overview",
        "recent_developments",
        "competitive_position",
        "risks",
        "outlook",
    ],
    "investment_banking": [
        "executive_summary",
        "financial_performance",
        "recent_developments",
        "competitive_position",
        "risks",
    ],
    "market_analysis": [
        "executive_summary",
        "business_overview",
        "recent_developments",
        "competitive_position",
        "outlook",
    ],
}


def _has_word(text: str, words: Tuple[str, ...]) -> bool:
    return any(re.search(rf"\b{re.escape(w)}\b", text) for w in words)


def derive_focuses_from_profile(raw_data: Dict[str, Any]) -> Tuple[str, List[Dict[str, str]]]:
    """
    Deterministically derive supported analysis focuses from a resolved company's
    verified industry (primary) and business description (refinement only).
    """
    industry = (raw_data.get("industry") or "").strip()
    if industry.lower() == "none":
        industry = ""
    ind_lower = industry.lower()
    desc_lower = (raw_data.get("companyProfile", {}).get("companyDescription") or "").lower()
    name_lower = (raw_data.get("companyName") or "").lower()

    # 1. Determine family with verified industry precedence
    family = "general"
    if _has_word(ind_lower, ("software", "it services", "information technology", "consulting", "computer services", "technology")):
        family = "tech"
    elif _has_word(ind_lower, ("auto", "automobile", "automotive", "truck", "trucks", "motorcycles", "vehicles")):
        family = "auto"
    elif _has_word(ind_lower, ("financial services", "consumer financial services", "nbfc", "banking", "bank", "banks", "insurance", "asset management", "capital markets", "finance", "fintech")):
        family = "financial"
    elif not ind_lower:
        # Only inspect description/name for family if industry is absent
        combined = f"{desc_lower} {name_lower}"
        if _has_word(combined, ("software", "it services", "information technology")):
            family = "tech"
        elif _has_word(combined, ("automobiles", "automotive", "trucks", "commercial vehicles", "passenger vehicles")):
            family = "auto"
        elif _has_word(combined, ("financial services", "nbfc", "banking", "insurance", "asset management")):
            family = "financial"

    options: List[Dict[str, str]] = [OVERALL_FOCUS]

    if family == "tech":
        options.append(FOCUS_CATALOG["digital_services"])
        options.append(FOCUS_CATALOG["deal_pipeline"])
        options.append(FOCUS_CATALOG["operating_margins"])
        options.append(FOCUS_CATALOG["competitive_position"])
    elif family == "auto":
        options.append(FOCUS_CATALOG["vehicle_demand"])
        if _has_word(f"{ind_lower} {desc_lower}", ("ev", "electric", "battery", "electrification")):
            options.append(FOCUS_CATALOG["ev_transition"])
        options.append(FOCUS_CATALOG["operating_margins"])
        options.append(FOCUS_CATALOG["competitive_position"])
    elif family == "financial":
        is_insurer = _has_word(ind_lower, ("insurance",))
        is_amc = _has_word(ind_lower, ("asset management", "mutual fund", "wealth"))
        is_lender = _has_word(f"{ind_lower} {desc_lower}", ("lending", "loan", "loans", "credit", "nbfc", "banking", "bank"))

        # Insurers / pure AMCs do not automatically receive lending unless lending is verified
        if is_lender and not (is_insurer and not _has_word(desc_lower, ("lending", "loan", "credit"))):
            options.append(FOCUS_CATALOG["lending"])
        if is_amc or _has_word(desc_lower, ("asset management", "wealth", "mutual fund", "blackrock", "amc")):
            options.append(FOCUS_CATALOG["asset_management"])
        if _has_word(f"{ind_lower} {desc_lower}", ("payment", "payments", "upi", "wallet", "merchant")):
            options.append(FOCUS_CATALOG["payments"])
        if is_insurer or _has_word(desc_lower, ("insurance", "broking", "underwriting")):
            options.append(FOCUS_CATALOG["insurance"])
        options.append(FOCUS_CATALOG["regulatory"])
    else:
        options.append(FOCUS_CATALOG["revenue_growth"])
        options.append(FOCUS_CATALOG["operating_margins"])
        options.append(FOCUS_CATALOG["capex_expansion"])
        options.append(FOCUS_CATALOG["competitive_position"])

    seen = set()
    unique_options = []
    for opt in options:
        if opt["id"] not in seen:
            seen.add(opt["id"])
            unique_options.append(opt)

    return industry, unique_options


def validate_focus_for_options(focus_id: Optional[str], allowed_options: List[Dict[str, str]]) -> Optional[Dict[str, str]]:
    """Return the matching focus dict if valid for the resolved company, else None."""
    fid = (focus_id or "overall").strip()
    for opt in allowed_options:
        if opt["id"] == fid:
            return opt
    return None


def validate_and_normalize_sections(
    sections: Optional[List[str]], report_type: str = "general"
) -> Tuple[List[str], List[str]]:
    """
    Validate section IDs against APPROVED_SECTIONS, deduplicate while preserving
    canonical catalog order, and return (normalized_ids, display_labels).
    """
    if sections is None:
        chosen_ids = DEFAULT_SECTIONS_BY_TYPE.get(report_type, DEFAULT_SECTIONS_BY_TYPE["general"])
    else:
        if len(sections) == 0:
            raise ValueError("Please select at least one approved report section.")
        unknown = [s for s in sections if s not in APPROVED_SECTION_MAP]
        if unknown:
            raise ValueError(
                f"Unsupported section(s): {', '.join(unknown)}. Only approved predefined sections are allowed."
            )
        chosen_set = set(sections)
        chosen_ids = [s["id"] for s in APPROVED_SECTIONS if s["id"] in chosen_set]

    labels = [APPROVED_SECTION_MAP[sid] for sid in chosen_ids]
    return chosen_ids, labels
