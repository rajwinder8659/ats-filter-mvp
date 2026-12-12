import type { KeywordItem, MatchedCandidate, ParsedResume } from "@/types/ats";

const HEADER_CHAR_LIMIT = 550;
const CONTEXT_RADIUS = 170;
const MAX_CHUNK_LENGTH = 3600;

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * Build a boundary-aware regex so short tokens like "Go" or "Java" do not
 * falsely match "Google" or "JavaScript", while still matching symbols like "C++" or ".NET".
 */
function buildKeywordRegex(term: string): RegExp {
  const trimmed = term.trim();
  const escaped = escapeRegex(trimmed).replace(/\s+/g, "\\s+");
  const startsWithWord = /^[A-Za-z0-9]/.test(trimmed);
  const endsWithWord = /[A-Za-z0-9]$/.test(trimmed);

  const prefix = startsWithWord ? "(?<![A-Za-z0-9])" : "";
  const suffix = endsWithWord ? "(?![A-Za-z0-9])" : "";
  return new RegExp(`${prefix}${escaped}${suffix}`, "i");
}

function mergeRanges(ranges: Array<[number, number]>): Array<[number, number]> {
  if (ranges.length === 0) return [];
  const sorted = [...ranges].sort((a, b) => a[0] - b[0]);
  const merged: Array<[number, number]> = [sorted[0]];

  for (let i = 1; i < sorted.length; i += 1) {
    const [start, end] = sorted[i];
    const last = merged[merged.length - 1];
    if (start <= last[1] + 40) {
      last[1] = Math.max(last[1], end);
    } else {
      merged.push([start, end]);
    }
  }
  return merged;
}

/**
 * Extracts a compact, high-signal chunk from a resume consisting of:
 * 1. The opening header snippet (name, title, top summary)
 * 2. Merged context windows surrounding matched keywords
 */
export function extractRelevantChunk(text: string, matchedTerms: string[]): string {
  const cleanText = text.trim();
  if (!cleanText) return "";
  if (cleanText.length <= MAX_CHUNK_LENGTH) return cleanText;

  const ranges: Array<[number, number]> = [
    [0, Math.min(HEADER_CHAR_LIMIT, cleanText.length)],
  ];

  for (const term of matchedTerms) {
    const regex = buildKeywordRegex(term);
    const match = regex.exec(cleanText);
    if (match && typeof match.index === "number") {
      const start = Math.max(0, match.index - CONTEXT_RADIUS);
      const end = Math.min(
        cleanText.length,
        match.index + match[0].length + CONTEXT_RADIUS,
      );
      ranges.push([start, end]);
    }
  }

  const merged = mergeRanges(ranges);
  const parts: string[] = [];
  let totalLength = 0;

  for (const [start, end] of merged) {
    const slice = cleanText.slice(start, end).trim();
    if (!slice) continue;
    if (totalLength + slice.length > MAX_CHUNK_LENGTH) {
      const remaining = MAX_CHUNK_LENGTH - totalLength;
      if (remaining > 80) {
        parts.push(slice.slice(0, remaining));
      }
      break;
    }
    parts.push(slice);
    totalLength += slice.length + 5;
  }

  return parts.join("\n...\n");
}

export function scoreResumeAgainstKeywords(
  resume: ParsedResume,
  keywords: KeywordItem[],
): MatchedCandidate {
  if (keywords.length === 0 || !resume.text.trim()) {
    return {
      resume,
      matchScore: 0,
      matchedKeywords: [],
      missingKeywords: keywords.map((k) => k.term),
      textChunk: resume.text.slice(0, HEADER_CHAR_LIMIT),
    };
  }

  let totalWeight = 0;
  let matchedWeight = 0;
  const matchedKeywords: string[] = [];
  const missingKeywords: string[] = [];

  for (const item of keywords) {
    const weight = item.weight > 0 ? item.weight : 1;
    totalWeight += weight;

    const regex = buildKeywordRegex(item.term);
    if (regex.test(resume.text)) {
      matchedWeight += weight;
      matchedKeywords.push(item.term);
    } else {
      missingKeywords.push(item.term);
    }
  }

  const matchScore =
    totalWeight > 0 ? Math.round((matchedWeight / totalWeight) * 1000) / 10 : 0;

  return {
    resume,
    matchScore,
    matchedKeywords,
    missingKeywords,
    textChunk: extractRelevantChunk(resume.text, matchedKeywords),
  };
}

export function filterAndRankResumes(
  resumes: ParsedResume[],
  keywords: KeywordItem[],
  minScorePercent: number,
): { allScored: MatchedCandidate[]; shortlisted: MatchedCandidate[] } {
  const allScored = resumes
    .map((resume) => scoreResumeAgainstKeywords(resume, keywords))
    .sort((a, b) => b.matchScore - a.matchScore);

  const shortlisted = allScored.filter(
    (candidate) => candidate.matchScore >= minScorePercent,
  );

  return { allScored, shortlisted };
}
