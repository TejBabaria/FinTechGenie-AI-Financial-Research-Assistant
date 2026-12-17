import os
import json
import re
import pandas as pd
from typing import List, Dict, Any, Optional, Tuple
from app.services.retrieval_service import RetrievalService
import uuid

APPROVED_DOC_TYPES: Dict[str, str] = {
    "financial_report": "Financial Report",
    "news_article": "News Article",
    "market_analysis": "Market Analysis",
    "company_filing": "Company Filing",
    "research_paper": "Research Paper",
}

def validate_doc_type(doc_type: Optional[str]) -> str:
    clean = (doc_type or "").strip()
    if clean not in APPROVED_DOC_TYPES:
        allowed = ", ".join(f"{k} ({v})" for k, v in APPROVED_DOC_TYPES.items())
        raise ValueError(f"Unsupported document type '{clean}'. Allowed types: {allowed}")
    return clean

class DataIndexer:
    def __init__(self):
        self.retrieval_service = RetrievalService()
    
    async def index_text_document(self, 
                                 text: str, 
                                 source: str, 
                                 doc_type: str,
                                 date: Optional[str] = None,
                                 metadata: Optional[Dict[str, Any]] = None) -> str:
        """
        Index a single text document
        
        Args:
            text: Document text content
            source: Source of the document
            doc_type: Type of document (e.g., "filing", "news", "report")
            date: Document date (optional)
            metadata: Additional metadata (optional)
            
        Returns:
            Document ID
        """
        if metadata is None:
            metadata = {}
            
        # Create document ID if not provided
        doc_id = str(uuid.uuid4())
        
        # Prepare document (flatten/whitelist values since Pinecone rejects null & nested objects)
        clean_metadata = {}
        for k, v in metadata.items():
            if v is None or (isinstance(v, float) and pd.isna(v)):
                continue
            if isinstance(v, (str, int, float, bool)):
                clean_metadata[k] = v
            elif isinstance(v, list) and all(isinstance(x, str) for x in v):
                clean_metadata[k] = v
            else:
                clean_metadata[k] = json.dumps(v)

        document = {
            "id": doc_id,
            "text": text,
            "metadata": {
                **clean_metadata,
                "text": text,  # Include text in metadata for retrieval
                "source": source,
                "type": doc_type,
                "date": str(date) if date else "",
            }
        }
        
        # Index document
        await self.retrieval_service.index_document(document)
        return doc_id
    
    def extract_csv_records(
        self,
        file_path: str,
        text_column: str,
        source_column: Optional[str] = None,
        date_column: Optional[str] = None,
    ) -> List[Dict[str, Any]]:
        df = pd.read_csv(file_path)
        if text_column not in df.columns:
            raise ValueError(f"Column '{text_column}' not found in CSV. Available columns: {', '.join(df.columns)}")
        records = []
        for _, row in df.iterrows():
            raw_text = row[text_column]
            if pd.isna(raw_text) or not str(raw_text).strip():
                continue
            text = str(raw_text).strip()[:30000]
            source = row[source_column] if source_column and source_column in row and not pd.isna(row[source_column]) else os.path.basename(file_path)
            date = row[date_column] if date_column and date_column in row and not pd.isna(row[date_column]) else None
            metadata = {col: row[col] for col in df.columns if col not in [text_column]}
            records.append({"text": text, "source": str(source), "date": str(date) if date else None, "metadata": metadata})
        if not records:
            raise ValueError("No usable records found in the CSV file.")
        return records

    async def index_csv_file(self, 
                            file_path: str, 
                            text_column: str,
                            source_column: Optional[str] = None,
                            date_column: Optional[str] = None,
                            doc_type: str = "financial_report") -> List[str]:
        """Index documents from a CSV file"""
        validated_type = validate_doc_type(doc_type)
        records = self.extract_csv_records(file_path, text_column, source_column, date_column)
        doc_ids = []
        for rec in records:
            doc_id = await self.index_text_document(
                text=rec["text"],
                source=rec["source"],
                doc_type=validated_type,
                date=rec["date"],
                metadata=rec["metadata"]
            )
            doc_ids.append(doc_id)
        return doc_ids

    def extract_json_records(
        self,
        file_path: str,
        text_field: str,
        source_field: Optional[str] = None,
        date_field: Optional[str] = None,
    ) -> List[Dict[str, Any]]:
        with open(file_path, 'r', encoding='utf-8') as f:
            data = json.load(f)
        if isinstance(data, dict):
            data = [data]
        elif not isinstance(data, list):
            raise ValueError("JSON root must be an object or an array of objects.")

        def _get_nested(obj: Any, path: str) -> Any:
            cur = obj
            for part in path.split('.'):
                if isinstance(cur, dict) and part in cur:
                    cur = cur[part]
                else:
                    return None
            return cur

        records = []
        for item in data:
            if not isinstance(item, dict):
                continue
            raw_text = _get_nested(item, text_field)
            if raw_text is None:
                continue
            text = json.dumps(raw_text) if isinstance(raw_text, (dict, list)) else str(raw_text).strip()
            if not text:
                continue
            text = text[:30000]
            raw_source = _get_nested(item, source_field) if source_field else None
            source = str(raw_source).strip() if raw_source else os.path.basename(file_path)
            raw_date = _get_nested(item, date_field) if date_field else None
            date = str(raw_date).strip() if raw_date else None
            records.append({"text": text, "source": source, "date": date, "metadata": item})
        if not records:
            raise ValueError(f"No usable records found for field '{text_field}' in the JSON file.")
        return records

    async def index_json_file(self, 
                             file_path: str,
                             text_field: str,
                             source_field: Optional[str] = None,
                             date_field: Optional[str] = None,
                             doc_type: str = "financial_report") -> List[str]:
        """Index documents from a JSON file"""
        validated_type = validate_doc_type(doc_type)
        records = self.extract_json_records(file_path, text_field, source_field, date_field)
        doc_ids = []
        for rec in records:
            doc_id = await self.index_text_document(
                text=rec["text"],
                source=rec["source"],
                doc_type=validated_type,
                date=rec["date"],
                metadata=rec["metadata"]
            )
            doc_ids.append(doc_id)
        return doc_ids

    def extract_pdf_records(self, file_path: str, source: Optional[str] = None) -> List[Dict[str, Any]]:
        from pypdf import PdfReader
        reader = PdfReader(file_path)
        source_name = source or os.path.basename(file_path)
        records = []
        for page_num, page in enumerate(reader.pages, start=1):
            text = (page.extract_text() or "").strip()
            if not text:
                continue
            records.append({
                "text": text[:30000],
                "source": source_name,
                "metadata": {"page": page_num, "file_name": os.path.basename(file_path)},
            })
        if not records:
            raise ValueError("No extractable text found in PDF (it may be scanned or empty).")
        return records

    async def index_pdf_file(self,
                             file_path: str,
                             source: Optional[str] = None,
                             doc_type: str = "financial_report") -> List[str]:
        """Index text extracted from each page of a PDF file"""
        validated_type = validate_doc_type(doc_type)
        records = self.extract_pdf_records(file_path, source)
        doc_ids = []
        for rec in records:
            doc_id = await self.index_text_document(
                text=rec["text"],
                source=rec["source"],
                doc_type=validated_type,
                metadata=rec["metadata"]
            )
            doc_ids.append(doc_id)
        return doc_ids