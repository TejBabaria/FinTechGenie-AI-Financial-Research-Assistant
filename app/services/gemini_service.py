import json
import re
import google.generativeai as genai
from app.core.config import settings
from typing import List, Dict, Any, Optional

class GeminiService:
    def __init__(self):
        self.api_key = settings.GEMINI_API_KEY
        genai.configure(api_key=self.api_key)
        self.model = genai.GenerativeModel('gemini-3.5-flash-lite')
    
    async def generate_response(self, query: str, context: List[str], 
                               report_type: str = "general",
                               as_of_date: str = "") -> str:
        """
        Generate a response using the Gemini API with RAG approach
        
        Args:
            query: The user's query
            context: List of retrieved document excerpts
            report_type: Type of report (e.g., "equity", "venture_capital", "investment_banking")
            
        Returns:
            Generated response from Gemini API
        """
        # Combine context into a single string
        if context:
            context_block = "\n\n".join([f"Document {i+1}: {doc}" for i, doc in enumerate(context)])
            grounding_instruction = "Use the provided Context Information as your primary source, and supplement with your financial knowledge where helpful."
        else:
            context_block = "No uploaded documents found in the knowledge base."
            grounding_instruction = "Use your comprehensive financial analysis knowledge to generate an accurate, insightful, and well-structured report."

        # Create a prompt that includes the query, context, and instructions
        prompt = f"""
        User Query: {query}
        
        Context Information:
        {context_block}
        
        Task: Generate a comprehensive financial research report for {report_type} analysis.
        Rules:
        - Start directly with the analysis. Do NOT include conversational preambles like "Here is the report" or "Based on the provided context".
        - Never say "no context was provided" or ask the user for documents.
        - Use "{as_of_date or 'current observation'}" as the authoritative report date instead of vague words like "today".
        - Include relevant metrics, trends, and actionable recommendations grounded in the live data and context above.
        {grounding_instruction}
        """
        
        # Generate response
        response = self.model.generate_content(prompt)
        return response.text
    
    async def generate_structured_report(self, 
                                        query: str, 
                                        context: List[str],
                                        report_type: str,
                                        sections: Optional[List[str]] = None,
                                        as_of_date: str = "") -> Dict[str, str]:
        """
        Generate a structured report with predefined sections
        
        Args:
            query: The user's query
            context: List of retrieved document excerpts
            report_type: Type of report
            sections: Custom sections for the report (optional)
            
        Returns:
            Dictionary with section names as keys and content as values
        """
        if sections is None:
            sections = settings.DEFAULT_REPORT_SECTIONS
            
        report = {}
        
        if context:
            context_block = "\n\n".join([f"Document {i+1}: {doc}" for i, doc in enumerate(context)])
            grounding_instruction = "Use the provided Context Information as your primary source, and supplement with your financial knowledge where helpful."
        else:
            context_block = "No uploaded documents found in the knowledge base."
            grounding_instruction = "Use your comprehensive financial analysis knowledge to generate an accurate, insightful section."

        # Generate content for each section
        for section in sections:
            section_prompt = f"""
            User Query: {query}
            
            Context Information:
            {context_block}
            
            Task: Generate ONLY the "{section}" section of an institutional-grade financial research report for {report_type} analysis.
            Rules:
            - Start directly with the content. Do NOT include conversational preambles like "Here is the {section} section".
            - Never say "no context was provided" or ask the user for documents.
            - Always distinguish the Quote Observation Date (from LIVE STOCK DATA) from the Report Generated Date ("{as_of_date or 'current'}"), and cite exact `[Published: YYYY-MM-DD]` dates for news events without guessing or writing ambiguous year ranges.
            - Distinguish between regulatory approval and deal completion, and note shareholder dilution/governance impacts where relevant.
            - Use the company's own valuation/key metrics (such as trailing P/E and market cap from OwnValuationAndKeyMetrics) alongside peer comparisons where available.
            - Do NOT issue an unsupported BUY/SELL rating; tie any recommendation strictly to valuation multiples and earnings visibility (or state NEUTRAL/HOLD pending valuation).
            {grounding_instruction}
            """
            
            response = self.model.generate_content(section_prompt)
            report[section] = response.text
            
        return report

    async def generate_quick_summary(
        self,
        query: str,
        content: Any,
        report_type: str = "general",
        as_of_date: str = "",
    ) -> List[Dict[str, str]]:
        """
        Generate 4-6 concise bullets strictly from the completed report content.
        Never introduces new facts, figures, or ratings.
        """
        if isinstance(content, dict):
            section_names = list(content.keys())
            report_text = "\n\n".join([f"### {sec}\n{body}" for sec, body in content.items()])
        else:
            section_names = []
            report_text = str(content or "")

        sections_hint = f"Available section names: {', '.join(section_names)}" if section_names else "Unstructured report (no section headings)."
        prompt = f"""You are summarizing an already-completed financial research report for "{query}" (Report Type: {report_type}, Date: {as_of_date or 'as stated in report'}).

STRICT RULES:
1. Use ONLY facts, numbers, dates, units, and qualifications already present in the report below.
2. Do NOT introduce any new figures, facts, ratings, or recommendations.
3. Preserve dates, currency/units, uncertainty, and regulatory approval vs. deal completion status.
4. Provide 3 to 6 concise bullets (cover main takeaway, key financials, recent developments, major risk, and outlook ONLY if present in the report—do not pad short reports).
5. Return ONLY a valid JSON array of objects with keys: "title", "detail", "section" (where "section" is the exact matching section name from the list below, or "" if none).

{sections_hint}

COMPLETED REPORT:
{report_text}"""

        response = self.model.generate_content(prompt)
        raw_text = (response.text or "").strip()

        # Strip optional markdown code fences
        cleaned = re.sub(r"^```(?:json)?\s*|\s*```$", "", raw_text, flags=re.IGNORECASE | re.DOTALL).strip()
        try:
            parsed = json.loads(cleaned)
            if isinstance(parsed, list) and len(parsed) > 0:
                bullets = []
                for item in parsed[:6]:
                    if isinstance(item, dict) and (item.get("detail") or item.get("title")):
                        sec = str(item.get("section") or "").strip()
                        if section_names and sec not in section_names:
                            sec = ""
                        bullets.append({
                            "title": str(item.get("title") or "").strip(),
                            "detail": str(item.get("detail") or "").strip(),
                            "section": sec,
                        })
                if bullets:
                    return bullets
        except Exception:
            pass

        # Fallback: parse line bullets if model returned plain text
        fallback_bullets = []
        for line in raw_text.splitlines():
            line_clean = re.sub(r"^[-*•\d.)\s]+", "", line).strip()
            if line_clean:
                fallback_bullets.append({"title": "", "detail": line_clean, "section": ""})
        if not fallback_bullets:
            raise ValueError("Summary generation returned empty output.")
        return fallback_bullets[:6]