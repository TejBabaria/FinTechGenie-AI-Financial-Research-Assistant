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
        
        # Prepare document (strip None values since Pinecone rejects null metadata)
        clean_metadata = {
            k: v for k, v in metadata.items()
            if v is not None and not (isinstance(v, float) and pd.isna(v))
        }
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
        
        doc_ids = []
        for _, row in df.iterrows():
            raw_text = row[text_column]
            if pd.isna(raw_text) or not str(raw_text).strip():
                continue
            text = str(raw_text).strip()
            source = row[source_column] if source_column and source_column in row else os.path.basename(file_path)
            date = row[date_column] if date_column and date_column in row else None
            
            # Create metadata from row
            metadata = {col: row[col] for col in df.columns if col not in [text_column]}
            
            # Index document
            doc_id = await self.index_text_document(
                text=text,
                source=source,
                doc_type=doc_type,
                date=date,
                metadata=metadata
            )
            doc_ids.append(doc_id)
            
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
        with open(file_path, 'r') as f:
            data = json.load(f)
            
        # Handle both single object and list of objects
        if not isinstance(data, list):
            data = [data]
            
        doc_ids = []
        for item in data:
            raw_text = item.get(text_field, "")
            text = json.dumps(raw_text) if isinstance(raw_text, (dict, list)) else str(raw_text or "").strip()
            if not text:
                continue
            source = item.get(source_field, os.path.basename(file_path)) if source_field else os.path.basename(file_path)
            date = item.get(date_field) if date_field else None
            
            # Index document
            doc_id = await self.index_text_document(
                text=text,
                source=source,
                doc_type=doc_type,
                date=date,
                metadata=item
            )
            doc_ids.append(doc_id)
            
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