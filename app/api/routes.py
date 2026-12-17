from fastapi import APIRouter, UploadFile, File, Form, HTTPException
from typing import List, Optional, Dict, Any
from pydantic import BaseModel
from app.services.report_generator import ReportGenerator
from app.services.gemini_service import validate_summary_bullets, sanitize_summary_error
from app.services.focus_taxonomy import (
    OVERALL_FOCUS,
    APPROVED_SECTIONS,
    DEFAULT_SECTIONS_BY_TYPE,
    derive_focuses_from_profile,
    validate_focus_for_options,
    validate_and_normalize_sections,
)
from app.data.indexing import DataIndexer, APPROVED_DOC_TYPES, validate_doc_type
from app.data.data_fetcher import FinancialDataFetcher
from app.data.facts_snapshot import format_snapshot_for_prompt
from datetime import datetime
import asyncio
import os
import json
import re
import sqlite3
import subprocess
import tempfile
import uuid
from dotenv import load_dotenv
from app.core.config import settings

DB_PATH = os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(__file__))), "vittsaar.db")
_summary_locks: Dict[int, asyncio.Lock] = {}

def _get_summary_lock(report_id: int) -> asyncio.Lock:
    if report_id not in _summary_locks:
        _summary_locks[report_id] = asyncio.Lock()
    return _summary_locks[report_id]

def _init_reports_db():
    with sqlite3.connect(DB_PATH) as conn:
        conn.execute("""
            CREATE TABLE IF NOT EXISTS generated_reports (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                query TEXT NOT NULL,
                report_type TEXT NOT NULL,
                structured INTEGER NOT NULL DEFAULT 1,
                content TEXT NOT NULL,
                sources TEXT NOT NULL,
                created_at TEXT NOT NULL
            )
        """)
        existing_cols = {
            row[1] for row in conn.execute("PRAGMA table_info(generated_reports)").fetchall()
        }
        migrations = {
            "summary": "ALTER TABLE generated_reports ADD COLUMN summary TEXT",
            "summary_status": "ALTER TABLE generated_reports ADD COLUMN summary_status TEXT NOT NULL DEFAULT 'pending'",
            "summary_error": "ALTER TABLE generated_reports ADD COLUMN summary_error TEXT",
            "summary_updated_at": "ALTER TABLE generated_reports ADD COLUMN summary_updated_at TEXT",
            "facts_snapshot": "ALTER TABLE generated_reports ADD COLUMN facts_snapshot TEXT",
        }
        for col, stmt in migrations.items():
            if col not in existing_cols:
                conn.execute(stmt)

_init_reports_db()

# Load environment variables
load_dotenv()

# Initialize router and services
router = APIRouter()
report_generator = ReportGenerator()
data_indexer = DataIndexer()
financial_data_fetcher = FinancialDataFetcher()

# Request models
class ReportRequest(BaseModel):
    company_name: Optional[str] = None
    focus: Optional[str] = "overall"
    query: Optional[str] = None
    report_type: str = "general"
    structured: bool = True
    sections: Optional[List[str]] = None
    top_k: Optional[int] = None

class IndexTextRequest(BaseModel):
    text: str
    source: str
    doc_type: str
    date: Optional[str] = None
    metadata: Optional[Dict[str, Any]] = None

def _resolve_build_sha() -> str:
    for env_key in ("RENDER_GIT_COMMIT", "GIT_COMMIT_SHA", "VERCEL_GIT_COMMIT_SHA"):
        val = os.getenv(env_key)
        if val:
            return val.strip()
    try:
        return subprocess.check_output(
            ["git", "rev-parse", "HEAD"],
            cwd=os.path.dirname(os.path.dirname(os.path.dirname(__file__))),
            stderr=subprocess.DEVNULL,
            text=True,
        ).strip()
    except Exception:
        return "unknown"

_BUILD_SHA = _resolve_build_sha()

def get_health_payload() -> Dict[str, Any]:
    return {
        "status": "ok",
        "version": "1.0.0",
        "build_sha": _BUILD_SHA,
        "services": {
            "gemini_configured": bool(settings.GEMINI_API_KEY),
            "pinecone_configured": bool(settings.PINECONE_API_KEY),
            "indian_stock_configured": bool(settings.INDIAN_STOCK_API_KEY),
            "newsapi_configured": bool(settings.NEWS_API_KEY),
            "marketaux_configured": bool(settings.MARKETAUX_API_KEY),
            "retrieval_ready": getattr(report_generator.retrieval_service, "index", None) is not None,
        },
    }

@router.get("/health", response_model=Dict[str, Any])
async def api_health():
    """Health and build-version endpoint without exposing credentials"""
    return get_health_payload()

class ChatRequest(BaseModel):
    message: str
    history: Optional[List[Dict[str, str]]] = None
    active_report: Optional[Dict[str, Any]] = None
    report_id: Optional[int] = None
    top_k: Optional[int] = 5


def _load_saved_report(report_id: int) -> Dict[str, Any]:
    with sqlite3.connect(DB_PATH) as conn:
        conn.row_factory = sqlite3.Row
        r = conn.execute(
            "SELECT id, query, report_type, structured, content, sources, created_at, summary, summary_status, summary_error, facts_snapshot FROM generated_reports WHERE id = ?",
            (report_id,),
        ).fetchone()
    if not r:
        raise HTTPException(status_code=404, detail="Report not found")
    return _row_to_report_dict(r)


def _normalize_report_sources(raw_sources: Any) -> List[Dict[str, Any]]:
    normalized: List[Dict[str, Any]] = []
    seen = set()
    if not isinstance(raw_sources, list):
        return normalized
    for item in raw_sources:
        if isinstance(item, dict):
            src = str(item.get("source") or item.get("source_type") or "Report Source").strip()
            title = str(item.get("title") or src).strip()
            url = str(item.get("url") or "").strip()
            date = str(item.get("date") or item.get("published_at") or "").strip()
        elif isinstance(item, str) and item.strip():
            src = item.strip()
            title = src
            url = ""
            date = ""
        else:
            continue
        dedupe_key = (url.lower(), title.lower())
        if dedupe_key in seen:
            continue
        seen.add(dedupe_key)
        normalized.append({"source": src, "title": title, "url": url, "date": date})
    return normalized


@router.post("/chat", response_model=Dict[str, Any])
async def chat_with_rag(request: ChatRequest):
    """Conversational RAG chat using saved/active report, Pinecone retrieval, and Gemini"""
    try:
        canonical_report: Optional[Dict[str, Any]] = None
        if request.report_id is not None:
            try:
                canonical_report = _load_saved_report(request.report_id)
            except HTTPException:
                # If the DB was reset (e.g. ephemeral container restart) but client
                # supplied the full active_report snapshot, fall back to it;
                # pure report_id-only requests still return 404.
                if request.active_report and request.active_report.get("content"):
                    canonical_report = request.active_report
                else:
                    raise
        elif request.active_report:
            raw_id = request.active_report.get("id")
            if isinstance(raw_id, int):
                try:
                    canonical_report = _load_saved_report(raw_id)
                except HTTPException:
                    canonical_report = request.active_report
            else:
                canonical_report = request.active_report

        company_filter = None
        if canonical_report:
            snap_ci = (canonical_report.get("facts_snapshot") or {}).get("company_identity") or {}
            company_filter = snap_ci.get("company_name") or canonical_report.get("query")
            if company_filter and " - " in str(company_filter):
                company_filter = str(company_filter).split(" - ", 1)[0].strip()

        documents = []
        try:
            documents = await report_generator.retrieval_service.retrieve_relevant_documents(
                request.message,
                top_k=request.top_k,
                company=company_filter,
            )
        except Exception:
            documents = []

        context_parts = [
            f"[RETRIEVED EVIDENCE - {doc.get('source', 'Uploaded Doc')} (date: {doc.get('date', 'unknown')})]: {doc.get('text', '')}"
            for doc in documents
        ]

        report_sources: List[Dict[str, Any]] = []
        active_company_label = ""
        if canonical_report:
            ar_query = canonical_report.get("query", "")
            active_company_label = ar_query
            ar_type = canonical_report.get("report_type", "general")
            ar_date = (canonical_report.get("created_at") or canonical_report.get("as_of_date") or "")[:10]
            ar_content = canonical_report.get("content", "")
            if isinstance(ar_content, dict):
                ar_text = "\n".join([f"## {k}\n{v}" for k, v in ar_content.items()])
            else:
                ar_text = str(ar_content)

            report_sources = _normalize_report_sources(canonical_report.get("sources"))
            if report_sources:
                src_lines = "\n".join(
                    [
                        f"- {s['title']} ({s['source']})"
                        + (f" [Date: {s['date']}]" if s["date"] else "")
                        + (f" URL: {s['url']}" if s["url"] else "")
                        for s in report_sources
                    ]
                )
                sources_block = f"\n\n[ACTIVE REPORT SOURCES & DATES]\n{src_lines}"
            else:
                sources_block = ""

            snapshot_block = format_snapshot_for_prompt(canonical_report.get("facts_snapshot"))
            snapshot_section = f"\n\n{snapshot_block}" if snapshot_block else ""
            context_parts.insert(
                0,
                f"[ACTIVE GENERATED REPORT: {ar_query} | Type: {ar_type} | As of: {ar_date or 'unspecified'}]\n"
                f"{ar_text[:12000]}{snapshot_section}{sources_block}",
            )

        context_text = "\n\n".join(context_parts)
        history_text = ""
        if request.history:
            history_text = "\n".join(
                [f"{m.get('role', 'user').upper()}: {m.get('content', '')}" for m in request.history[-10:]]
            )

        active_scope_rule = (
            f'AUTHORITATIVE REPORT SCOPE: The currently selected report is "{active_company_label}". '
            "Ground your answer strictly in this active report and its listed sources. "
            "If earlier conversation turns mention a different company or report, ignore those earlier turns and do NOT carry over their company or facts.\n"
            if active_company_label
            else ""
        )

        prompt = f"""You are VittSaar, an expert Indian financial analyst and stock market assistant.
Answer the user's question conversationally, clearly, and concisely.
{active_scope_rule}GROUNDING & HONESTY RULES:
1. Explicitly distinguish between: (a) Active Report Facts, (b) Retrieved Evidence, and (c) Unavailable Information.
2. You SHOULD compute exact deterministic calculations (such as YoY growth percentages, margins, or ratios) whenever BOTH required inputs (e.g., current and prior-period figures) are explicitly present in the Active Report or Retrieved Evidence, showing the figures used.
3. If a required input figure, metric, or period is NOT present in the Active Report or Retrieved Evidence, say clearly that it is unavailable rather than guessing or relying on outdated memory.
4. Preserve exact figures, units, dates, and regulatory-approval vs. deal-completion status; cite only URLs/sources actually present in Context.

Conversation History:
{history_text}

Context:
{context_text}

User Question: {request.message}"""

        response = report_generator.gemini_service.model.generate_content(prompt)
        sources: List[Dict[str, Any]] = []
        if canonical_report and canonical_report.get("query"):
            ar_date = (canonical_report.get("created_at") or canonical_report.get("as_of_date") or "")[:10]
            sources.append({
                "source": f"Active Report: {canonical_report.get('query')}",
                "title": canonical_report.get("query"),
                "url": "",
                "date": ar_date,
            })
            sources.extend(report_sources)

        for doc in documents:
            raw_title = doc.get("metadata", {}).get("file_name") or doc.get("source", "")
            clean_title = re.sub(r"^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}_", "", str(raw_title), flags=re.IGNORECASE)
            sources.append({
                "source": doc.get("source", ""),
                "title": clean_title,
                "url": doc.get("metadata", {}).get("url", ""),
                "date": doc.get("date", ""),
                "score": doc.get("score", 0),
            })

        return {
            "reply": response.text,
            "sources": sources,
        }
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Chat error: {str(e)}")

async def _resolve_company_profile(company_name: str) -> Dict[str, Any]:
    clean_name = (company_name or "").strip()
    if not clean_name:
        return {
            "resolved": False,
            "company_name": "",
            "industry": "",
            "focus_options": [],
            "has_evidence": False,
            "message": "Company name cannot be empty.",
        }

    stock_docs = []
    try:
        stock_docs = await financial_data_fetcher.fetch_indian_stock_data([clean_name])
    except Exception:
        stock_docs = []

    if stock_docs and stock_docs[0].get("raw_data", {}).get("companyName"):
        raw = stock_docs[0]["raw_data"]
        resolved_name = raw["companyName"]
        industry, options = derive_focuses_from_profile(raw)
        return {
            "resolved": True,
            "company_name": resolved_name,
            "industry": industry,
            "focus_options": options,
            "has_evidence": True,
            "message": "",
        }

    # Fallback check for non-Indian/unsupported profiles: require actual company-identity match in news or indexed docs
    significant_tokens = [t.lower() for t in clean_name.split() if len(t) >= 3]
    has_news = False
    try:
        news_docs = await financial_data_fetcher.fetch_financial_news(query=clean_name)
        for nd in news_docs[:10]:
            ntext = f"{nd.get('metadata', {}).get('title', '')} {nd.get('text', '')}".lower()
            if clean_name.lower() in ntext or (significant_tokens and all(t in ntext for t in significant_tokens[:2])):
                has_news = True
                break
    except Exception:
        has_news = False

    has_indexed = False
    if not has_news and significant_tokens:
        try:
            idx_docs = await report_generator.retrieval_service.retrieve_relevant_documents(clean_name, top_k=3)
            for d in idx_docs:
                dtext = f"{d.get('source', '')} {d.get('text', '')}".lower()
                if clean_name.lower() in dtext or all(t in dtext for t in significant_tokens[:2]):
                    has_indexed = True
                    break
        except Exception:
            has_indexed = False

    if has_news or has_indexed:
        return {
            "resolved": False,
            "company_name": clean_name,
            "industry": "",
            "focus_options": [OVERALL_FOCUS],
            "has_evidence": True,
            "message": "Company profile not found in Indian equity directory; Overall Company Analysis is available using news/indexed evidence.",
        }

    return {
        "resolved": False,
        "company_name": clean_name,
        "industry": "",
        "focus_options": [],
        "has_evidence": False,
        "message": f"Could not resolve '{clean_name}' to a verified company profile or find supporting financial evidence.",
    }

@router.get("/resolve-company", response_model=Dict[str, Any])
async def resolve_company(company_name: str):
    """Resolve a company name to its verified profile, industry, and supported analysis focuses"""
    return await _resolve_company_profile(company_name)

@router.get("/report-sections", response_model=Dict[str, Any])
async def get_approved_sections():
    """Return approved predefined report sections and defaults by report type"""
    return {
        "sections": APPROVED_SECTIONS,
        "defaults_by_type": DEFAULT_SECTIONS_BY_TYPE,
    }

def _validate_report_content(content_val: Any, structured: bool, expected_sections: Optional[List[str]] = None):
    if structured:
        if not isinstance(content_val, dict) or len(content_val) == 0:
            raise HTTPException(status_code=502, detail="Report generation produced empty output. Please retry.")
        empty_secs = [sec for sec, body in content_val.items() if not isinstance(body, str) or not body.strip()]
        if empty_secs:
            raise HTTPException(
                status_code=502,
                detail=f"Report generation failed to populate section(s): {', '.join(empty_secs)}. Please retry.",
            )
        if expected_sections:
            missing = [s for s in expected_sections if s not in content_val]
            if missing:
                raise HTTPException(
                    status_code=502,
                    detail=f"Report generation omitted requested section(s): {', '.join(missing)}. Please retry.",
                )
    else:
        if not isinstance(content_val, str) or not content_val.strip():
            raise HTTPException(status_code=502, detail="Report generation produced empty output. Please retry.")

def _row_to_report_dict(r: sqlite3.Row) -> Dict[str, Any]:
    content_val = json.loads(r["content"])
    raw_summary = r["summary"] if "summary" in r.keys() else None
    raw_status = r["summary_status"] if "summary_status" in r.keys() and r["summary_status"] else "pending"
    raw_error = r["summary_error"] if "summary_error" in r.keys() else None

    parsed_summary = None
    if raw_summary:
        try:
            parsed_summary = validate_summary_bullets(json.loads(raw_summary), content_val)
        except Exception:
            parsed_summary = None
            if raw_status == "ready":
                raw_status = "failed"
                raw_error = "Stored summary is invalid. Please retry."

    if raw_status == "ready" and not parsed_summary:
        raw_status = "failed"
        raw_error = "Stored summary is empty. Please retry."

    parsed_snapshot = None
    if "facts_snapshot" in r.keys() and r["facts_snapshot"]:
        try:
            parsed_snapshot = json.loads(r["facts_snapshot"])
        except Exception:
            parsed_snapshot = None

    return {
        "id": r["id"],
        "query": r["query"],
        "report_type": r["report_type"],
        "structured": bool(r["structured"]),
        "content": content_val,
        "sources": json.loads(r["sources"]),
        "created_at": r["created_at"],
        "summary": parsed_summary,
        "summary_status": raw_status,
        "summary_error": raw_error,
        "facts_snapshot": parsed_snapshot,
    }

async def _generate_and_persist_summary(report_id: int, force_retry: bool = False) -> Dict[str, Any]:
    lock = _get_summary_lock(report_id)
    async with lock:
        with sqlite3.connect(DB_PATH) as conn:
            conn.row_factory = sqlite3.Row
            r = conn.execute(
                "SELECT id, query, report_type, structured, content, sources, created_at, summary, summary_status, summary_error, summary_updated_at FROM generated_reports WHERE id = ?",
                (report_id,),
            ).fetchone()
        if not r:
            raise HTTPException(status_code=404, detail="Report not found")

        content_val = json.loads(r["content"])
        existing_summary = None
        if r["summary"]:
            try:
                existing_summary = validate_summary_bullets(json.loads(r["summary"]), content_val)
            except Exception:
                existing_summary = None

        if r["summary_status"] == "ready" and existing_summary:
            return {
                "id": report_id,
                "summary": existing_summary,
                "summary_status": "ready",
                "summary_error": None,
            }

        if r["summary_status"] == "generating" and r["summary_updated_at"] and not force_retry:
            try:
                elapsed = (datetime.utcnow() - datetime.fromisoformat(r["summary_updated_at"])).total_seconds()
                if elapsed < 120 and existing_summary:
                    return {
                        "id": report_id,
                        "summary": existing_summary,
                        "summary_status": "ready",
                        "summary_error": None,
                    }
            except Exception:
                pass

        now_iso = datetime.utcnow().isoformat()
        with sqlite3.connect(DB_PATH) as conn:
            conn.execute(
                "UPDATE generated_reports SET summary_status = 'generating', summary_error = NULL, summary_updated_at = ? WHERE id = ?",
                (now_iso, report_id),
            )

        try:
            bullets = await report_generator.gemini_service.generate_quick_summary(
                query=r["query"],
                content=content_val,
                report_type=r["report_type"],
                as_of_date=r["created_at"][:10] if r["created_at"] else "",
            )
            bullets = validate_summary_bullets(bullets, content_val)
            done_iso = datetime.utcnow().isoformat()
            with sqlite3.connect(DB_PATH) as conn:
                conn.execute(
                    "UPDATE generated_reports SET summary = ?, summary_status = 'ready', summary_error = NULL, summary_updated_at = ? WHERE id = ?",
                    (json.dumps(bullets), done_iso, report_id),
                )
            return {
                "id": report_id,
                "summary": bullets,
                "summary_status": "ready",
                "summary_error": None,
            }
        except Exception as exc:
            err_msg = sanitize_summary_error(exc)
            fail_iso = datetime.utcnow().isoformat()
            with sqlite3.connect(DB_PATH) as conn:
                conn.execute(
                    "UPDATE generated_reports SET summary_status = 'failed', summary_error = ?, summary_updated_at = ? WHERE id = ?",
                    (err_msg, fail_iso, report_id),
                )
            return {
                "id": report_id,
                "summary": None,
                "summary_status": "failed",
                "summary_error": err_msg,
            }

# Report generation endpoint
@router.post("/generate-report", response_model=Dict[str, Any])
async def generate_report(request: ReportRequest):
    """Generate a comprehensive research report based on a validated company, focus, and approved sections"""
    raw_company = (request.company_name or "").strip()
    if not raw_company and request.query:
        raw_company = request.query.split(" - ")[0].strip()

    if not raw_company:
        raise HTTPException(status_code=422, detail="Company name cannot be empty.")

    section_ids = None
    section_labels = None
    if request.structured:
        try:
            section_ids, section_labels = validate_and_normalize_sections(
                request.sections, request.report_type
            )
        except ValueError as ve:
            raise HTTPException(status_code=422, detail=str(ve))

    profile = await _resolve_company_profile(raw_company)
    if not profile["has_evidence"]:
        raise HTTPException(status_code=422, detail=profile["message"])

    selected_focus = validate_focus_for_options(request.focus, profile["focus_options"])
    if not selected_focus:
        raise HTTPException(
            status_code=422,
            detail=f"Analysis focus '{request.focus}' is not supported for {profile['company_name']}.",
        )

    effective_query = (
        profile["company_name"]
        if selected_focus["id"] == "overall"
        else f"{profile['company_name']} - {selected_focus['label']}"
    )

    try:
        report = await report_generator.generate_report(
            query=effective_query,
            report_type=request.report_type,
            structured=request.structured,
            sections=section_labels,
            top_k=request.top_k
        )
        content_val = report.get("content")
        _validate_report_content(content_val, request.structured, section_labels)

        created_at = datetime.utcnow().isoformat()
        with sqlite3.connect(DB_PATH) as conn:
            cursor = conn.execute(
                "INSERT INTO generated_reports (query, report_type, structured, content, sources, created_at, summary_status, summary_updated_at, facts_snapshot) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
                (
                    report.get("query", effective_query),
                    report.get("report_type", request.report_type),
                    1 if request.structured else 0,
                    json.dumps(content_val),
                    json.dumps(report.get("sources", [])),
                    created_at,
                    "pending",
                    created_at,
                    json.dumps(report.get("facts_snapshot")) if report.get("facts_snapshot") is not None else None,
                )
            )
            report_id = cursor.lastrowid

        summary_res = await _generate_and_persist_summary(report_id)
        report["id"] = report_id
        report["created_at"] = created_at
        report["focus"] = selected_focus
        report["industry"] = profile.get("industry", "")
        report["summary"] = summary_res["summary"]
        report["summary_status"] = summary_res["summary_status"]
        report["summary_error"] = summary_res["summary_error"]
        if section_ids is not None:
            report["section_ids"] = section_ids
        return report
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Error generating report: {str(e)}")

@router.post("/reports/{report_id}/summary", response_model=Dict[str, Any])
async def create_or_get_report_summary(report_id: int, retry: bool = False):
    """Generate once on demand for older reports (or retry failed summary) and persist"""
    return await _generate_and_persist_summary(report_id, force_retry=retry)

@router.get("/reports", response_model=List[Dict[str, Any]])
async def list_reports(query: Optional[str] = None):
    """List recently generated reports"""
    try:
        with sqlite3.connect(DB_PATH) as conn:
            conn.row_factory = sqlite3.Row
            if query:
                rows = conn.execute(
                    "SELECT id, query, report_type, structured, content, sources, created_at, summary, summary_status, summary_error FROM generated_reports WHERE query LIKE ? ORDER BY id DESC LIMIT 20",
                    (f"%{query}%",)
                ).fetchall()
            else:
                rows = conn.execute(
                    "SELECT id, query, report_type, structured, content, sources, created_at, summary, summary_status, summary_error FROM generated_reports ORDER BY id DESC LIMIT 20"
                ).fetchall()
        return [_row_to_report_dict(r) for r in rows]
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Error fetching reports: {str(e)}")

@router.get("/reports/{report_id}", response_model=Dict[str, Any])
async def get_report(report_id: int):
    """Get a single saved report by ID"""
    try:
        return _load_saved_report(report_id)
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Error fetching report: {str(e)}")

@router.delete("/reports/{report_id}", response_model=Dict[str, str])
async def delete_report(report_id: int):
    """Delete a saved report by ID"""
    try:
        with sqlite3.connect(DB_PATH) as conn:
            cursor = conn.execute("DELETE FROM generated_reports WHERE id = ?", (report_id,))
            if cursor.rowcount == 0:
                raise HTTPException(status_code=404, detail="Report not found")
        return {"status": "deleted"}
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Error deleting report: {str(e)}")

# Document indexing endpoints
@router.post("/detect-doc-type", response_model=Dict[str, Any])
async def detect_document_type_endpoint(
    file: UploadFile = File(...),
    index_type: str = Form(...),
    text_column: Optional[str] = Form(None),
    text_field: Optional[str] = Form(None),
):
    """Extract text from uploaded PDF/CSV/JSON and classify into one of the 5 approved categories"""
    clean_type = (index_type or "").strip().lower()
    if clean_type not in ("pdf", "csv", "json"):
        raise HTTPException(status_code=422, detail="index_type must be pdf, csv, or json.")

    file_path = os.path.join(tempfile.gettempdir(), f"{uuid.uuid4()}_{os.path.basename(file.filename or 'upload')}")
    try:
        with open(file_path, "wb") as f:
            f.write(await file.read())

        if clean_type == "pdf":
            records = data_indexer.extract_pdf_records(file_path)
        elif clean_type == "csv":
            if not text_column or not text_column.strip():
                raise HTTPException(status_code=422, detail="text_column is required to inspect CSV content.")
            records = data_indexer.extract_csv_records(file_path, text_column.strip())
        else:
            if not text_field or not text_field.strip():
                raise HTTPException(status_code=422, detail="text_field is required to inspect JSON content.")
            records = data_indexer.extract_json_records(file_path, text_field.strip())

        sample_text = "\n\n".join(r["text"] for r in records[:3])
        result = report_generator.gemini_service.detect_document_type(sample_text)
        result["allowed_types"] = [{"id": k, "label": v} for k, v in APPROVED_DOC_TYPES.items()]
        return result
    except HTTPException:
        raise
    except ValueError as ve:
        raise HTTPException(status_code=400, detail=str(ve))
    except Exception:
        raise HTTPException(status_code=400, detail=f"Could not extract text from {clean_type.upper()} file.")
    finally:
        if os.path.exists(file_path):
            os.remove(file_path)

@router.post("/index-text", response_model=Dict[str, str])
async def index_text(request: IndexTextRequest):
    """Index a text document"""
    try:
        doc_id = await data_indexer.index_text_document(
            text=request.text,
            source=request.source,
            doc_type=request.doc_type,
            date=request.date,
            metadata=request.metadata
        )
        return {"status": "success", "document_id": doc_id}
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Error indexing document: {str(e)}")

@router.post("/index-csv", response_model=Dict[str, Any])
async def index_csv(
    file: UploadFile = File(...),
    text_column: str = Form(...),
    source_column: Optional[str] = Form(None),
    date_column: Optional[str] = Form(None),
    doc_type: str = Form(...)
):
    """Index documents from a CSV file"""
    try:
        validate_doc_type(doc_type)
    except ValueError as ve:
        raise HTTPException(status_code=422, detail=str(ve))
    file_path = os.path.join(tempfile.gettempdir(), f"{uuid.uuid4()}_{os.path.basename(file.filename or 'upload.csv')}")
    try:
        with open(file_path, "wb") as f:
            f.write(await file.read())
        
        doc_ids = await data_indexer.index_csv_file(
            file_path=file_path,
            text_column=text_column,
            source_column=source_column,
            date_column=date_column,
            doc_type=doc_type
        )
        
        return {
            "status": "success", 
            "indexed_documents": len(doc_ids),
            "document_ids": doc_ids
        }
    except ValueError as ve:
        raise HTTPException(status_code=400, detail=str(ve))
    except Exception:
        raise HTTPException(status_code=400, detail="Could not parse CSV file. Please check that it is a valid CSV and the column name matches.")
    finally:
        if os.path.exists(file_path):
            os.remove(file_path)

@router.post("/index-json", response_model=Dict[str, Any])
async def index_json(
    file: UploadFile = File(...),
    text_field: str = Form(...),
    source_field: Optional[str] = Form(None),
    date_field: Optional[str] = Form(None),
    doc_type: str = Form(...)
):
    """Index documents from a JSON file"""
    try:
        validate_doc_type(doc_type)
    except ValueError as ve:
        raise HTTPException(status_code=422, detail=str(ve))
    file_path = os.path.join(tempfile.gettempdir(), f"{uuid.uuid4()}_{os.path.basename(file.filename or 'upload.json')}")
    try:
        with open(file_path, "wb") as f:
            f.write(await file.read())
        
        doc_ids = await data_indexer.index_json_file(
            file_path=file_path,
            text_field=text_field,
            source_field=source_field,
            date_field=date_field,
            doc_type=doc_type
        )
        
        return {
            "status": "success", 
            "indexed_documents": len(doc_ids),
            "document_ids": doc_ids
        }
    except ValueError as ve:
        raise HTTPException(status_code=400, detail=str(ve))
    except Exception:
        raise HTTPException(status_code=400, detail="Could not parse JSON file. Please check that it is valid JSON and the text field path exists.")
    finally:
        if os.path.exists(file_path):
            os.remove(file_path)

@router.post("/index-pdf", response_model=Dict[str, Any])
async def index_pdf(
    file: UploadFile = File(...),
    source: Optional[str] = Form(None),
    doc_type: str = Form(...)
):
    """Index documents from a PDF file"""
    try:
        validate_doc_type(doc_type)
    except ValueError as ve:
        raise HTTPException(status_code=422, detail=str(ve))
    file_path = os.path.join(tempfile.gettempdir(), f"{uuid.uuid4()}_{os.path.basename(file.filename or 'upload.pdf')}")
    try:
        with open(file_path, "wb") as f:
            f.write(await file.read())

        doc_ids = await data_indexer.index_pdf_file(
            file_path=file_path,
            source=source,
            doc_type=doc_type
        )

        return {
            "status": "success",
            "indexed_documents": len(doc_ids),
            "document_ids": doc_ids
        }
    except ValueError as ve:
        raise HTTPException(status_code=400, detail=str(ve))
    except Exception:
        raise HTTPException(status_code=400, detail="Could not read PDF file. Please ensure it is a valid, unencrypted text-based PDF.")
    finally:
        if os.path.exists(file_path):
            os.remove(file_path)

# Financial data endpoints
@router.post("/fetch-and-index-data", response_model=Dict[str, Any])
async def fetch_and_index_financial_data(
    symbols: List[str],
    query: Optional[str] = None
):
    """Fetch financial data and index it for retrieval"""
    try:
        # Fetch comprehensive data
        documents = await financial_data_fetcher.fetch_comprehensive_data(symbols, query)
        
        # Add debug logging
        logging.info(f"Fetched {len(documents)} documents")
        for doc_type in ["indian_stock_data", "news", "sentiment_news"]:
            count = len([d for d in documents if d["metadata"].get("type") == doc_type])
            logging.info(f"Document type {doc_type}: {count}")
        
        # Index all documents
        indexed_docs = []
        for doc in documents:
            doc_id = await data_indexer.index_text_document(
                text=doc["text"],
                source=doc["metadata"].get("source", "Unknown"),
                doc_type=doc["metadata"].get("type", "financial_data"),
                date=doc["metadata"].get("date") or doc["metadata"].get("published_at"),
                metadata=doc["metadata"]
            )
            indexed_docs.append(doc_id)
            
        return {
            "status": "success",
            "indexed_documents": len(indexed_docs),
            "document_types": {
                "indian_stock_data": len([d for d in documents if d["metadata"].get("type") == "indian_stock_data"]),
                "news": len([d for d in documents if d["metadata"].get("type") == "news"]),
                "sentiment_news": len([d for d in documents if d["metadata"].get("type") == "sentiment_news"])
            },
            "data": documents  # Add this line to include the actual data in the response
        }
    except Exception as e:
        logging.error(f"Error in fetch_and_index_financial_data: {str(e)}")
        raise HTTPException(status_code=500, detail=f"Error fetching financial data: {str(e)}")

# Helper function to index data
async def index_data_helper(documents, doc_type="financial_data"):
    """Helper function to index data and return results"""
    if not documents:
        return {"status": "success", "data": documents, "indexed": False}
        
    indexed_docs = []
    for doc in documents:
        doc_id = await data_indexer.index_text_document(
            text=doc["text"],
            source=doc["metadata"].get("source", "Unknown"),
            doc_type=doc["metadata"].get("type", doc_type),
            date=doc["metadata"].get("date") or doc["metadata"].get("published_at"),
            metadata=doc["metadata"]
        )
        indexed_docs.append(doc_id)
    
    return {
        "status": "success", 
        "data": documents,
        "indexed": True,
        "indexed_documents": len(indexed_docs)
    }

# Indian Stock API endpoints
@router.get("/fetch-indian-stock", response_model=Dict[str, Any])
async def get_indian_stock_data(stock_name: str, index_data: bool = False):
    """Fetch Indian stock data for specified stock name with option to index"""
    try:
        stock_data = await financial_data_fetcher.fetch_indian_stock_data([stock_name])
        
        if index_data and stock_data:
            return await index_data_helper(stock_data, "indian_stock_data")
        
        return {"status": "success", "data": stock_data, "indexed": False}
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Error fetching Indian stock data: {str(e)}")

@router.get("/fetch-stock-forecasts", response_model=Dict[str, Any])
async def get_stock_forecasts(
    stock_id: str, 
    measure_code: str, 
    period_type: str = "Annual", 
    data_type: str = "Actuals", 
    age: str = "Current",
    index_data: bool = False
):
    """Fetch stock forecast data with option to index"""
    try:
        forecast_data = await financial_data_fetcher.fetch_stock_forecasts(
            [stock_id], 
            measure_code, 
            period_type, 
            data_type, 
            age
        )
        
        if index_data and forecast_data:
            return await index_data_helper(forecast_data, "stock_forecast")
        
        return {"status": "success", "data": forecast_data, "indexed": False}
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Error fetching stock forecasts: {str(e)}")

# Legacy financial data endpoints
@router.get("/fetch-news", response_model=Dict[str, Any])
async def get_financial_news(query: Optional[str] = None, symbols: Optional[str] = None, index_data: bool = False):
    """Fetch financial news articles with option to index"""
    try:
        symbol_list = symbols.split(",") if symbols else None
        news_data = await financial_data_fetcher.fetch_financial_news(query, symbol_list)
        
        if index_data and news_data:
            return await index_data_helper(news_data, "news")
        
        return {"status": "success", "data": news_data, "indexed": False}
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Error fetching news: {str(e)}")

@router.get("/fetch-sentiment-news", response_model=Dict[str, Any])
async def get_sentiment_news(symbols: str, index_data: bool = False):
    """Fetch financial news with sentiment analysis with option to index"""
    try:
        symbol_list = symbols.split(",")
        sentiment_data = await financial_data_fetcher.fetch_news_with_sentiment(symbol_list)
        
        if index_data and sentiment_data:
            return await index_data_helper(sentiment_data, "sentiment_news")
        
        return {"status": "success", "data": sentiment_data, "indexed": False}
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Error fetching sentiment news: {str(e)}")
    
# Add this route to your routes.py file

@router.get("/fetch-indian-stock-news", response_model=Dict[str, Any])
async def get_indian_stock_news(
    stock_id: Optional[str] = None,
    company: Optional[str] = None,
    category: Optional[str] = None,
    limit: int = 10,
    index_data: bool = False
):
    """Fetch news from Indian Stock API with option to index"""
    try:
        effective_target = (company or stock_id or "").strip() or None
        news_data = await financial_data_fetcher.fetch_indian_stock_news(effective_target, category, limit)
        
        if index_data and news_data:
            return await index_data_helper(news_data, "indian_stock_news")
        
        return {"status": "success", "data": news_data, "indexed": False}
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Error fetching Indian stock news: {str(e)}")
    