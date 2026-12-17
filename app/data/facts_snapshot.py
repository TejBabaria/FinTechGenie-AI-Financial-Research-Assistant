import re
from datetime import datetime
from typing import Any, Dict, List, Optional


def _to_float(val: Any) -> Optional[float]:
    if val is None or val == "":
        return None
    try:
        return float(str(val).replace(",", "").strip())
    except (ValueError, TypeError):
        return None


def _first_present(mapping: Dict[str, Any], *keys: str) -> Any:
    for k in keys:
        if k in mapping and mapping[k] is not None and mapping[k] != "":
            return mapping[k]
    return None


def _first_float(mapping: Dict[str, Any], *keys: str) -> Optional[float]:
    for k in keys:
        if k in mapping:
            v = _to_float(mapping[k])
            if v is not None:
                return v
    return None


def _parse_fy_int(stmt: Dict[str, Any]) -> Optional[int]:
    raw_fy = str(stmt.get("FiscalYear") or "").strip()
    m = re.search(r"(\d{4})", raw_fy)
    if m:
        return int(m.group(1))
    end_date = str(stmt.get("EndDate") or "").strip()
    m2 = re.match(r"^(\d{4})-", end_date)
    return int(m2.group(1)) if m2 else None


def _extract_basis(stmt: Dict[str, Any], raw: Dict[str, Any]) -> str:
    val = _first_present(stmt, "Basis", "basis", "reportingBasis", "ReportingBasis")
    if val is None:
        val = _first_present(raw, "reportingBasis", "ReportingBasis", "basis")
    if val is None:
        return "Unknown"
    low = str(val).strip().lower()
    if "consol" in low:
        return "Consolidated"
    if "stand" in low:
        return "Standalone"
    return str(val).strip()


def _extract_unit(stmt: Dict[str, Any], raw: Dict[str, Any]) -> str:
    val = _first_present(stmt, "Unit", "unit", "currencyUnit", "CurrencyUnit")
    if val is None:
        val = _first_present(raw, "financialUnit", "unit", "currencyUnit")
    if val is None:
        return "Unknown"
    return str(val).strip()


def _extract_statement_items(stmt: Dict[str, Any], section: str) -> Dict[str, float]:
    out: Dict[str, float] = {}
    fmap = stmt.get("stockFinancialMap") or {}
    for item in fmap.get(section, []) or []:
        key = item.get("key")
        val = _to_float(item.get("value"))
        if key and val is not None:
            out[key] = val
    return out


def compute_yoy_growth(
    current_val: Optional[float],
    prior_val: Optional[float],
    current_type: str,
    prior_type: str,
    current_unit: str = "Unknown",
    prior_unit: str = "Unknown",
    current_basis: str = "Unknown",
    prior_basis: str = "Unknown",
) -> Dict[str, Any]:
    """
    Deterministically compute YoY percentage change, rejecting incompatible
    periods, units, or reporting bases.
    """
    if current_val is None or prior_val is None:
        return {"value": None, "compatible": False, "reason": "Missing current or prior value."}
    if not current_unit or current_unit.strip().lower() == "unknown" or not prior_unit or prior_unit.strip().lower() == "unknown":
        return {"value": None, "compatible": False, "reason": "Reporting unit is unknown."}
    if not current_basis or current_basis.strip().lower() == "unknown" or not prior_basis or prior_basis.strip().lower() == "unknown":
        return {"value": None, "compatible": False, "reason": "Reporting basis is unknown."}
    if current_type != prior_type:
        return {
            "value": None,
            "compatible": False,
            "reason": f"Incompatible period types: {current_type} vs {prior_type}.",
        }
    if current_unit != prior_unit:
        return {
            "value": None,
            "compatible": False,
            "reason": f"Incompatible units: {current_unit} vs {prior_unit}.",
        }
    if current_basis != prior_basis:
        return {
            "value": None,
            "compatible": False,
            "reason": f"Incompatible reporting bases: {current_basis} vs {prior_basis}.",
        }
    if prior_val == 0:
        return {"value": None, "compatible": False, "reason": "Prior-period baseline is zero."}

    pct = round(((current_val - prior_val) / abs(prior_val)) * 100.0, 2)
    return {"value": pct, "compatible": True, "reason": ""}


def build_financial_facts_snapshot(
    query: str,
    stock_docs: Optional[List[Dict[str, Any]]] = None,
    news_docs: Optional[List[Dict[str, Any]]] = None,
) -> Dict[str, Any]:
    """
    Build a deterministic, source-attributed financial-facts snapshot shared by
    ReportGenerator and Conversational RAG (/chat). Never invents unverified figures.
    """
    now_utc = datetime.utcnow().strftime("%Y-%m-%dT%H:%M:%SZ")
    snapshot: Dict[str, Any] = {
        "company_identity": {"query": query, "company_name": query, "nse_symbol": "", "bse_code": "", "isin": ""},
        "quote": {},
        "metrics": [],
        "ratios": {},
        "data_gaps": [],
        "sources": [],
        "retrieved_at": now_utc,
    }

    raw: Dict[str, Any] = {}
    md: Dict[str, Any] = {}
    if stock_docs:
        first = stock_docs[0]
        raw = first.get("raw_data") or {}
        md = first.get("metadata") or {}

    retrieved_at = str(md.get("retrieved_at") or now_utc)
    snapshot["retrieved_at"] = retrieved_at

    if raw:
        cp = raw.get("companyProfile") or {}
        cname = raw.get("companyName") or query
        nse = cp.get("exchangeCodeNse") or ""
        bse = cp.get("exchangeCodeBse") or ""
        isin = cp.get("isInId") or ""
        snapshot["company_identity"] = {
            "query": query,
            "company_name": cname,
            "nse_symbol": nse,
            "bse_code": bse,
            "isin": isin,
        }
        if "jio" in cname.lower() and "financial" in cname.lower():
            snapshot["company_identity"]["subsidiary_note"] = (
                "Jio Finance Limited (JFL) was renamed Jio Credit Limited (JCL) in official disclosures."
            )

        cur_price = raw.get("currentPrice")
        nse_price = _to_float(cur_price.get("NSE")) if isinstance(cur_price, dict) else _to_float(cur_price)
        bse_price = _to_float(cur_price.get("BSE")) if isinstance(cur_price, dict) else None

        reusable = raw.get("stockDetailsReusableData") or {}
        market_cap = _first_float(reusable, "marketCap")
        if market_cap is None:
            market_cap = _to_float(raw.get("marketCap"))

        pe_definition = None
        pe_ratio = _first_float(reusable, "pPerEBasicExcludingExtraordinaryItemsTTM")
        if pe_ratio is not None:
            pe_definition = "P/E Basic Excluding Extraordinary Items (TTM)"
        else:
            pe_ratio = _first_float(reusable, "pE", "peRatio")
            if pe_ratio is None:
                pe_ratio = _to_float(raw.get("peRatio"))

        quote_observed_at = _first_present(md, "quote_observed_at")
        if quote_observed_at is None:
            quote_observed_at = _first_present(raw, "lastUpdated", "quoteTimestamp")

        provider_url = str(md.get("source_url") or "https://stock.indianapi.in/stock")
        snapshot["quote"] = {
            "nse_price": nse_price,
            "bse_price": bse_price,
            "currency": "INR",
            "market_cap_cr": market_cap,
            "pe_trailing": pe_ratio,
            "pe_definition": pe_definition,
            "year_high": _to_float(raw.get("yearHigh")),
            "year_low": _to_float(raw.get("yearLow")),
            "quote_observed_at": quote_observed_at,
            "retrieved_at": retrieved_at,
            "source_url": provider_url,
        }
        snapshot["sources"].append({
            "source": str(md.get("source") or "Indian Stock API"),
            "title": f"{cname} Quote & Financial Statements (Provider Feed)",
            "url": provider_url,
            "date": str(quote_observed_at or retrieved_at[:10]),
        })

        financials = raw.get("financials") or []
        annuals = [f for f in financials if str(f.get("Type", "")).lower() == "annual"]
        quarterlies = [f for f in financials if str(f.get("Type", "")).lower() == "quarterly"]

        # Sort annuals chronologically descending by (FiscalYear int, EndDate)
        annuals.sort(key=lambda s: (_parse_fy_int(s) or 0, str(s.get("EndDate") or "")), reverse=True)

        if not quarterlies:
            latest_end = annuals[0].get("EndDate", "unknown") if annuals else "unknown"
            snapshot["data_gaps"].append(
                f"Quarterly financial statements (e.g., Q1/Q2 FY27) are not present in the automated market-data feed; only Annual statements through {latest_end} are available."
            )

        if annuals:
            cur_stmt = annuals[0]
            cur_fy_int = _parse_fy_int(cur_stmt)
            cur_fy = f"FY{cur_fy_int}" if cur_fy_int is not None else f"FY{cur_stmt.get('FiscalYear', '')}"
            cur_end = str(cur_stmt.get("EndDate") or "unknown")
            cur_basis = _extract_basis(cur_stmt, raw)
            cur_unit = _extract_unit(cur_stmt, raw)
            cur_inc = _extract_statement_items(cur_stmt, "INC")
            cur_bal = _extract_statement_items(cur_stmt, "BAL")

            rev_cur = _first_float(cur_inc, "TotalRevenue", "Revenue")
            pat_cur = _first_float(cur_inc, "NetIncome", "NetIncomeAfterTaxes")
            debt_cur = _first_float(cur_bal, "TotalDebt")
            eq_cur = _first_float(cur_bal, "TotalEquity")

            for m_name, m_val in (
                ("Total Revenue", rev_cur),
                ("Net Income (PAT)", pat_cur),
                ("Total Debt", debt_cur),
                ("Total Equity", eq_cur),
            ):
                if m_val is not None:
                    snapshot["metrics"].append({
                        "metric": m_name,
                        "value": round(m_val, 2),
                        "unit": cur_unit,
                        "fiscal_period": f"{cur_fy} Annual (ended {cur_end})",
                        "basis": cur_basis,
                        "source_url": provider_url,
                        "as_of_date": cur_end,
                    })

            if debt_cur is not None and eq_cur is not None and eq_cur != 0:
                snapshot["ratios"]["debt_to_equity"] = {
                    "value": round(debt_cur / eq_cur, 3),
                    "unit": "x",
                    "fiscal_period": f"{cur_fy} Annual (ended {cur_end})",
                    "basis": cur_basis,
                }
            if pat_cur is not None and rev_cur is not None and rev_cur != 0:
                snapshot["ratios"]["net_profit_margin_pct"] = {
                    "value": round((pat_cur / rev_cur) * 100.0, 2),
                    "unit": "%",
                    "fiscal_period": f"{cur_fy} Annual (ended {cur_end})",
                    "basis": cur_basis,
                }

            # Match only the immediately preceding fiscal year (cur_fy_int - 1)
            prev_stmt = None
            if cur_fy_int is not None:
                for cand in annuals[1:]:
                    if _parse_fy_int(cand) == cur_fy_int - 1:
                        prev_stmt = cand
                        break

            if prev_stmt is None and cur_fy_int is not None:
                snapshot["data_gaps"].append(
                    f"Adjacent prior fiscal year (FY{cur_fy_int - 1}) statement is missing; YoY growth not computed."
                )
            elif prev_stmt is not None:
                prev_fy_int = _parse_fy_int(prev_stmt)
                prev_fy = f"FY{prev_fy_int}" if prev_fy_int is not None else f"FY{prev_stmt.get('FiscalYear', '')}"
                prev_end = str(prev_stmt.get("EndDate") or "unknown")
                prev_basis = _extract_basis(prev_stmt, raw)
                prev_unit = _extract_unit(prev_stmt, raw)
                prev_inc = _extract_statement_items(prev_stmt, "INC")
                rev_prev = _first_float(prev_inc, "TotalRevenue", "Revenue")
                pat_prev = _first_float(prev_inc, "NetIncome", "NetIncomeAfterTaxes")

                for m_name, p_val in (("Prior Total Revenue", rev_prev), ("Prior Net Income (PAT)", pat_prev)):
                    if p_val is not None:
                        snapshot["metrics"].append({
                            "metric": m_name,
                            "value": round(p_val, 2),
                            "unit": prev_unit,
                            "fiscal_period": f"{prev_fy} Annual (ended {prev_end})",
                            "basis": prev_basis,
                            "source_url": provider_url,
                            "as_of_date": prev_end,
                        })

                rev_yoy = compute_yoy_growth(
                    rev_cur, rev_prev, "Annual", "Annual", cur_unit, prev_unit, cur_basis, prev_basis
                )
                pat_yoy = compute_yoy_growth(
                    pat_cur, pat_prev, "Annual", "Annual", cur_unit, prev_unit, cur_basis, prev_basis
                )
                if rev_yoy["compatible"]:
                    snapshot["ratios"]["revenue_yoy_pct"] = {
                        "value": rev_yoy["value"],
                        "unit": "%",
                        "comparison": f"{cur_fy} vs {prev_fy} Annual",
                    }
                else:
                    snapshot["data_gaps"].append(f"Revenue YoY omitted: {rev_yoy['reason']}")

                if pat_yoy["compatible"]:
                    snapshot["ratios"]["pat_yoy_pct"] = {
                        "value": pat_yoy["value"],
                        "unit": "%",
                        "comparison": f"{cur_fy} vs {prev_fy} Annual",
                    }
                else:
                    snapshot["data_gaps"].append(f"PAT YoY omitted: {pat_yoy['reason']}")
    else:
        snapshot["data_gaps"].append("No live stock/financial-statement feed was available for this query.")

    if news_docs:
        for nd in news_docs[:8]:
            md_n = nd.get("metadata") or {}
            url = str(md_n.get("url") or "").strip()
            if url:
                snapshot["sources"].append({
                    "source": md_n.get("source") or "News",
                    "title": md_n.get("title") or "News Article",
                    "url": url,
                    "date": str(md_n.get("published_at") or md_n.get("date") or "")[:10],
                })

    return snapshot


def format_snapshot_for_prompt(snapshot: Optional[Dict[str, Any]]) -> str:
    if not snapshot:
        return ""
    ci = snapshot.get("company_identity") or {}
    q = snapshot.get("quote") or {}
    lines = [
        f"[FINANCIAL FACTS SNAPSHOT (Provider Feed, Unreconciled) — {ci.get('company_name', '')} | NSE: {ci.get('nse_symbol', 'N/A')} | BSE: {ci.get('bse_code', 'N/A')}]",
    ]
    if ci.get("subsidiary_note"):
        lines.append(f"- Entity Note: {ci['subsidiary_note']}")
    if q:
        pe_label = f"Trailing P/E ({q['pe_definition']})" if q.get("pe_definition") else "Trailing P/E"
        lines.append(
            f"- Spot Quote (Quote Observed: {q.get('quote_observed_at') or 'Not provided by feed'} | Retrieved: {q.get('retrieved_at', 'N/A')}): "
            f"NSE ₹{q.get('nse_price')} | Market Cap: ₹{q.get('market_cap_cr')} Cr | {pe_label}: {q.get('pe_trailing')}x | "
            f"52W High: ₹{q.get('year_high')} | 52W Low: ₹{q.get('year_low')}"
        )
    for m in snapshot.get("metrics", []):
        lines.append(
            f"- {m['metric']}: {m['value']} {m['unit']} ({m['fiscal_period']}, Basis: {m['basis']}, as of {m['as_of_date']})"
        )
    ratios = snapshot.get("ratios") or {}
    for r_key, r_val in ratios.items():
        lines.append(
            f"- Deterministic {r_key}: {r_val.get('value')}{r_val.get('unit', '')} ({r_val.get('comparison') or r_val.get('fiscal_period', '')})"
        )
    for gap in snapshot.get("data_gaps", []):
        lines.append(f"- DATA GAP: {gap}")
    lines.append(
        "STRICT PROSE RULES: Never describe positive YoY growth as 'moderation' or 'decline'. "
        "Never write ambiguous slash-year labels like '2025/2026'. "
        "Distinguish Annual historical figures from missing Quarterly results, and do not claim figures are verified against official filings unless filing sources are present."
    )
    return "\n".join(lines)
