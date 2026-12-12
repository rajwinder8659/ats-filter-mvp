import asyncio
import logging
import re
from typing import Optional

from google import genai
from google.genai import errors as genai_errors
from google.genai import types
from pydantic import BaseModel, Field

from app.config import settings
from app.schemas import (
    CandidateChunkInput,
    CandidateSummaryResult,
    FitLabel,
    KeywordExtractionRequest,
    KeywordExtractionResponse,
    KeywordItem,
    SummarizeRequest,
    SummarizeResponse,
)

logger = logging.getLogger(__name__)

MAX_CONCURRENT_AI_CALLS = 5
FALLBACK_STOP_WORDS = {
    "and", "the", "for", "with", "that", "this", "from", "have", "will", "your",
    "need", "want", "looking", "candidate", "resume", "experience", "years", "year",
    "role", "work", "working", "team", "strong", "good", "must", "should", "able",
    "using", "used", "into", "over", "about", "more", "some", "their", "they",
}


class _GeminiKeywordList(BaseModel):
    keywords: list[KeywordItem] = Field(default_factory=list)


class _GeminiCandidateSummary(BaseModel):
    summary: str
    highlights: list[str] = Field(default_factory=list)
    fit_label: FitLabel = "Good Fit"


def _get_client() -> Optional[genai.Client]:
    if not settings.is_gemini_configured:
        return None
    return genai.Client(
        api_key=settings.gemini_api_key.strip(),
        http_options=types.HttpOptions(
            retry_options=types.HttpRetryOptions(
                attempts=3,
                initial_delay=1.0,
                max_delay=8.0,
            )
        ),
    )


def _format_error_detail(exc: Exception) -> str:
    if isinstance(exc, genai_errors.APIError):
        parts = [exc.__class__.__name__]
        if exc.code:
            parts.append(str(exc.code))
        if exc.status:
            parts.append(str(exc.status))
        return " ".join(parts)
    return exc.__class__.__name__


async def _generate_content_with_fallback(
    client: genai.Client,
    contents: str,
    config: types.GenerateContentConfig,
) -> tuple[types.GenerateContentResponse, str]:
    primary_model = settings.gemini_model.strip()
    fallback_model = settings.gemini_fallback_model.strip()

    try:
        response = await asyncio.to_thread(
            client.models.generate_content,
            model=primary_model,
            contents=contents,
            config=config,
        )
        return response, primary_model
    except genai_errors.ServerError as exc:
        if fallback_model and fallback_model != primary_model:
            logger.warning(
                "Gemini model %s failed with %s; retrying with fallback model %s",
                primary_model,
                _format_error_detail(exc),
                fallback_model,
            )
            response = await asyncio.to_thread(
                client.models.generate_content,
                model=fallback_model,
                contents=contents,
                config=config,
            )
            return response, fallback_model
        raise


def _dedupe_keywords(items: list[KeywordItem]) -> list[KeywordItem]:
    seen: dict[str, KeywordItem] = {}
    for item in items:
        clean_term = re.sub(r"\s+", " ", item.term).strip()
        if not clean_term or len(clean_term) < 2:
            continue
        key = clean_term.lower()
        if key not in seen or item.weight > seen[key].weight:
            seen[key] = KeywordItem(
                term=clean_term,
                category=item.category,
                weight=round(float(item.weight), 2),
            )
    return list(seen.values())


def _fallback_extract_keywords(req: KeywordExtractionRequest) -> list[KeywordItem]:
    items: list[KeywordItem] = []

    for kw in req.manual_keywords:
        if kw.strip():
            items.append(KeywordItem(term=kw.strip(), category="required", weight=2.0))

    for part in re.split(r"[,;\n/|]+", req.skills):
        token = part.strip()
        if len(token) >= 2:
            items.append(KeywordItem(term=token, category="skill", weight=1.5))

    if req.role_title.strip():
        items.append(KeywordItem(term=req.role_title.strip(), category="role", weight=1.5))

    combined = f"{req.description} {req.extra_notes}"
    for match in re.findall(r"[A-Za-z][A-Za-z0-9+#.-]{1,24}", combined):
        if match.lower() not in FALLBACK_STOP_WORDS and len(match) >= 3:
            items.append(KeywordItem(term=match, category="domain", weight=1.0))

    return _dedupe_keywords(items)[:25]


def _build_keyword_prompt(req: KeywordExtractionRequest) -> str:
    return f"""
You are an expert technical recruiter and ATS keyword strategist.
Analyze the HR hiring requirements below and return a high-signal array of 12 to 25 concise ATS keywords/phrases that actually appear in strong resumes for this role.

Rules:
- Include core technical skills, frameworks, tools, job titles, and important domain terms.
- Include common resume abbreviations/variants only if distinct and useful (e.g., "TypeScript", "React", "AWS").
- Keep each keyword short (1 to 3 words). Avoid generic fluff words like "hardworking", "passionate", "team player".
- Assign category ("required", "skill", "tool", "role", or "domain") and weight (1.0 standard, 1.5 important, 2.0 must-have).

HR Requirements:
- Role Title: {req.role_title}
- Experience: {req.experience or "Not specified"}
- Skills Mentioned: {req.skills or "Not specified"}
- Manual Must-Have Keywords: {", ".join(req.manual_keywords) or "None"}
- Extra Notes: {req.extra_notes or "None"}
- Detailed Description:
{req.description}
""".strip()


async def extract_keywords(req: KeywordExtractionRequest) -> KeywordExtractionResponse:
    manual_items = [
        KeywordItem(term=kw.strip(), category="required", weight=2.0)
        for kw in req.manual_keywords
        if kw.strip()
    ]

    client = _get_client()
    if client is None:
        return KeywordExtractionResponse(
            keywords=_fallback_extract_keywords(req),
            source="fallback",
            model_used="local-fallback",
            warning="GEMINI_API_KEY is not configured. Using local keyword extraction fallback.",
        )

    prompt = _build_keyword_prompt(req)

    try:
        response, model_used = await _generate_content_with_fallback(
            client=client,
            contents=prompt,
            config=types.GenerateContentConfig(
                response_mime_type="application/json",
                response_schema=_GeminiKeywordList,
                temperature=0.2,
            ),
        )
        parsed = _GeminiKeywordList.model_validate_json(response.text or "{}")
        merged = _dedupe_keywords([*manual_items, *parsed.keywords])
        return KeywordExtractionResponse(
            keywords=merged,
            source="gemini",
            model_used=model_used,
        )
    except Exception as exc:
        detail = _format_error_detail(exc)
        logger.warning("Gemini keyword extraction failed (%s): %s", detail, exc)
        return KeywordExtractionResponse(
            keywords=_fallback_extract_keywords(req),
            source="fallback",
            model_used=settings.gemini_model,
            warning=f"Gemini keyword call failed ({detail}); used local fallback.",
        )


def _fallback_summarize_candidate(candidate: CandidateChunkInput) -> CandidateSummaryResult:
    matched_preview = ", ".join(candidate.matched_keywords[:6]) or "general profile terms"
    fit: FitLabel = (
        "Strong Fit"
        if candidate.match_score >= 75
        else "Good Fit" if candidate.match_score >= 50 else "Partial Fit"
    )
    excerpt = re.sub(r"\s+", " ", candidate.text_chunk).strip()[:220]
    highlights = [
        f"Matched {len(candidate.matched_keywords)} keywords ({candidate.match_score:.0f}% score)",
        f"Key matches: {matched_preview}",
    ]
    if candidate.missing_keywords:
        highlights.append(f"Missing: {', '.join(candidate.missing_keywords[:4])}")
    return CandidateSummaryResult(
        resume_id=candidate.resume_id,
        summary=f"{candidate.filename} achieved a {candidate.match_score:.0f}% match with {matched_preview}. Excerpt: {excerpt}...",
        highlights=highlights,
        fit_label=fit,
    )


async def _summarize_one_with_gemini(
    client: genai.Client,
    req: SummarizeRequest,
    candidate: CandidateChunkInput,
    semaphore: asyncio.Semaphore,
) -> CandidateSummaryResult:
    prompt = f"""
You are an HR screening assistant. Summarize this candidate's relevant resume excerpt against the target job.

Target Role: {req.role_title}
Required Skills: {req.skills or "Not specified"}
Experience Required: {req.experience or "Not specified"}
Job Description: {req.description}

Candidate File: {candidate.filename}
ATS Match Score: {candidate.match_score:.1f}%
Matched Keywords: {", ".join(candidate.matched_keywords) or "None"}
Missing Keywords: {", ".join(candidate.missing_keywords) or "None"}

Extracted Resume Chunk:
{candidate.text_chunk[:4500]}

Return JSON with:
- summary: 2 concise sentences explaining why this candidate fits or where gaps exist.
- highlights: 2 to 4 short bullet strings (max 12 words each).
- fit_label: one of "Strong Fit", "Good Fit", or "Partial Fit".
""".strip()

    async with semaphore:
        response, _ = await _generate_content_with_fallback(
            client=client,
            contents=prompt,
            config=types.GenerateContentConfig(
                response_mime_type="application/json",
                response_schema=_GeminiCandidateSummary,
                temperature=0.2,
            ),
        )
        parsed = _GeminiCandidateSummary.model_validate_json(response.text or "{}")
        return CandidateSummaryResult(
            resume_id=candidate.resume_id,
            summary=parsed.summary.strip(),
            highlights=[h.strip() for h in parsed.highlights if h.strip()][:4],
            fit_label=parsed.fit_label,
        )


async def summarize_candidates(req: SummarizeRequest) -> SummarizeResponse:
    client = _get_client()
    if client is None:
        return SummarizeResponse(
            summaries=[_fallback_summarize_candidate(c) for c in req.candidates],
            source="fallback",
            model_used="local-fallback",
            warning="GEMINI_API_KEY is not configured. Showing local extractive summaries.",
        )

    semaphore = asyncio.Semaphore(MAX_CONCURRENT_AI_CALLS)
    tasks = [
        _summarize_one_with_gemini(client, req, candidate, semaphore)
        for candidate in req.candidates
    ]

    results = await asyncio.gather(*tasks, return_exceptions=True)
    summaries: list[CandidateSummaryResult] = []
    failed_count = 0

    for candidate, outcome in zip(req.candidates, results):
        if isinstance(outcome, Exception):
            failed_count += 1
            logger.warning(
                "Gemini summary failed for %s (%s): %s",
                candidate.filename,
                _format_error_detail(outcome),
                outcome,
            )
            summaries.append(_fallback_summarize_candidate(candidate))
        else:
            summaries.append(outcome)

    warning = None
    source: str = "gemini"
    if failed_count == len(req.candidates):
        source = "fallback"
        warning = "Gemini summarization failed for this batch; showing local extractive summaries."
    elif failed_count > 0:
        warning = f"Gemini summarization fell back to local summaries for {failed_count} resume(s)."

    return SummarizeResponse(
        summaries=summaries,
        source=source,  # type: ignore[arg-type]
        model_used=settings.gemini_model,
        warning=warning,
    )
