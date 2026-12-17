from app.services.gemini_service import GeminiService
from app.services.retrieval_service import RetrievalService
from app.data.data_fetcher import FinancialDataFetcher
from app.data.facts_snapshot import build_financial_facts_snapshot, format_snapshot_for_prompt
from datetime import datetime
from typing import List, Dict, Any, Optional

class ReportGenerator:
    def __init__(self):
        self.gemini_service = GeminiService()
        self.retrieval_service = RetrievalService()
        self.data_fetcher = FinancialDataFetcher()
    
    async def generate_report(self, 
                             query: str, 
                             report_type: str = "general",
                             structured: bool = True,
                             sections: Optional[List[str]] = None,
                             top_k: Optional[int] = None) -> Dict[str, Any]:
        """
        Generate a comprehensive research report based on a query
        
        Args:
            query: The user's query
            report_type: Type of report (e.g., "equity", "venture_capital", "investment_banking")
            structured: Whether to generate a structured report with sections
            sections: Custom sections for structured reports
            top_k: Number of documents to retrieve
            
        Returns:
            Dictionary containing the generated report
        """
        # Retrieve relevant documents from Pinecone (with graceful fallback & company relevance check)
        company_term = query.split(" - ")[0].strip()
        company_token = company_term.split()[0].lower() if company_term else ""
        documents = []
        try:
            raw_docs = await self.retrieval_service.retrieve_relevant_documents(query, top_k, company=company_term)
            for d in raw_docs:
                text_lower = (d.get("text") or "").lower()
                src_lower = (d.get("source") or "").lower()
                # Keep if score >= 0.65 or if the company token appears in text/source
                if (d.get("score") or 0) >= 0.65 or (company_token and (company_token in text_lower or company_token in src_lower)):
                    documents.append(d)
        except Exception:
            documents = []
        
        # Extract text from documents for context
        context = [doc['text'] for doc in documents]
        live_sources = []
        as_of_date = datetime.now().strftime("%d %B %Y")

        # Also fetch live stock financials & recent news for the company
        quote_date = as_of_date
        try:
            stock_docs = await self.data_fetcher.fetch_indian_stock_data([company_term])
            for sd in stock_docs:
                raw = sd.get("raw_data", {})
                price = raw.get("currentPrice", {})
                reusable = raw.get("stockDetailsReusableData", {})
                quote_date = (
                    raw.get("lastUpdateTime")
                    or reusable.get("date")
                    or raw.get("date")
                    or sd.get("metadata", {}).get("date")
                    or as_of_date
                )
                peers = raw.get("companyProfile", {}).get("peerCompanyList", [])[:4]
                financials = raw.get("financials", [])[:2]
                summary = (
                    f"LIVE STOCK DATA (Report Generated: {as_of_date} | Quote Observation Date: {quote_date}): "
                    f"Company={raw.get('companyName', company_term)}, "
                    f"Industry={raw.get('industry', 'N/A')}, "
                    f"NSE Price=Rs.{price.get('NSE', 'N/A')}, BSE Price=Rs.{price.get('BSE', 'N/A')}, "
                    f"OwnValuationAndKeyMetrics={reusable}. "
                    f"Peers={peers}. "
                    f"Financials={financials}. "
                    f"{sd.get('text', '')}"
                )
                context.append(summary)
                live_sources.append({
                    "id": sd.get("id", "live-stock"),
                    "source": f"Indian Stock API ({raw.get('companyName', company_term)})",
                    "title": f"{raw.get('companyName', company_term)} Live Quote & Financials",
                    "url": "",
                    "date": str(quote_date),
                    "source_type": "live_market",
                })
        except Exception:
            pass

        try:
            news_docs = await self.data_fetcher.fetch_financial_news(query=company_term)
            seen_titles = set()
            unique_news = []
            for nd in news_docs:
                meta = nd.get("metadata", {})
                title_norm = (meta.get("title") or "").strip().lower()
                # Deduplicate exact or near-identical event headlines (first 45 chars)
                event_key = title_norm[:45]
                if not event_key or event_key in seen_titles:
                    continue
                seen_titles.add(event_key)
                unique_news.append(nd)
                if len(unique_news) >= 5:
                    break

            for nd in unique_news:
                meta = nd.get("metadata", {})
                pub_date = (meta.get("published_at") or "")[:10]
                context.append(f"RECENT NEWS [Published: {pub_date}] ({meta.get('source', 'NewsAPI')}): {nd.get('text', '')}")
                live_sources.append({
                    "id": nd.get("id", "live-news"),
                    "source": meta.get("source") or "NewsAPI",
                    "title": meta.get("title") or meta.get("source") or "News Article",
                    "url": meta.get("url") or "",
                    "date": pub_date,
                    "source_type": "live_news",
                })
        except Exception:
            pass

        facts_snapshot = build_financial_facts_snapshot(
            query=company_term or query,
            stock_docs=stock_docs if "stock_docs" in locals() else None,
            news_docs=news_docs if "news_docs" in locals() else None,
        )
        snapshot_block = format_snapshot_for_prompt(facts_snapshot)
        if snapshot_block:
            context.insert(0, snapshot_block)
        
        # Generate report
        if structured:
            report_content = await self.gemini_service.generate_structured_report(
                query=query,
                context=context,
                report_type=report_type,
                sections=sections,
                as_of_date=as_of_date,
            )
        else:
            report_content = await self.gemini_service.generate_response(
                query=query,
                context=context,
                report_type=report_type,
                as_of_date=as_of_date,
            )
        
        # Prepare response
        report = {
            "query": query,
            "report_type": report_type,
            "as_of_date": as_of_date,
            "content": report_content,
            "facts_snapshot": facts_snapshot,
            "sources": [
                {
                    "id": doc["id"],
                    "source": doc["source"],
                    "title": doc.get("metadata", {}).get("file_name") or doc["source"],
                    "url": doc.get("metadata", {}).get("url", ""),
                    "date": doc["date"],
                    "relevance_score": doc["score"],
                    "source_type": "indexed",
                } for doc in documents
            ] + live_sources
        }
        
        return report