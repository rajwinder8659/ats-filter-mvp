import { AlertCircle } from "lucide-react";
import { CandidateResultsPanel } from "@/components/CandidateResultsPanel";
import { JobCriteriaForm } from "@/components/JobCriteriaForm";
import { KeywordReviewPanel } from "@/components/KeywordReviewPanel";
import { ResumeUploadPanel } from "@/components/ResumeUploadPanel";
import { StepHeader } from "@/components/StepHeader";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { useAtsWorkflow } from "@/hooks/useAtsWorkflow";

export function App() {
  const wf = useAtsWorkflow();

  return (
    <div className="min-h-screen bg-muted/30">
      <StepHeader
        activeStep={wf.activeStep}
        onStepSelect={wf.setActiveStep}
        completedSteps={wf.completedSteps}
        health={wf.health}
      />

      <main className="mx-auto max-w-6xl space-y-5 px-4 py-6 sm:px-6">
        {wf.errorMessage && (
          <Alert variant="destructive">
            <AlertCircle className="h-4 w-4" />
            <AlertTitle>Something went wrong</AlertTitle>
            <AlertDescription>{wf.errorMessage}</AlertDescription>
          </Alert>
        )}

        {wf.activeStep === 1 && (
          <ResumeUploadPanel
            resumes={wf.resumes}
            isProcessing={wf.isIngesting}
            parseProgress={wf.parseProgress}
            uploadProgress={wf.uploadProgress}
            onFilesSelected={wf.handleFilesSelected}
            onClearAll={wf.handleClearAllResumes}
            onContinue={() => wf.setActiveStep(2)}
          />
        )}

        {wf.activeStep === 2 && (
          <JobCriteriaForm
            criteria={wf.criteria}
            onChange={wf.setCriteria}
            onGenerateKeywords={wf.handleGenerateKeywords}
            isGenerating={wf.isGeneratingKeywords}
            onBack={() => wf.setActiveStep(1)}
          />
        )}

        {wf.activeStep === 3 && (
          <KeywordReviewPanel
            keywords={wf.keywords}
            onChangeKeywords={wf.setKeywords}
            minScore={wf.minScore}
            onChangeMinScore={wf.setMinScore}
            totalResumes={wf.resumes.length}
            liveShortlistCount={wf.liveShortlistCount}
            warning={wf.keywordWarning}
            isFiltering={wf.isSummarizing}
            onRunFilterAndSummarize={wf.handleRunFilterAndSummarize}
            onBack={() => wf.setActiveStep(2)}
          />
        )}

        {wf.activeStep === 4 && (
          <CandidateResultsPanel
            shortlisted={wf.shortlisted}
            totalResumes={wf.resumes.length}
            minScore={wf.minScore}
            isSummarizing={wf.isSummarizing}
            summaryProgress={wf.summaryProgress}
            summaryWarning={wf.summaryWarning}
            isExporting={wf.isExporting}
            onExportZip={wf.handleExportZip}
            onBackToKeywords={() => wf.setActiveStep(3)}
          />
        )}
      </main>
    </div>
  );
}

export default App;
