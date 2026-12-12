import { ChevronDown, ChevronUp, Download, FileJson, Loader2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { getResumeOcrJsonUrl, getSingleResumeDownloadUrl } from "@/services/api";
import type { FitLabel, MatchedCandidate } from "@/types/ats";

interface CandidateCardProps {
  rank: number;
  candidate: MatchedCandidate;
  isSelected: boolean;
  isExpanded: boolean;
  isSummarizing: boolean;
  onToggleSelect: (checked: boolean) => void;
  onToggleExpand: () => void;
}

function fitBadgeVariant(label?: FitLabel) {
  if (label === "Strong Fit") return "success";
  if (label === "Partial Fit") return "warning";
  return "secondary";
}

export function CandidateCard({
  rank,
  candidate,
  isSelected,
  isExpanded,
  isSummarizing,
  onToggleSelect,
  onToggleExpand,
}: CandidateCardProps) {
  const { resume } = candidate;

  return (
    <Card>
      <CardContent className="space-y-3.5 pt-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <Checkbox
              checked={isSelected}
              onCheckedChange={onToggleSelect}
              aria-label={`Select ${resume.filename}`}
              className="mt-1"
            />
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-semibold text-muted-foreground">
                  #{rank}
                </span>
                <h4 className="text-sm font-semibold">{resume.filename}</h4>
                <Badge variant="default">
                  {candidate.matchScore.toFixed(0)}% Match
                </Badge>
                {candidate.fitLabel && (
                  <Badge variant={fitBadgeVariant(candidate.fitLabel)}>
                    {candidate.fitLabel}
                  </Badge>
                )}
              </div>
              <p className="mt-0.5 text-xs text-muted-foreground">
                {candidate.matchedKeywords.length} matched ·{" "}
                {candidate.missingKeywords.length} missing · {resume.pageCount} page(s)
              </p>
            </div>
          </div>

          {resume.serverStored && (
            <div className="flex items-center gap-2">
              {resume.ocrBlocks && resume.ocrBlocks.length > 0 && (
                <a
                  href={getResumeOcrJsonUrl(resume.resumeId)}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex h-8 items-center gap-1.5 rounded-md border border-input bg-background px-3 text-xs font-medium shadow-xs hover:bg-accent hover:text-accent-foreground"
                >
                  <FileJson className="h-3.5 w-3.5" />
                  OCR JSON
                </a>
              )}
              <a
                href={getSingleResumeDownloadUrl(resume.resumeId)}
                download={resume.filename}
                className="inline-flex h-8 items-center gap-1.5 rounded-md border border-input bg-background px-3 text-xs font-medium shadow-xs hover:bg-accent hover:text-accent-foreground"
              >
                <Download className="h-3.5 w-3.5" />
                PDF
              </a>
            </div>
          )}
        </div>

        {candidate.summary ? (
          <div className="rounded-lg border bg-muted/25 p-3.5 text-sm">
            <p className="leading-relaxed text-foreground">{candidate.summary}</p>
            {candidate.highlights && candidate.highlights.length > 0 && (
              <ul className="mt-2 list-disc space-y-1 pl-4 text-xs text-muted-foreground">
                {candidate.highlights.map((bullet, idx) => (
                  <li key={idx}>{bullet}</li>
                ))}
              </ul>
            )}
          </div>
        ) : isSummarizing ? (
          <div className="flex items-center gap-2 rounded-lg border bg-muted/20 p-3 text-xs text-muted-foreground">
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
            Waiting for AI summary...
          </div>
        ) : null}

        <div className="flex flex-wrap gap-1.5">
          {candidate.matchedKeywords.map((term) => (
            <Badge key={term} variant="success">
              {term}
            </Badge>
          ))}
          {candidate.missingKeywords.slice(0, 6).map((term) => (
            <Badge
              key={term}
              variant="outline"
              className="text-muted-foreground line-through"
            >
              {term}
            </Badge>
          ))}
          {candidate.missingKeywords.length > 6 && (
            <Badge variant="outline" className="text-muted-foreground">
              +{candidate.missingKeywords.length - 6} missing
            </Badge>
          )}
        </div>

        <div>
          <button
            type="button"
            onClick={onToggleExpand}
            className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground hover:text-foreground cursor-pointer"
          >
            {isExpanded ? (
              <>
                <ChevronUp className="h-3.5 w-3.5" />
                Hide extracted chunk sent to AI
              </>
            ) : (
              <>
                <ChevronDown className="h-3.5 w-3.5" />
                View extracted chunk sent to AI ({candidate.textChunk.length} chars)
              </>
            )}
          </button>

          {isExpanded && (
            <pre className="mt-2 max-h-48 overflow-y-auto whitespace-pre-wrap rounded-md border bg-muted/40 p-3 font-mono text-[11px] text-muted-foreground">
              {candidate.textChunk || "No text extracted."}
            </pre>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
