import * as React from "react";
import { Loader2, Plus, Sparkles, X } from "lucide-react";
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
import { Textarea } from "@/components/ui/textarea";
import type { JobCriteria } from "@/types/ats";

interface JobCriteriaFormProps {
  criteria: JobCriteria;
  onChange: (next: JobCriteria) => void;
  onGenerateKeywords: () => void;
  isGenerating: boolean;
  onBack: () => void;
}

export function JobCriteriaForm({
  criteria,
  onChange,
  onGenerateKeywords,
  isGenerating,
  onBack,
}: JobCriteriaFormProps) {
  const [keywordDraft, setKeywordDraft] = React.useState("");

  const addManualKeyword = () => {
    const clean = keywordDraft.trim();
    if (!clean) return;
    const exists = criteria.manualKeywords.some(
      (k) => k.toLowerCase() === clean.toLowerCase(),
    );
    if (!exists) {
      onChange({
        ...criteria,
        manualKeywords: [...criteria.manualKeywords, clean],
      });
    }
    setKeywordDraft("");
  };

  const removeManualKeyword = (term: string) => {
    onChange({
      ...criteria,
      manualKeywords: criteria.manualKeywords.filter((k) => k !== term),
    });
  };

  const canSubmit =
    criteria.roleTitle.trim().length > 0 && criteria.description.trim().length > 0;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg">2. Describe the Ideal Candidate</CardTitle>
        <CardDescription>
          Provide role details, required skills, experience, and must-have keywords. Gemini
          will expand this into a weighted ATS keyword array you can edit before filtering.
        </CardDescription>
      </CardHeader>

      <CardContent className="space-y-5">
        <div className="grid gap-4 md:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor="role-title">Target Role / Job Title *</Label>
            <Input
              id="role-title"
              placeholder="e.g., Senior Full-Stack Engineer"
              value={criteria.roleTitle}
              onChange={(e) => onChange({ ...criteria, roleTitle: e.target.value })}
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="experience">Experience Required</Label>
            <Input
              id="experience"
              placeholder="e.g., 4+ years, Senior / Lead level"
              value={criteria.experience}
              onChange={(e) => onChange({ ...criteria, experience: e.target.value })}
            />
          </div>
        </div>

        <div className="space-y-2">
          <Label htmlFor="skills">Core Skills &amp; Technologies</Label>
          <Input
            id="skills"
            placeholder="e.g., React, TypeScript, Python, FastAPI, PostgreSQL, AWS"
            value={criteria.skills}
            onChange={(e) => onChange({ ...criteria, skills: e.target.value })}
          />
        </div>

        <div className="space-y-2">
          <Label htmlFor="description">Detailed Role Description *</Label>
          <Textarea
            id="description"
            rows={5}
            placeholder="Describe responsibilities, ideal background, project scale, domain expertise, or specific problems this hire will solve..."
            value={criteria.description}
            onChange={(e) => onChange({ ...criteria, description: e.target.value })}
          />
        </div>

        <div className="space-y-2">
          <Label htmlFor="extra-notes">
            Additional Preferences (Education, Certifications, Domain)
          </Label>
          <Input
            id="extra-notes"
            placeholder="e.g., Fintech or SaaS background, B.S. in CS, Kubernetes"
            value={criteria.extraNotes}
            onChange={(e) => onChange({ ...criteria, extraNotes: e.target.value })}
          />
        </div>

        <div className="space-y-2">
          <Label htmlFor="manual-keywords">
            Manual Must-Have Keywords (Higher Weight: 2.0x)
          </Label>
          <div className="flex gap-2">
            <Input
              id="manual-keywords"
              placeholder="Add a must-have keyword and press Enter..."
              value={keywordDraft}
              onChange={(e) => setKeywordDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  addManualKeyword();
                }
              }}
            />
            <Button type="button" variant="secondary" onClick={addManualKeyword}>
              <Plus className="h-4 w-4" />
              Add
            </Button>
          </div>
          {criteria.manualKeywords.length > 0 && (
            <div className="flex flex-wrap gap-1.5 pt-1">
              {criteria.manualKeywords.map((term) => (
                <Badge key={term} variant="default" className="pr-1">
                  {term}
                  <button
                    type="button"
                    aria-label={`Remove ${term}`}
                    onClick={() => removeManualKeyword(term)}
                    className="ml-1 rounded-xs p-0.5 hover:bg-primary-foreground/20 cursor-pointer"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </Badge>
              ))}
            </div>
          )}
        </div>
      </CardContent>

      <CardFooter className="justify-between">
        <Button variant="outline" onClick={onBack}>
          Back to Resumes
        </Button>
        <Button onClick={onGenerateKeywords} disabled={!canSubmit || isGenerating}>
          {isGenerating ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              Generating Keywords...
            </>
          ) : (
            <>
              <Sparkles className="h-4 w-4" />
              Generate AI Keywords
            </>
          )}
        </Button>
      </CardFooter>
    </Card>
  );
}
