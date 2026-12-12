import * as React from "react";
import { AlertTriangle, FileArchive, Loader2, Sparkles } from "lucide-react";
import { CandidateCard } from "@/components/CandidateCard";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import { Separator } from "@/components/ui/separator";
import type { MatchedCandidate } from "@/types/ats";

interface CandidateResultsPanelProps {
  shortlisted: MatchedCandidate[];
  totalResumes: number;
  minScore: number;
  isSummarizing: boolean;
  summaryProgress: { completed: number; total: number };
  summaryWarning: string | null;
  isExporting: boolean;
  onExportZip: (selected: MatchedCandidate[], includeCsv: boolean) => void;
  onBackToKeywords: () => void;
}

export function CandidateResultsPanel({
  shortlisted,
  totalResumes,
  minScore,
  isSummarizing,
  summaryProgress,
  summaryWarning,
  isExporting,
  onExportZip,
  onBackToKeywords,
}: CandidateResultsPanelProps) {
  const [selectedIds, setSelectedIds] = React.useState<Set<string>>(new Set());
  const [includeCsv, setIncludeCsv] = React.useState(true);
  const [expandedChunks, setExpandedChunks] = React.useState<Set<string>>(new Set());

  React.useEffect(() => {
    setSelectedIds(new Set(shortlisted.map((c) => c.resume.resumeId)));
  }, [shortlisted]);

  const toggleSelect = (id: string, checked: boolean) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (checked) next.add(id);
      else next.delete(id);
      return next;
    });
  };

  const toggleAll = (checked: boolean) => {
    setSelectedIds(
      checked ? new Set(shortlisted.map((c) => c.resume.resumeId)) : new Set(),
    );
  };

  const toggleChunk = (id: string) => {
    setExpandedChunks((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const selectedCandidates = shortlisted.filter((c) =>
    selectedIds.has(c.resume.resumeId),
  );
  const allSelected =
    shortlisted.length > 0 && selectedCandidates.length === shortlisted.length;
  const summaryPercent =
    summaryProgress.total > 0
      ? Math.round((summaryProgress.completed / summaryProgress.total) * 100)
      : 0;

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <CardTitle className="text-lg">
                4. Shortlisted Candidates ({shortlisted.length} / {totalResumes})
              </CardTitle>
              <CardDescription>
                Filtered at ≥ {minScore}% keyword match. Select candidates to download a
                ZIP directly from server storage.
              </CardDescription>
            </div>
            <Button variant="outline" size="sm" onClick={onBackToKeywords}>
              Adjust Keywords / Threshold
            </Button>
          </div>
        </CardHeader>

        <CardContent className="space-y-4">
          {isSummarizing && (
            <div className="space-y-1.5 rounded-lg border bg-muted/30 p-3.5">
              <div className="flex items-center justify-between text-xs font-medium">
                <span className="inline-flex items-center gap-1.5">
                  <Sparkles className="h-3.5 w-3.5" />
                  Generating AI Summaries from Extracted Chunks
                </span>
                <span>
                  {summaryProgress.completed} / {summaryProgress.total} ({summaryPercent}%)
                </span>
              </div>
              <Progress value={summaryPercent} />
            </div>
          )}

          {summaryWarning && (
            <Alert variant="warning">
              <AlertTriangle className="h-4 w-4" />
              <AlertDescription>{summaryWarning}</AlertDescription>
            </Alert>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-muted/30 px-4 py-3">
            <div className="flex flex-wrap items-center gap-5">
              <div className="flex items-center gap-2">
                <Checkbox
                  id="select-all"
                  checked={allSelected}
                  onCheckedChange={toggleAll}
                  disabled={shortlisted.length === 0}
                />
                <Label htmlFor="select-all" className="cursor-pointer text-xs">
                  Select All ({selectedCandidates.length} selected)
                </Label>
              </div>

              <Separator orientation="vertical" className="hidden h-4 sm:block" />

              <div className="flex items-center gap-2">
                <Checkbox
                  id="include-csv"
                  checked={includeCsv}
                  onCheckedChange={setIncludeCsv}
                />
                <Label htmlFor="include-csv" className="cursor-pointer text-xs">
                  Include <code>shortlisted_summary.csv</code> in ZIP
                </Label>
              </div>
            </div>

            <Button
              onClick={() => onExportZip(selectedCandidates, includeCsv)}
              disabled={selectedCandidates.length === 0 || isExporting}
            >
              {isExporting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Building ZIP...
                </>
              ) : (
                <>
                  <FileArchive className="h-4 w-4" />
                  Download ZIP ({selectedCandidates.length})
                </>
              )}
            </Button>
          </div>
        </CardContent>
      </Card>

      {shortlisted.length === 0 ? (
        <Card>
          <CardContent className="py-12 text-center">
            <p className="text-sm font-medium">
              No resumes met the {minScore}% threshold.
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              Try lowering the match percentage or editing the active keywords.
            </p>
            <Button variant="outline" className="mt-4" onClick={onBackToKeywords}>
              Adjust Threshold
            </Button>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-3">
          {shortlisted.map((candidate, index) => {
            const id = candidate.resume.resumeId;
            return (
              <CandidateCard
                key={id}
                rank={index + 1}
                candidate={candidate}
                isSelected={selectedIds.has(id)}
                isExpanded={expandedChunks.has(id)}
                isSummarizing={isSummarizing}
                onToggleSelect={(checked) => toggleSelect(id, checked)}
                onToggleExpand={() => toggleChunk(id)}
              />
            );
          })}
        </div>
      )}
    </div>
  );
}
