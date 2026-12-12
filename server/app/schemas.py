from typing import Literal, Optional
from pydantic import BaseModel, Field

KeywordCategory = Literal["required", "skill", "tool", "role", "domain"]
FitLabel = Literal["Strong Fit", "Good Fit", "Partial Fit"]


class KeywordExtractionRequest(BaseModel):
    role_title: str = Field(..., min_length=1, description="Target job role or title")
    description: str = Field(..., min_length=1, description="Detailed description of ideal candidate")
    skills: str = Field(default="", description="Comma-separated or free-text skills")
    experience: str = Field(default="", description="Required years or seniority level")
    extra_notes: str = Field(default="", description="Education, location, domain, or certifications")
    manual_keywords: list[str] = Field(default_factory=list, description="Explicit HR keywords")


class KeywordItem(BaseModel):
    term: str
    category: KeywordCategory = "skill"
    weight: float = Field(default=1.0, ge=0.5, le=3.0)


class KeywordExtractionResponse(BaseModel):
    keywords: list[KeywordItem]
    source: Literal["gemini", "fallback"]
    model_used: str
    warning: Optional[str] = None


class CandidateChunkInput(BaseModel):
    resume_id: str
    filename: str
    match_score: float = Field(..., ge=0, le=100)
    matched_keywords: list[str] = Field(default_factory=list)
    missing_keywords: list[str] = Field(default_factory=list)
    text_chunk: str = Field(..., min_length=1)


class SummarizeRequest(BaseModel):
    role_title: str
    description: str
    skills: str = ""
    experience: str = ""
    candidates: list[CandidateChunkInput] = Field(..., min_length=1)


class CandidateSummaryResult(BaseModel):
    resume_id: str
    summary: str
    highlights: list[str] = Field(default_factory=list)
    fit_label: FitLabel = "Good Fit"


class SummarizeResponse(BaseModel):
    summaries: list[CandidateSummaryResult]
    source: Literal["gemini", "fallback"]
    model_used: str
    warning: Optional[str] = None


class StoredResumeMeta(BaseModel):
    resume_id: str
    original_filename: str
    size_bytes: int
    uploaded_at: str


class UploadResumesResponse(BaseModel):
    uploaded: list[StoredResumeMeta]


class OcrBlock(BaseModel):
    block_type: str
    page: int = 1
    text: str


class ResumeOcrResponse(BaseModel):
    resume_id: str
    filename: str
    size_bytes: int
    page_count: int
    text: str
    blocks: list[OcrBlock] = Field(default_factory=list)
    mode_used: str
    cached: bool = False
    parse_error: Optional[str] = None


class ExportCandidateRow(BaseModel):
    resume_id: str
    filename: str
    match_score: float
    matched_keywords: list[str] = Field(default_factory=list)
    missing_keywords: list[str] = Field(default_factory=list)
    fit_label: str = ""
    summary: str = ""


class ExportZipRequest(BaseModel):
    candidates: list[ExportCandidateRow] = Field(..., min_length=1)
    include_csv: bool = True
    archive_name: str = "shortlisted-resumes.zip"
