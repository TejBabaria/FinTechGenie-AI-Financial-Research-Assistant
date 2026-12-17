import google.generativeai as genai
from pinecone import Pinecone, ServerlessSpec
from app.core.config import settings
from typing import List, Dict, Any, Optional
import logging

class RetrievalService:
    def __init__(self):
        # Initialize Pinecone with the new API
        self.pc = Pinecone(api_key=settings.PINECONE_API_KEY)
        
        # Configure Gemini for lightweight API-based embeddings (fits 512MB RAM)
        genai.configure(api_key=settings.GEMINI_API_KEY)
        self.dimension = len(self.get_embedding("test"))  # Get dimension from a test embedding
        
        # Check if index exists
        index_list = self.pc.list_indexes().names()
        
        if settings.PINECONE_INDEX_NAME not in index_list:
            # Create index with the correct dimension
            logging.info(f"Creating new index with dimension {self.dimension}")
            # Create a spec for the serverless index
            spec = ServerlessSpec(
                cloud="aws",
                region=settings.PINECONE_ENVIRONMENT
            )
            self.pc.create_index(
                name=settings.PINECONE_INDEX_NAME,
                dimension=self.dimension,  # Use the actual dimension from the model
                metric="cosine",
                spec=spec  # Add the required spec parameter
            )
        else:
            # Check if existing index has the correct dimension
            index_info = self.pc.describe_index(settings.PINECONE_INDEX_NAME)
            existing_dimension = index_info.dimension
            
            if existing_dimension != self.dimension:
                logging.warning(f"Dimension mismatch: Model uses {self.dimension} but index has {existing_dimension}")
                # Delete the old index and create a new one with the correct dimension
                logging.info(f"Deleting index {settings.PINECONE_INDEX_NAME} and creating a new one")
                self.pc.delete_index(settings.PINECONE_INDEX_NAME)
                # Create a spec for the serverless index
                spec = ServerlessSpec(
                    cloud="aws",
                    region=settings.PINECONE_ENVIRONMENT
                )
                self.pc.create_index(
                    name=settings.PINECONE_INDEX_NAME,
                    dimension=self.dimension,
                    metric="cosine",
                    spec=spec  # Add the required spec parameter
                )
            
        # Connect to index
        self.index = self.pc.Index(settings.PINECONE_INDEX_NAME)
    
    def get_embedding(self, text: str) -> List[float]:
        """Generate embedding for a text string using Gemini API"""
        result = genai.embed_content(
            model="models/gemini-embedding-001",
            content=text
        )
        return result["embedding"]
    
    async def index_document(self, document: Dict[str, Any]) -> str:
        """
        Index a document in the vector database
        
        Args:
            document: Dictionary containing document data with at least 'id', 'text', and 'metadata'
            
        Returns:
            Document ID
        """
        doc_id = document['id']
        text = document['text']
        metadata = document.get('metadata', {})
        
        # Generate embedding
        embedding = self.get_embedding(text)
        
        # Upsert to Pinecone
        self.index.upsert(
            vectors=[(doc_id, embedding, metadata)]
        )
        
        return doc_id
    
    async def retrieve_relevant_documents(
        self,
        query: str,
        top_k: int = None,
        min_score: Optional[float] = None,
        company: Optional[str] = None,
    ) -> List[Dict[str, Any]]:
        """
        Retrieve relevant documents for a query, filtering out low-similarity matches
        and unrelated-company indexed metadata when company is specified.
        """
        if top_k is None:
            top_k = settings.MAX_DOCUMENTS_RETRIEVED
        if min_score is None:
            min_score = float(getattr(settings, "RETRIEVAL_MIN_SCORE", 0.35))
            
        # Generate query embedding
        query_embedding = self.get_embedding(query)
        
        # Query Pinecone
        results = self.index.query(
            vector=query_embedding,
            top_k=top_k,
            include_metadata=True
        )
        
        target_company = (company or "").strip().lower()
        # Format results, enforcing minimum similarity threshold & company metadata isolation
        documents = []
        for match in results.get('matches', []):
            score = float(match.get('score', 0.0) or 0.0)
            if score < min_score:
                continue
            md = match.get('metadata') or {}
            if target_company:
                md_company = str(
                    md.get('company') or md.get('company_name') or md.get('stock_name') or ''
                ).strip().lower()
                if md_company and target_company not in md_company and md_company not in target_company:
                    continue
            documents.append({
                'id': match['id'],
                'score': score,
                'text': md.get('text', ''),
                'source': md.get('source', ''),
                'date': md.get('date', ''),
                'metadata': md
            })
            
        return documents