export type KeywordCategory = "required" | "skill" | "tool" | "role" | "domain";
export type FitLabel = "Strong Fit" | "Good Fit" | "Partial Fit";

export interface KeywordItem {
  term: string;
  category: KeywordCategory;
  weight: number;
}

export interface JobCriteria {
  roleTitle: string;
  description: string;
  skills: string;
  experience: string;
  extraNotes: string;
  manualKeywords: string[];
}

export interface OcrBlock {
  block_type: string;
  page: number;
  text: string;
}

export interface ParsedResume {
  /** Assigned by server when persisted; temporary local ID before upload finishes */
  resumeId: string;
  serverStored: boolean;
  filename: string;
  sizeBytes: number;
  pageCount: number;
  text: string;
  ocrBlocks?: OcrBlock[];
  ocrMode?: string;
  parseError?: string;
}

export interface MatchedCandidate {
  resume: ParsedResume;
  matchScore: number;
  matchedKeywords: string[];
  missingKeywords: string[];
  textChunk: string;
  summary?: string;
  highlights?: string[];
  fitLabel?: FitLabel;
}

export interface KeywordExtractionResponse {
  keywords: KeywordItem[];
  source: "gemini" | "fallback";
  model_used: string;
  warning?: string | null;
}

export interface CandidateSummaryResult {
  resume_id: string;
  summary: string;
  highlights: string[];
  fit_label: FitLabel;
}

export interface SummarizeResponse {
  summaries: CandidateSummaryResult[];
  source: "gemini" | "fallback";
  model_used: string;
  warning?: string | null;
}

export interface StoredResumeMeta {
  resume_id: string;
  original_filename: string;
  size_bytes: number;
  uploaded_at: string;
}

export interface ResumeOcrResponse {
  resume_id: string;
  filename: string;
  size_bytes: number;
  page_count: number;
  text: string;
  blocks: OcrBlock[];
  mode_used: string;
  cached: boolean;
  parse_error?: string | null;
}

export interface HealthStatus {
  status: string;
  gemini_configured: boolean;
  gemini_model: string;
  datalab_configured: boolean;
  datalab_mode: string;
  stored_resumes_count: number;
}
