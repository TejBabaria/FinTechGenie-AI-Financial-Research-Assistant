from datetime import datetime
from typing import Any, Dict, List, Optional


def _to_float(val: Any) -> Optional[float]:
    if val is None or val == "":
        return None
    try:
        return float(str(val).replace(",", "").strip())
    except (ValueError, TypeError):
        return None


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
    current_unit: str = "INR Cr",
    prior_unit: str = "INR Cr",
    current_basis: str = "Consolidated",
    prior_basis: str = "Consolidated",
) -> Dict[str, Any]:
    """
    Deterministically compute YoY percentage change, rejecting incompatible
    periods, units, or reporting bases.
    """
    if current_val is None or prior_val is None:
        return {"value": None, "compatible": False, "reason": "Missing current or prior value."}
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
    retrieved_at = datetime.utcnow().strftime("%Y-%m-%dT%H:%M:%SZ")
    snapshot: Dict[str, Any] = {
        "company_identity": {"query": query, "company_name": query, "nse_symbol": "", "bse_code": "", "isin": ""},
        "quote": {},
        "metrics": [],
        "ratios": {},
        "data_gaps": [],
        "sources": [],
        "retrieved_at": retrieved_at,
    }

    raw: Dict[str, Any] = {}
    quote_date = retrieved_at[:10]
    if stock_docs:
        first = stock_docs[0]
        raw = first.get("raw_data") or {}
        md = first.get("metadata") or {}
        quote_date = str(md.get("date") or quote_date)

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

        cur_price = raw.get("currentPrice") or {}
        nse_price = _to_float(cur_price.get("NSE") if isinstance(cur_price, dict) else cur_price)
        bse_price = _to_float(cur_price.get("BSE") if isinstance(cur_price, dict) else None)
        reusable = raw.get("stockDetailsReusableData") or {}
        market_cap = _to_float(reusable.get("marketCap") or raw.get("marketCap"))
        pe_ratio = _to_float(reusable.get("peRatio") or raw.get("peRatio"))

        source_url = f"https://www.nseindia.com/get-quotes/equity?symbol={nse}" if nse else "https://stock.indianapi.in"
        snapshot["quote"] = {
            "nse_price": nse_price,
            "bse_price": bse_price,
            "currency": "INR",
            "market_cap_cr": market_cap,
            "pe_trailing": pe_ratio,
            "year_high": _to_float(raw.get("yearHigh")),
            "year_low": _to_float(raw.get("yearLow")),
            "as_of_date": quote_date,
            "retrieved_at": retrieved_at,
            "source_url": source_url,
        }
        snapshot["sources"].append({
            "source": "Indian Stock API",
            "title": f"{cname} Quote & Financial Statements",
            "url": source_url,
            "date": quote_date,
        })

        financials = raw.get("financials") or []
        annuals = [f for f in financials if str(f.get("Type", "")).lower() == "annual"]
        quarterlies = [f for f in financials if str(f.get("Type", "")).lower() == "quarterly"]

        if not quarterlies:
            latest_end = annuals[0].get("EndDate", "unknown") if annuals else "unknown"
            snapshot["data_gaps"].append(
                f"Quarterly financial statements (e.g., Q1/Q2 FY27) are not present in the automated market-data feed; only Annual statements through {latest_end} are available."
            )

        if annuals:
            cur_stmt = annuals[0]
            cur_fy = f"FY{cur_stmt.get('FiscalYear', '')}"
            cur_end = str(cur_stmt.get("EndDate") or quote_date)
            cur_inc = _extract_statement_items(cur_stmt, "INC")
            cur_bal = _extract_statement_items(cur_stmt, "BAL")

            rev_cur = cur_inc.get("TotalRevenue") or cur_inc.get("Revenue")
            pat_cur = cur_inc.get("NetIncome") or cur_inc.get("NetIncomeAfterTaxes")
            debt_cur = cur_bal.get("TotalDebt")
            eq_cur = cur_bal.get("TotalEquity")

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
                        "unit": "INR Cr",
                        "fiscal_period": f"{cur_fy} Annual (ended {cur_end})",
                        "basis": "Consolidated",
                        "source_url": source_url,
                        "as_of_date": cur_end,
                    })

            if debt_cur is not None and eq_cur:
                snapshot["ratios"]["debt_to_equity"] = {
                    "value": round(debt_cur / eq_cur, 3),
                    "unit": "x",
                    "fiscal_period": f"{cur_fy} Annual (ended {cur_end})",
                    "basis": "Consolidated",
                }
            if pat_cur is not None and rev_cur:
                snapshot["ratios"]["net_profit_margin_pct"] = {
                    "value": round((pat_cur / rev_cur) * 100.0, 2),
                    "unit": "%",
                    "fiscal_period": f"{cur_fy} Annual (ended {cur_end})",
                    "basis": "Consolidated",
                }

            if len(annuals) >= 2:
                prev_stmt = annuals[1]
                prev_fy = f"FY{prev_stmt.get('FiscalYear', '')}"
                prev_end = str(prev_stmt.get("EndDate") or "")
                prev_inc = _extract_statement_items(prev_stmt, "INC")
                rev_prev = prev_inc.get("TotalRevenue") or prev_inc.get("Revenue")
                pat_prev = prev_inc.get("NetIncome") or prev_inc.get("NetIncomeAfterTaxes")

                for m_name, p_val in (("Prior Total Revenue", rev_prev), ("Prior Net Income (PAT)", pat_prev)):
                    if p_val is not None:
                        snapshot["metrics"].append({
                            "metric": m_name,
                            "value": round(p_val, 2),
                            "unit": "INR Cr",
                            "fiscal_period": f"{prev_fy} Annual (ended {prev_end})",
                            "basis": "Consolidated",
                            "source_url": source_url,
                            "as_of_date": prev_end,
                        })

                rev_yoy = compute_yoy_growth(rev_cur, rev_prev, "Annual", "Annual")
                pat_yoy = compute_yoy_growth(pat_cur, pat_prev, "Annual", "Annual")
                if rev_yoy["compatible"]:
                    snapshot["ratios"]["revenue_yoy_pct"] = {
                        "value": rev_yoy["value"],
                        "unit": "%",
                        "comparison": f"{cur_fy} vs {prev_fy} Annual",
                    }
                if pat_yoy["compatible"]:
                    snapshot["ratios"]["pat_yoy_pct"] = {
                        "value": pat_yoy["value"],
                        "unit": "%",
                        "comparison": f"{cur_fy} vs {prev_fy} Annual",
                    }
    else:
        snapshot["data_gaps"].append("No live stock/financial-statement feed was available for this query.")

    if news_docs:
        for nd in news_docs[:8]:
            md = nd.get("metadata") or {}
            url = str(md.get("url") or "").strip()
            if url:
                snapshot["sources"].append({
                    "source": md.get("source") or "News",
                    "title": md.get("title") or "News Article",
                    "url": url,
                    "date": str(md.get("published_at") or md.get("date") or "")[:10],
                })

    return snapshot


def format_snapshot_for_prompt(snapshot: Optional[Dict[str, Any]]) -> str:
    if not snapshot:
        return ""
    ci = snapshot.get("company_identity") or {}
    q = snapshot.get("quote") or {}
    lines = [
        f"[VERIFIED FINANCIAL FACTS SNAPSHOT — {ci.get('company_name', '')} | NSE: {ci.get('nse_symbol', 'N/A')} | BSE: {ci.get('bse_code', 'N/A')}]",
    ]
    if ci.get("subsidiary_note"):
        lines.append(f"- Entity Note: {ci['subsidiary_note']}")
    if q:
        lines.append(
            f"- Spot Quote (As of {q.get('as_of_date', 'N/A')}): NSE ₹{q.get('nse_price')} | "
            f"Market Cap: ₹{q.get('market_cap_cr')} Cr | Trailing P/E: {q.get('pe_trailing')}x | "
            f"52W High: ₹{q.get('year_high')} | 52W Low: ₹{q.get('year_low')}"
        )
    for m in snapshot.get("metrics", []):
        lines.append(
            f"- {m['metric']}: {m['value']} {m['unit']} ({m['fiscal_period']}, {m['basis']}, as of {m['as_of_date']})"
        )
    ratios = snapshot.get("ratios") or {}
    for r_key, r_val in ratios.items():
        lines.append(f"- Deterministic {r_key}: {r_val.get('value')}{r_val.get('unit', '')} ({r_val.get('comparison') or r_val.get('fiscal_period', '')})")
    for gap in snapshot.get("data_gaps", []):
        lines.append(f"- DATA GAP: {gap}")
    lines.append(
        "STRICT PROSE RULES: Never describe positive YoY growth as 'moderation' or 'decline'. "
        "Never write ambiguous slash-year labels like '2025/2026'. "
        "Distinguish Annual historical figures from missing Quarterly results."
    )
    return "\n".join(lines)
