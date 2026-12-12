from fastapi import APIRouter

from app.schemas import KeywordExtractionRequest, KeywordExtractionResponse
from app.services.gemini_service import extract_keywords

router = APIRouter(prefix="/api/keywords", tags=["keywords"])


@router.post("", response_model=KeywordExtractionResponse)
async def generate_keywords(payload: KeywordExtractionRequest) -> KeywordExtractionResponse:
    """Expand HR job requirements into a structured, weighted ATS keyword array."""
    return await extract_keywords(payload)
