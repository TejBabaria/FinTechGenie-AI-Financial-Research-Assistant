from app.services.gemini_service import GeminiService
from app.services.retrieval_service import RetrievalService
from app.data.data_fetcher import FinancialDataFetcher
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
        # Retrieve relevant documents from Pinecone (with graceful fallback)
        documents = []
        try:
            documents = await self.retrieval_service.retrieve_relevant_documents(query, top_k)
        except Exception:
            documents = []
        
        # Extract text from documents for context
        context = [doc['text'] for doc in documents]
        live_sources = []

        # Also fetch live stock financials & recent news for the company
        company_term = query.split(" - ")[0].strip()
        try:
            stock_docs = await self.data_fetcher.fetch_indian_stock_data([company_term])
            for sd in stock_docs:
                raw = sd.get("raw_data", {})
                price = raw.get("currentPrice", {})
                peers = raw.get("companyProfile", {}).get("peerCompanyList", [])[:4]
                financials = raw.get("financials", [])[:2]
                summary = (
                    f"LIVE STOCK DATA (As of today): "
                    f"Company={raw.get('companyName', company_term)}, "
                    f"Industry={raw.get('industry', 'N/A')}, "
                    f"NSE Price=Rs.{price.get('NSE', 'N/A')}, BSE Price=Rs.{price.get('BSE', 'N/A')}. "
                    f"Peers={peers}. "
                    f"Financials={financials}. "
                    f"{sd.get('text', '')}"
                )
                context.append(summary)
                live_sources.append({
                    "id": sd.get("id", "live-stock"),
                    "source": f"Indian Stock API ({raw.get('companyName', company_term)})",
                    "date": sd.get("metadata", {}).get("date", ""),
                    "relevance_score": 1.0,
                })
        except Exception:
            pass

        try:
            news_docs = await self.data_fetcher.fetch_financial_news(query=company_term)
            for nd in news_docs[:5]:
                meta = nd.get("metadata", {})
                context.append(f"RECENT NEWS ({meta.get('published_at', '')}): {nd.get('text', '')}")
                live_sources.append({
                    "id": nd.get("id", "live-news"),
                    "source": meta.get("source") or meta.get("title") or "NewsAPI",
                    "date": (meta.get("published_at") or "")[:10],
                    "relevance_score": 0.9,
                })
        except Exception:
            pass
        
        # Generate report
        if structured:
            report_content = await self.gemini_service.generate_structured_report(
                query=query,
                context=context,
                report_type=report_type,
                sections=sections
            )
        else:
            report_content = await self.gemini_service.generate_response(
                query=query,
                context=context,
                report_type=report_type
            )
        
        # Prepare response
        report = {
            "query": query,
            "report_type": report_type,
            "content": report_content,
            "sources": [
                {
                    "id": doc["id"],
                    "source": doc["source"],
                    "date": doc["date"],
                    "relevance_score": doc["score"]
                } for doc in documents
            ] + live_sources
        }
        
        return report