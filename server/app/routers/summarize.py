from fastapi import APIRouter

from app.schemas import SummarizeRequest, SummarizeResponse
from app.services.gemini_service import summarize_candidates

router = APIRouter(prefix="/api/summarize", tags=["summarize"])


@router.post("", response_model=SummarizeResponse)
async def summarize_shortlist(payload: SummarizeRequest) -> SummarizeResponse:
    """Summarize filtered candidate resume chunks against the target job description."""
    return await summarize_candidates(payload)
