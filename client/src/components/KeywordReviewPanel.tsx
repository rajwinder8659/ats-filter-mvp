import * as React from "react";
import { AlertTriangle, Filter, Loader2, Plus, SlidersHorizontal, X } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import type { KeywordItem } from "@/types/ats";

interface KeywordReviewPanelProps {
  keywords: KeywordItem[];
  onChangeKeywords: (next: KeywordItem[]) => void;
  minScore: number;
  onChangeMinScore: (value: number) => void;
  totalResumes: number;
  liveShortlistCount: number;
  warning: string | null;
  isFiltering: boolean;
  onRunFilterAndSummarize: () => void;
  onBack: () => void;
}

const WEIGHT_CYCLE = [1.0, 1.5, 2.0];

function nextWeight(current: number): number {
  const index = WEIGHT_CYCLE.findIndex((w) => Math.abs(w - current) < 0.1);
  return WEIGHT_CYCLE[(index + 1) % WEIGHT_CYCLE.length];
}

export function KeywordReviewPanel({
  keywords,
  onChangeKeywords,
  minScore,
  onChangeMinScore,
  totalResumes,
  liveShortlistCount,
  warning,
  isFiltering,
  onRunFilterAndSummarize,
  onBack,
}: KeywordReviewPanelProps) {
  const [newTerm, setNewTerm] = React.useState("");

  const addKeyword = () => {
    const clean = newTerm.trim();
    if (!clean) return;
    const exists = keywords.some(
      (k) => k.term.toLowerCase() === clean.toLowerCase(),
    );
    if (!exists) {
      onChangeKeywords([
        ...keywords,
        { term: clean, category: "required", weight: 2.0 },
      ]);
    }
    setNewTerm("");
  };

  const removeKeyword = (term: string) => {
    onChangeKeywords(keywords.filter((k) => k.term !== term));
  };

  const cycleWeight = (term: string) => {
    onChangeKeywords(
      keywords.map((k) =>
        k.term === term ? { ...k, weight: nextWeight(k.weight) } : k,
      ),
    );
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg">3. Review &amp; Edit ATS Keywords</CardTitle>
        <CardDescription>
          Add, remove, or click any keyword badge to adjust its priority weight (1x, 1.5x,
          2x) before running the percentage filter and AI candidate summaries.
        </CardDescription>
      </CardHeader>

      <CardContent className="space-y-6">
        {warning && (
          <Alert variant="warning">
            <AlertTriangle className="h-4 w-4" />
            <AlertDescription>{warning}</AlertDescription>
          </Alert>
        )}

        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Label>Active ATS Keywords ({keywords.length})</Label>
            <span className="text-xs text-muted-foreground">
              Click a badge to cycle weight: 1x → 1.5x → 2x
            </span>
          </div>

          <div className="flex gap-2">
            <Input
              placeholder="Add custom keyword (e.g., GraphQL, Docker, FinTech)..."
              value={newTerm}
              onChange={(e) => setNewTerm(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  addKeyword();
                }
              }}
            />
            <Button type="button" variant="secondary" onClick={addKeyword}>
              <Plus className="h-4 w-4" />
              Add
            </Button>
          </div>

          <div className="flex flex-wrap gap-2 rounded-lg border bg-muted/20 p-4">
            {keywords.length === 0 ? (
              <p className="text-xs text-muted-foreground">
                No keywords yet. Add at least one keyword to filter resumes.
              </p>
            ) : (
              keywords.map((item) => (
                <Badge
                  key={item.term}
                  variant={item.weight >= 2 ? "default" : "secondary"}
                  className="gap-1.5 py-1 pl-2.5 pr-1 text-xs"
                >
                  <button
                    type="button"
                    onClick={() => cycleWeight(item.term)}
                    className="inline-flex items-center gap-1.5 cursor-pointer"
                    title="Click to change keyword weight"
                  >
                    <span>{item.term}</span>
                    <span className="rounded bg-background/20 px-1 text-[10px] font-normal">
                      {item.weight}x
                    </span>
                  </button>
                  <button
                    type="button"
                    aria-label={`Remove ${item.term}`}
                    onClick={() => removeKeyword(item.term)}
                    className="rounded-xs p-0.5 hover:bg-background/25 cursor-pointer"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </Badge>
              ))
            )}
          </div>
        </div>

        <Separator />

        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <SlidersHorizontal className="h-4 w-4 text-muted-foreground" />
              <Label htmlFor="min-score-slider">
                Minimum Match Threshold: <span className="font-semibold">{minScore}%</span>
              </Label>
            </div>
            <Badge variant={liveShortlistCount > 0 ? "success" : "warning"}>
              {liveShortlistCount} of {totalResumes} resumes match ≥ {minScore}%
            </Badge>
          </div>

          <input
            id="min-score-slider"
            type="range"
            min={0}
            max={95}
            step={5}
            value={minScore}
            onChange={(e) => onChangeMinScore(Number(e.target.value))}
            className="w-full accent-primary cursor-pointer"
          />
          <div className="flex justify-between text-[11px] text-muted-foreground">
            <span>0% (All resumes)</span>
            <span>50% (Balanced)</span>
            <span>95% (Strict)</span>
          </div>
        </div>
      </CardContent>

      <CardFooter className="justify-between">
        <Button variant="outline" onClick={onBack} disabled={isFiltering}>
          Back to Criteria
        </Button>
        <Button
          onClick={onRunFilterAndSummarize}
          disabled={keywords.length === 0 || totalResumes === 0 || isFiltering}
        >
          {isFiltering ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              Filtering &amp; Summarizing...
            </>
          ) : (
            <>
              <Filter className="h-4 w-4" />
              Filter &amp; Summarize ({liveShortlistCount})
            </>
          )}
        </Button>
      </CardFooter>
    </Card>
  );
}
