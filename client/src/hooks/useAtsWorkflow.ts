import * as React from "react";
import type { WorkflowStep } from "@/components/StepHeader";
import {
  clearStoredResumesOnServer,
  downloadShortlistZip,
  extractKeywordsApi,
  fetchHealth,
  ocrResumesInPool,
  summarizeCandidatesApi,
  uploadResumesInBatches,
} from "@/services/api";
import type {
  HealthStatus,
  JobCriteria,
  KeywordItem,
  MatchedCandidate,
  ParsedResume,
} from "@/types/ats";
import { filterAndRankResumes } from "@/utils/matcher";

const DEFAULT_CRITERIA: JobCriteria = {
  roleTitle: "",
  description: "",
  skills: "",
  experience: "",
  extraNotes: "",
  manualKeywords: [],
};

export function useAtsWorkflow() {
  const [activeStep, setActiveStep] = React.useState<WorkflowStep>(1);
  const [health, setHealth] = React.useState<HealthStatus | null>(null);
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);

  const [resumes, setResumes] = React.useState<ParsedResume[]>([]);
  const [isIngesting, setIsIngesting] = React.useState(false);
  const [parseProgress, setParseProgress] = React.useState({ completed: 0, total: 0 });
  const [uploadProgress, setUploadProgress] = React.useState({ completed: 0, total: 0 });

  const [criteria, setCriteria] = React.useState<JobCriteria>(DEFAULT_CRITERIA);
  const [keywords, setKeywords] = React.useState<KeywordItem[]>([]);
  const [keywordWarning, setKeywordWarning] = React.useState<string | null>(null);
  const [isGeneratingKeywords, setIsGeneratingKeywords] = React.useState(false);

  const [minScore, setMinScore] = React.useState(40);
  const [shortlisted, setShortlisted] = React.useState<MatchedCandidate[]>([]);
  const [isSummarizing, setIsSummarizing] = React.useState(false);
  const [summaryProgress, setSummaryProgress] = React.useState({ completed: 0, total: 0 });
  const [summaryWarning, setSummaryWarning] = React.useState<string | null>(null);
  const [isExporting, setIsExporting] = React.useState(false);

  React.useEffect(() => {
    fetchHealth()
      .then(setHealth)
      .catch(() => setHealth(null));
  }, []);

  const liveShortlistCount = React.useMemo(() => {
    if (resumes.length === 0 || keywords.length === 0) return 0;
    return filterAndRankResumes(resumes, keywords, minScore).shortlisted.length;
  }, [resumes, keywords, minScore]);

  const handleFilesSelected = React.useCallback(async (files: File[]) => {
    setErrorMessage(null);
    setIsIngesting(true);
    setParseProgress({ completed: 0, total: files.length });
    setUploadProgress({ completed: 0, total: files.length });

    try {
      const uploadedMeta = await uploadResumesInBatches(files, (completed, total) =>
        setUploadProgress({ completed, total }),
      );

      setParseProgress({ completed: 0, total: uploadedMeta.length });
      const ocrBatch = await ocrResumesInPool(uploadedMeta, (completed, total) =>
        setParseProgress({ completed, total }),
      );

      const merged: ParsedResume[] = ocrBatch.map((ocr) => ({
        resumeId: ocr.resume_id,
        serverStored: true,
        filename: ocr.filename,
        sizeBytes: ocr.size_bytes,
        pageCount: ocr.page_count,
        text: ocr.text,
        ocrBlocks: ocr.blocks,
        ocrMode: ocr.mode_used,
        parseError: ocr.parse_error ?? undefined,
      }));

      setResumes((prev) => [...prev, ...merged]);
      fetchHealth()
        .then(setHealth)
        .catch(() => {});
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : "Failed to process uploaded PDFs.",
      );
    } finally {
      setIsIngesting(false);
    }
  }, []);

  const handleClearAllResumes = React.useCallback(async () => {
    setErrorMessage(null);
    try {
      await clearStoredResumesOnServer();
      setResumes([]);
      setShortlisted([]);
      fetchHealth()
        .then(setHealth)
        .catch(() => {});
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : "Failed to clear server resumes.",
      );
    }
  }, []);

  const handleGenerateKeywords = React.useCallback(async () => {
    setErrorMessage(null);
    setKeywordWarning(null);
    setIsGeneratingKeywords(true);

    try {
      const response = await extractKeywordsApi(criteria);
      setKeywords(response.keywords);
      setKeywordWarning(response.warning ?? null);
      setActiveStep(3);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : "Failed to generate ATS keywords.",
      );
    } finally {
      setIsGeneratingKeywords(false);
    }
  }, [criteria]);

  const handleRunFilterAndSummarize = React.useCallback(async () => {
    setErrorMessage(null);
    setSummaryWarning(null);

    const { shortlisted: matched } = filterAndRankResumes(resumes, keywords, minScore);
    setShortlisted(matched);
    setActiveStep(4);

    if (matched.length === 0) return;

    setIsSummarizing(true);
    setSummaryProgress({ completed: 0, total: matched.length });

    try {
      const result = await summarizeCandidatesApi(
        criteria,
        matched,
        (completed, total) => setSummaryProgress({ completed, total }),
      );

      const summaryMap = new Map(result.summaries.map((item) => [item.resume_id, item]));
      setShortlisted((prev) =>
        prev.map((candidate) => {
          const found = summaryMap.get(candidate.resume.resumeId);
          if (!found) return candidate;
          return {
            ...candidate,
            summary: found.summary,
            highlights: found.highlights,
            fitLabel: found.fit_label,
          };
        }),
      );
      setSummaryWarning(result.warning ?? null);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : "Failed to generate candidate summaries.",
      );
    } finally {
      setIsSummarizing(false);
    }
  }, [criteria, keywords, minScore, resumes]);

  const handleExportZip = React.useCallback(
    async (selected: MatchedCandidate[], includeCsv: boolean) => {
      setErrorMessage(null);
      setIsExporting(true);
      try {
        const slug = criteria.roleTitle
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, "-")
          .replace(/^-|-$/g, "");
        const archiveName = slug ? `${slug}-shortlist.zip` : "shortlisted-resumes.zip";
        await downloadShortlistZip(selected, includeCsv, archiveName);
      } catch (err) {
        setErrorMessage(
          err instanceof Error ? err.message : "Failed to download ZIP archive.",
        );
      } finally {
        setIsExporting(false);
      }
    },
    [criteria.roleTitle],
  );

  const completedSteps: Record<WorkflowStep, boolean> = {
    1: resumes.length > 0,
    2: Boolean(criteria.roleTitle.trim() && criteria.description.trim() && keywords.length > 0),
    3: keywords.length > 0 && shortlisted.length > 0,
    4: shortlisted.some((c) => Boolean(c.summary)),
  };

  return {
    activeStep,
    setActiveStep,
    completedSteps,
    health,
    errorMessage,
    setErrorMessage,
    resumes,
    isIngesting,
    parseProgress,
    uploadProgress,
    handleFilesSelected,
    handleClearAllResumes,
    criteria,
    setCriteria,
    keywords,
    setKeywords,
    keywordWarning,
    isGeneratingKeywords,
    handleGenerateKeywords,
    minScore,
    setMinScore,
    liveShortlistCount,
    shortlisted,
    isSummarizing,
    summaryProgress,
    summaryWarning,
    handleRunFilterAndSummarize,
    isExporting,
    handleExportZip,
  };
}
