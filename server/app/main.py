from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.config import settings
from app.routers import keywords, resumes, summarize
from app.services.storage_service import list_stored_resumes

app = FastAPI(
    title="Resume ATS Filter API",
    version="1.0.0",
    description="FastAPI backend for Gemini ATS keyword expansion, chunk summarization, and server-side resume storage/export.",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(keywords.router)
app.include_router(summarize.router)
app.include_router(resumes.router)


@app.get("/api/health", tags=["system"])
def health_check() -> dict:
    return {
        "status": "ok",
        "gemini_configured": settings.is_gemini_configured,
        "gemini_model": settings.gemini_model,
        "datalab_configured": settings.is_datalab_configured,
        "datalab_mode": settings.datalab_mode,
        "stored_resumes_count": len(list_stored_resumes()),
    }
