import os
import subprocess
import uvicorn
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from app.api.routes import router as api_router, get_health_payload
from app.core.config import settings
import logging

# Configure logging
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s',
    handlers=[
        logging.StreamHandler()
    ]
)

app = FastAPI(
    title=settings.PROJECT_NAME,
    description=settings.PROJECT_DESCRIPTION,
)

# Set up CORS
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Include API routes
app.include_router(api_router, prefix=settings.API_V1_STR)

# Root & health endpoints
@app.get("/")
def root():
    return {
        "message": "Welcome to VittSaar - AI Financial Research Assistant",
        "docs": "/docs",
        "version": "1.0.0",
        "health": "/health",
    }

@app.get("/health")
def health():
    return get_health_payload()

@app.get("/version")
def version():
    payload = get_health_payload()
    return {"build_sha": payload["build_sha"], "version": payload["version"]}

if __name__ == "__main__":
    uvicorn.run("main:app", host="0.0.0.0", port=8000, reload=True)