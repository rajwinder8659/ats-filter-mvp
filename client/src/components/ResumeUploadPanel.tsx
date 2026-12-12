import * as React from "react";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  FileText,
  HardDrive,
  Trash2,
  UploadCloud,
} from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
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
import { Progress } from "@/components/ui/progress";
import { cn } from "@/lib/utils";
import type { ParsedResume } from "@/types/ats";

interface ResumeUploadPanelProps {
  resumes: ParsedResume[];
  isProcessing: boolean;
  parseProgress: { completed: number; total: number };
  uploadProgress: { completed: number; total: number };
  onFilesSelected: (files: File[]) => void;
  onClearAll: () => void;
  onContinue: () => void;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function ResumeUploadPanel({
  resumes,
  isProcessing,
  parseProgress,
  uploadProgress,
  onFilesSelected,
  onClearAll,
  onContinue,
}: ResumeUploadPanelProps) {
  const inputRef = React.useRef<HTMLInputElement | null>(null);
  const [isDragging, setIsDragging] = React.useState(false);

  const handleFileList = (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    const pdfs = Array.from(fileList).filter(
      (file) =>
        file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf"),
    );
    if (pdfs.length > 0) {
      onFilesSelected(pdfs);
    }
  };

  const handleDrop = (event: React.DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setIsDragging(false);
    handleFileList(event.dataTransfer.files);
  };

  const warningCount = resumes.filter((r) => Boolean(r.parseError)).length;
  const storedCount = resumes.filter((r) => r.serverStored).length;
  const parsePercent =
    parseProgress.total > 0
      ? Math.round((parseProgress.completed / parseProgress.total) * 100)
      : 0;
  const uploadPercent =
    uploadProgress.total > 0
      ? Math.round((uploadProgress.completed / uploadProgress.total) * 100)
      : 0;

  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <CardTitle className="text-lg">1. Upload Candidate Resumes</CardTitle>
            <CardDescription>
              Select dozens or hundreds of PDF resumes. Original PDFs are saved on the
              server and parsed with Datalab PDF-to-JSON OCR (lite mode).
            </CardDescription>
          </div>
          {resumes.length > 0 && (
            <Button
              variant="outline"
              size="sm"
              onClick={onClearAll}
              disabled={isProcessing}
            >
              <Trash2 className="h-3.5 w-3.5" />
              Clear All ({resumes.length})
            </Button>
          )}
        </div>
      </CardHeader>

      <CardContent className="space-y-5">
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={handleDrop}
          onClick={() => !isProcessing && inputRef.current?.click()}
          className={cn(
            "flex flex-col items-center justify-center rounded-xl border-2 border-dashed px-6 py-10 text-center transition-colors cursor-pointer",
            isDragging
              ? "border-primary bg-primary/5"
              : "border-muted-foreground/25 hover:border-primary/50 hover:bg-muted/30",
            isProcessing && "pointer-events-none opacity-60",
          )}
        >
          <input
            ref={inputRef}
            type="file"
            accept=".pdf,application/pdf"
            multiple
            className="hidden"
            onChange={(e) => {
              handleFileList(e.target.files);
              e.target.value = "";
            }}
          />
          <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-secondary">
            <UploadCloud className="h-6 w-6 text-foreground" />
          </div>
          <p className="text-sm font-medium">
            Drag &amp; drop PDF resumes here, or click to browse
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            Supports bulk selection (100+ PDFs) with server storage &amp; Datalab
            PDF-to-JSON OCR
          </p>
        </div>

        {isProcessing && (
          <div className="space-y-3 rounded-lg border bg-muted/30 p-4">
            <div className="space-y-1.5">
              <div className="flex justify-between text-xs font-medium">
                <span>Saving Original PDFs to Server</span>
                <span>
                  {uploadProgress.completed} / {uploadProgress.total} ({uploadPercent}%)
                </span>
              </div>
              <Progress value={uploadPercent} />
            </div>

            <div className="space-y-1.5">
              <div className="flex justify-between text-xs font-medium">
                <span>Datalab PDF-to-JSON OCR</span>
                <span>
                  {parseProgress.completed} / {parseProgress.total} ({parsePercent}%)
                </span>
              </div>
              <Progress value={parsePercent} />
            </div>
          </div>
        )}

        {resumes.length > 0 && (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="secondary">
                <FileText className="h-3 w-3" />
                {resumes.length} PDF{resumes.length === 1 ? "" : "s"} parsed
              </Badge>
              <Badge variant="success">
                <HardDrive className="h-3 w-3" />
                {storedCount} kept on server
              </Badge>
              {warningCount > 0 && (
                <Badge variant="warning">
                  <AlertTriangle className="h-3 w-3" />
                  {warningCount} OCR warning{warningCount === 1 ? "" : "s"}
                </Badge>
              )}
            </div>

            {warningCount > 0 && (
              <Alert variant="warning">
                <AlertTriangle className="h-4 w-4" />
                <AlertTitle>Some PDFs had OCR errors or little text</AlertTitle>
                <AlertDescription>
                  {warningCount} file(s) returned an OCR error or minimal text (check that{" "}
                  <code>DATALAB_API_KEY</code> is configured on the server).
                </AlertDescription>
              </Alert>
            )}

            <div className="max-h-56 overflow-y-auto rounded-lg border divide-y">
              {resumes.slice(0, 50).map((resume) => (
                <div
                  key={resume.resumeId}
                  title={resume.parseError ?? undefined}
                  className="flex items-center justify-between gap-3 px-3.5 py-2 text-xs"
                >
                  <div className="flex min-w-0 items-center gap-2">
                    {resume.parseError ? (
                      <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-600" />
                    ) : (
                      <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                    )}
                    <div className="min-w-0">
                      <span className="block truncate font-medium">{resume.filename}</span>
                      {resume.parseError && (
                        <span className="block truncate text-[11px] text-amber-700">
                          {resume.parseError}
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-3 text-muted-foreground">
                    <span>{resume.pageCount}p</span>
                    <span>{formatBytes(resume.sizeBytes)}</span>
                  </div>
                </div>
              ))}
              {resumes.length > 50 && (
                <div className="px-3.5 py-2 text-center text-xs text-muted-foreground">
                  + {resumes.length - 50} more resumes loaded
                </div>
              )}
            </div>
          </div>
        )}
      </CardContent>

      <CardFooter className="justify-end">
        <Button
          onClick={onContinue}
          disabled={resumes.length === 0 || isProcessing}
        >
          Continue to Job Criteria
          <ArrowRight className="h-4 w-4" />
        </Button>
      </CardFooter>
    </Card>
  );
}
