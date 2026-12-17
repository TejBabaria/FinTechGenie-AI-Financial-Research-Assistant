import os
import json
import pandas as pd
from typing import List, Dict, Any, Optional
from app.services.retrieval_service import RetrievalService
import uuid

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
    
    async def index_csv_file(self, 
                            file_path: str, 
                            text_column: str,
                            source_column: Optional[str] = None,
                            date_column: Optional[str] = None,
                            doc_type: str = "structured_data") -> List[str]:
        """
        Index documents from a CSV file
        
        Args:
            file_path: Path to CSV file
            text_column: Column containing text to index
            source_column: Column containing source information (optional)
            date_column: Column containing date information (optional)
            doc_type: Type of document
            
        Returns:
            List of document IDs
        """
        # Read CSV
        df = pd.read_csv(file_path)
        if text_column not in df.columns:
            raise ValueError(f"Column '{text_column}' not found in CSV. Available columns: {', '.join(df.columns)}")
        
        doc_ids = []
        for _, row in df.iterrows():
            raw_text = row[text_column]
            if pd.isna(raw_text) or not str(raw_text).strip():
                continue
            text = str(raw_text).strip()[:30000]
            source = row[source_column] if source_column and source_column in row and not pd.isna(row[source_column]) else os.path.basename(file_path)
            date = row[date_column] if date_column and date_column in row and not pd.isna(row[date_column]) else None
            
            # Create metadata from row
            metadata = {col: row[col] for col in df.columns if col not in [text_column]}
            
            # Index document
            doc_id = await self.index_text_document(
                text=text,
                source=str(source),
                doc_type=doc_type,
                date=str(date) if date else None,
                metadata=metadata
            )
            doc_ids.append(doc_id)

        if not doc_ids:
            raise ValueError("No usable records found in the CSV file.")
            
        return doc_ids
    
    async def index_json_file(self, 
                             file_path: str,
                             text_field: str,
                             source_field: Optional[str] = None,
                             date_field: Optional[str] = None,
                             doc_type: str = "structured_data") -> List[str]:
        """
        Index documents from a JSON file
        
        Args:
            file_path: Path to JSON file
            text_field: Field containing text to index
            source_field: Field containing source information (optional)
            date_field: Field containing date information (optional)
            doc_type: Type of document
            
        Returns:
            List of document IDs
        """
        # Read JSON
        with open(file_path, 'r', encoding='utf-8') as f:
            data = json.load(f)
            
        # Handle both single object and list of objects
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
            
        doc_ids = []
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
            
            # Index document
            doc_id = await self.index_text_document(
                text=text,
                source=source,
                doc_type=doc_type,
                date=date,
                metadata=item
            )
            doc_ids.append(doc_id)

        if not doc_ids:
            raise ValueError(f"No usable records found for field '{text_field}' in the JSON file.")
            
        return doc_ids

    async def index_pdf_file(self,
                             file_path: str,
                             source: Optional[str] = None,
                             doc_type: str = "financial_report") -> List[str]:
        """Index text extracted from each page of a PDF file"""
        from pypdf import PdfReader

        reader = PdfReader(file_path)
        doc_ids = []
        source_name = source or os.path.basename(file_path)

        for page_num, page in enumerate(reader.pages, start=1):
            text = (page.extract_text() or "").strip()
            if not text:
                continue
            # Truncate to stay well under Pinecone's 40KB metadata limit
            text = text[:30000]
            doc_id = await self.index_text_document(
                text=text,
                source=source_name,
                doc_type=doc_type,
                metadata={"page": page_num, "file_name": os.path.basename(file_path)}
            )
            doc_ids.append(doc_id)

        if not doc_ids:
            raise ValueError("No extractable text found in PDF (it may be scanned or empty).")

        return doc_ids