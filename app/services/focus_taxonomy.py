from typing import Dict, List, Any, Optional, Tuple

OVERALL_FOCUS = {
    "id": "overall",
    "label": "Overall Company Analysis",
}

FOCUS_CATALOG: Dict[str, Dict[str, str]] = {
    "overall": OVERALL_FOCUS,
    # Financial Services / NBFC / Banking
    "lending": {"id": "lending", "label": "Lending & Credit Growth"},
    "asset_management": {"id": "asset_management", "label": "Asset Management & Wealth"},
    "payments": {"id": "payments", "label": "Digital Payments & Banking"},
    "insurance": {"id": "insurance", "label": "Insurance Distribution"},
    "regulatory": {"id": "regulatory", "label": "Regulatory Developments"},
    # Automobile / Manufacturing
    "vehicle_demand": {"id": "vehicle_demand", "label": "Vehicle Demand & Volume Trends"},
    "ev_transition": {"id": "ev_transition", "label": "EV Transition & Mobility"},
    "operating_margins": {"id": "operating_margins", "label": "Operating Margins & Profitability"},
    "competitive_position": {"id": "competitive_position", "label": "Competitive Position"},
    # IT / Software / Telecom
    "digital_services": {"id": "digital_services", "label": "Digital & Cloud Services"},
    "deal_pipeline": {"id": "deal_pipeline", "label": "Deal Pipeline & Client Demand"},
    # General / Other Resolved Equities
    "revenue_growth": {"id": "revenue_growth", "label": "Revenue Growth & Drivers"},
    "capex_expansion": {"id": "capex_expansion", "label": "Capital Allocation & Expansion"},
}


def derive_focuses_from_profile(raw_data: Dict[str, Any]) -> Tuple[str, List[Dict[str, str]]]:
    """
    Deterministically derive supported analysis focuses from a resolved company's
    verified industry and business description.
    """
    industry = (raw_data.get("industry") or "").strip()
    if industry.lower() == "none":
        industry = ""
    desc = (raw_data.get("companyProfile", {}).get("companyDescription") or "").lower()
    name = (raw_data.get("companyName") or "").lower()
    combined = f"{industry.lower()} {desc} {name}"

    options: List[Dict[str, str]] = [OVERALL_FOCUS]

    # Financial services / NBFC / Banking / Insurance
    if any(k in combined for k in ("nbfc", "financial service", "finance", "banking", "bank", "lending", "credit", "investment")):
        if any(k in combined for k in ("lend", "loan", "credit", "nbfc", "financier")):
            options.append(FOCUS_CATALOG["lending"])
        if any(k in combined for k in ("asset management", "wealth", "mutual fund", "blackrock", "amc")):
            options.append(FOCUS_CATALOG["asset_management"])
        if any(k in combined for k in ("payment", "upi", "wallet", "merchant")):
            options.append(FOCUS_CATALOG["payments"])
        if any(k in combined for k in ("insurance", "broking", "life", "general insurance")):
            options.append(FOCUS_CATALOG["insurance"])
        options.append(FOCUS_CATALOG["regulatory"])
        # Ensure at least lending & regulatory for financial services if description was brief
        if len(options) == 2:
            options.insert(1, FOCUS_CATALOG["lending"])

    # Automobile / Auto & Truck Manufacturers
    elif any(k in combined for k in ("auto", "vehicle", "motor", "truck", "car", "two-wheeler", "mobility")):
        options.append(FOCUS_CATALOG["vehicle_demand"])
        if any(k in combined for k in ("ev", "electric", "battery", "clean")):
            options.append(FOCUS_CATALOG["ev_transition"])
        options.append(FOCUS_CATALOG["operating_margins"])
        options.append(FOCUS_CATALOG["competitive_position"])

    # IT / Software / Tech Services
    elif any(k in combined for k in ("software", "it services", "information technology", "consulting", "cloud")):
        options.append(FOCUS_CATALOG["digital_services"])
        options.append(FOCUS_CATALOG["deal_pipeline"])
        options.append(FOCUS_CATALOG["operating_margins"])
        options.append(FOCUS_CATALOG["competitive_position"])

    # Other resolved equities
    else:
        options.append(FOCUS_CATALOG["revenue_growth"])
        options.append(FOCUS_CATALOG["operating_margins"])
        options.append(FOCUS_CATALOG["capex_expansion"])
        options.append(FOCUS_CATALOG["competitive_position"])

    # Deduplicate preserving order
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
