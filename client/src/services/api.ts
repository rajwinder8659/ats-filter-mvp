import type {
  CandidateSummaryResult,
  HealthStatus,
  JobCriteria,
  KeywordExtractionResponse,
  MatchedCandidate,
  ResumeOcrResponse,
  StoredResumeMeta,
  SummarizeResponse,
} from "@/types/ats";

const UPLOAD_BATCH_SIZE = 20;
const OCR_CONCURRENCY = 4;
const SUMMARIZE_BATCH_SIZE = 12;

async function parseJsonOrThrow<T>(response: Response): Promise<T> {
  if (!response.ok) {
    const detail = await response.text().catch(() => response.statusText);
    throw new Error(detail || `Request failed with status ${response.status}`);
  }
  return (await response.json()) as T;
}

export async function fetchHealth(): Promise<HealthStatus> {
  const res = await fetch("/api/health");
  return parseJsonOrThrow<HealthStatus>(res);
}

export async function uploadResumesInBatches(
  files: File[],
  onProgress?: (uploadedCount: number, total: number) => void,
): Promise<StoredResumeMeta[]> {
  const allUploaded: StoredResumeMeta[] = [];

  for (let i = 0; i < files.length; i += UPLOAD_BATCH_SIZE) {
    const batch = files.slice(i, i + UPLOAD_BATCH_SIZE);
    const formData = new FormData();
    batch.forEach((file) => formData.append("files", file));

    const res = await fetch("/api/resumes/upload", {
      method: "POST",
      body: formData,
    });
    const data = await parseJsonOrThrow<{ uploaded: StoredResumeMeta[] }>(res);
    allUploaded.push(...data.uploaded);
    onProgress?.(Math.min(i + batch.length, files.length), files.length);
  }

  return allUploaded;
}

export async function ocrSingleResumeApi(resumeId: string): Promise<ResumeOcrResponse> {
  const res = await fetch(`/api/resumes/${encodeURIComponent(resumeId)}/ocr`, {
    method: "POST",
  });
  return parseJsonOrThrow<ResumeOcrResponse>(res);
}

export async function ocrResumesInPool(
  uploaded: StoredResumeMeta[],
  onProgress?: (completed: number, total: number) => void,
): Promise<ResumeOcrResponse[]> {
  const results = new Array<ResumeOcrResponse>(uploaded.length);
  let nextIndex = 0;
  let completed = 0;

  async function worker() {
    while (nextIndex < uploaded.length) {
      const current = nextIndex;
      nextIndex += 1;
      const meta = uploaded[current];
      try {
        results[current] = await ocrSingleResumeApi(meta.resume_id);
      } catch (err) {
        results[current] = {
          resume_id: meta.resume_id,
          filename: meta.original_filename,
          size_bytes: meta.size_bytes,
          page_count: 0,
          text: "",
          blocks: [],
          mode_used: "lite",
          cached: false,
          parse_error:
            err instanceof Error ? err.message : "Failed to run Datalab OCR.",
        };
      }
      completed += 1;
      onProgress?.(completed, uploaded.length);
    }
  }

  const workerCount = Math.min(OCR_CONCURRENCY, uploaded.length);
  await Promise.all(Array.from({ length: workerCount }, () => worker()));
  return results;
}

export async function clearStoredResumesOnServer(): Promise<{ removed: number }> {
  const res = await fetch("/api/resumes", { method: "DELETE" });
  return parseJsonOrThrow<{ removed: number }>(res);
}

export async function extractKeywordsApi(
  criteria: JobCriteria,
): Promise<KeywordExtractionResponse> {
  const res = await fetch("/api/keywords", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      role_title: criteria.roleTitle,
      description: criteria.description,
      skills: criteria.skills,
      experience: criteria.experience,
      extra_notes: criteria.extraNotes,
      manual_keywords: criteria.manualKeywords,
    }),
  });
  return parseJsonOrThrow<KeywordExtractionResponse>(res);
}

export async function summarizeCandidatesApi(
  criteria: JobCriteria,
  candidates: MatchedCandidate[],
  onBatchProgress?: (completed: number, total: number) => void,
): Promise<{
  summaries: CandidateSummaryResult[];
  source: "gemini" | "fallback";
  warning?: string | null;
}> {
  const allSummaries: CandidateSummaryResult[] = [];
  let source: "gemini" | "fallback" = "gemini";
  let warning: string | null | undefined = null;

  for (let i = 0; i < candidates.length; i += SUMMARIZE_BATCH_SIZE) {
    const slice = candidates.slice(i, i + SUMMARIZE_BATCH_SIZE);
    const res = await fetch("/api/summarize", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        role_title: criteria.roleTitle,
        description: criteria.description,
        skills: criteria.skills,
        experience: criteria.experience,
        candidates: slice.map((c) => ({
          resume_id: c.resume.resumeId,
          filename: c.resume.filename,
          match_score: c.matchScore,
          matched_keywords: c.matchedKeywords,
          missing_keywords: c.missingKeywords,
          text_chunk: c.textChunk,
        })),
      }),
    });

    const batchResult = await parseJsonOrThrow<SummarizeResponse>(res);
    allSummaries.push(...batchResult.summaries);
    if (batchResult.source === "fallback") source = "fallback";
    if (batchResult.warning) warning = batchResult.warning;

    onBatchProgress?.(Math.min(i + slice.length, candidates.length), candidates.length);
  }

  return { summaries: allSummaries, source, warning };
}

export async function downloadShortlistZip(
  candidates: MatchedCandidate[],
  includeCsv: boolean,
  archiveName = "shortlisted-resumes.zip",
): Promise<void> {
  const res = await fetch("/api/resumes/export", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      include_csv: includeCsv,
      archive_name: archiveName,
      candidates: candidates.map((c) => ({
        resume_id: c.resume.resumeId,
        filename: c.resume.filename,
        match_score: c.matchScore,
        matched_keywords: c.matchedKeywords,
        missing_keywords: c.missingKeywords,
        fit_label: c.fitLabel ?? "",
        summary: c.summary ?? "",
      })),
    }),
  });

  if (!res.ok) {
    const detail = await res.text().catch(() => res.statusText);
    throw new Error(detail || "Failed to export ZIP archive.");
  }

  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = archiveName.endsWith(".zip") ? archiveName : `${archiveName}.zip`;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

export function getSingleResumeDownloadUrl(resumeId: string): string {
  return `/api/resumes/${encodeURIComponent(resumeId)}/download`;
}

export function getResumeOcrJsonUrl(resumeId: string): string {
  return `/api/resumes/${encodeURIComponent(resumeId)}/ocr-json`;
}
