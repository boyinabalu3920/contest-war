"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  ClipboardPaste,
  Edit3,
  FilePlus2,
  Save,
  Sparkles,
  Trash2,
} from "lucide-react";
import { useApp } from "@/context/AppContext";
import { api } from "@/services/apiClient";
import { PageHeader } from "@/components/common/PageHeader";
import { StepIndicator, type StepItem } from "@/components/common/StepIndicator";
import {
  AuthorityBadge,
  DocStatusBadge,
  DocTypeBadge,
} from "@/components/common/DocTypeBadge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { DocumentEditorDialog } from "./DocumentEditorDialog";
import { BulkPasteDialog } from "./BulkPasteDialog";
import {
  type CaseDetailsInput,
  caseDetailsSchema,
  getCaseWarnings,
} from "@/utils/validation";
import { type Case, type Doc, MAX_DOCUMENTS_PER_CASE } from "@/types";
import { cn } from "@/lib/utils";

const STEPS: StepItem[] = [
  { number: 1, title: "Case Details", description: "Student & drive info" },
  { number: 2, title: "Documents", description: "Up to 30 records" },
  { number: 3, title: "Review & Submit", description: "Warnings & confirm" },
];

export function CaseFormWizard({
  initialCase,
}: {
  initialCase?: Case;
}) {
  const isEditMode = Boolean(initialCase);
  const router = useRouter();
  const {
    cases,
    saveCase,
    getDraft,
    saveDraft,
    clearDraft,
    toast,
    hydrated,
  } = useApp();

  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [documents, setDocuments] = useState<Doc[]>(
    initialCase?.documents ?? []
  );
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingDoc, setEditingDoc] = useState<Doc | null>(null);
  const [bulkOpen, setBulkOpen] = useState(false);
  const [draftLoaded, setDraftLoaded] = useState(false);
  const [savedCaseId, setSavedCaseId] = useState<string | null>(null);
  const [resumeFile, setResumeFile] = useState<File | null>(null);

  const form = useForm<CaseDetailsInput>({
    resolver: zodResolver(caseDetailsSchema),
    defaultValues: initialCase
      ? {
          case_id: initialCase.case_id,
          student_name: initialCase.student_name,
          company_name: initialCase.company_name,
          drive_name: initialCase.drive_name,
          question: initialCase.question,
        }
      : {
          case_id: "",
          student_name: "",
          company_name: "",
          drive_name: "",
          question: "",
        },
  });

  // Load saved draft in create mode
  useEffect(() => {
    if (!hydrated || isEditMode) return;
    const draft = getDraft();
    if (draft) {
      form.reset({
        case_id: draft.case_id ?? "",
        student_name: draft.student_name ?? "",
        company_name: draft.company_name ?? "",
        drive_name: draft.drive_name ?? "",
        question: draft.question ?? "",
      });
      setDocuments(draft.documents ?? []);
      setStep(draft.step ?? 1);
      setDraftLoaded(true);
    }
  }, [hydrated, isEditMode, getDraft, form]);

  // Autosave draft on changes in create mode
  const watchedValues = form.watch();
  useEffect(() => {
    if (!hydrated || isEditMode || savedCaseId) return;
    const hasContent =
      Boolean(watchedValues.case_id) ||
      Boolean(watchedValues.student_name) ||
      Boolean(watchedValues.company_name) ||
      Boolean(watchedValues.drive_name) ||
      Boolean(watchedValues.question) ||
      documents.length > 0;
    if (!hasContent) return;

    const timer = window.setTimeout(() => {
      saveDraft({
        step,
        case_id: watchedValues.case_id ?? "",
        student_name: watchedValues.student_name ?? "",
        company_name: watchedValues.company_name ?? "",
        drive_name: watchedValues.drive_name ?? "",
        question: watchedValues.question ?? "",
        documents,
        saved_at: new Date().toISOString(),
      });
    }, 350);

    return () => window.clearTimeout(timer);
  }, [
    hydrated,
    isEditMode,
    savedCaseId,
    step,
    watchedValues.case_id,
    watchedValues.student_name,
    watchedValues.company_name,
    watchedValues.drive_name,
    watchedValues.question,
    documents,
    saveDraft,
  ]);

  const warnings = useMemo(() => getCaseWarnings(documents), [documents]);

  const handleDiscardDraft = () => {
    clearDraft();
    form.reset({
      case_id: "",
      student_name: "",
      company_name: "",
      drive_name: "",
      question: "",
    });
    setDocuments([]);
    setStep(1);
    setDraftLoaded(false);
    toast({ title: "Draft discarded" });
  };

  const handleNextFromStep1 = async () => {
    const valid = await form.trigger();
    if (!valid) return;
    const enteredId = form.getValues("case_id").trim();
    if (!isEditMode) {
      const exists = cases.some(
        (c) => c.case_id.toLowerCase() === enteredId.toLowerCase()
      );
      if (exists) {
        form.setError("case_id", {
          type: "manual",
          message: `Case ID "${enteredId}" already exists. Choose a unique Case ID.`,
        });
        return;
      }
    }
    setStep(2);
  };

  const handleSaveDoc = (doc: Doc, file?: File) => {
    if (file) setResumeFile(file);
    setDocuments((prev) => {
      const idx = prev.findIndex((d) => d.id === doc.id);
      if (idx >= 0) {
        return prev.map((d, i) => (i === idx ? doc : d));
      }
      if (prev.length >= MAX_DOCUMENTS_PER_CASE) return prev;
      return [...prev, doc];
    });
    setEditingDoc(null);
  };

  const handleDeleteDoc = (docId: string) => {
    setDocuments((prev) => prev.filter((d) => d.id !== docId));
  };

  const handleBulkImport = (docs: Doc[]) => {
    setDocuments((prev) => [...prev, ...docs].slice(0, MAX_DOCUMENTS_PER_CASE));
    toast({
      title: `Imported ${docs.length} document(s)`,
      variant: "success",
    });
  };

  // Sends the raw PDF to the n8n resume webhook without blocking or altering
  // the existing case-save flow. Failures are reported as warnings only.
  const submitResumeIfPresent = async (casePayload: Case) => {
    if (isEditMode || !resumeFile) return;
    try {
      await api.submitResume({
        case_id: casePayload.case_id,
        student_name: casePayload.student_name,
        company_name: casePayload.company_name,
        drive_name: casePayload.drive_name,
        question: casePayload.question,
        resume: resumeFile,
      });
      toast({
        title: "Sent to AI Recruitment Agent",
        description: `${casePayload.case_id} resume submitted to n8n.`,
        variant: "success",
      });
    } catch (error) {
      toast({
        title: "n8n submission failed",
        description: `Case saved, but the resume could not be sent: ${
          error instanceof Error ? error.message : "unknown error"
        }`,
        variant: "warning",
      });
    }
  };

  const handleSubmitFinal = async () => {
    const formValid = await form.trigger();
    if (!formValid) {
      setStep(1);
      toast({
        title: "Check case details",
        description: "Some required fields need attention before saving.",
        variant: "warning",
      });
      return;
    }
    const enteredId = form.getValues("case_id").trim();
    if (!isEditMode) {
      const exists = cases.some(
        (c) => c.case_id.toLowerCase() === enteredId.toLowerCase()
      );
      if (exists) {
        setStep(1);
        form.setError("case_id", {
          type: "manual",
          message: `Case ID "${enteredId}" already exists. Choose a unique Case ID.`,
        });
        return;
      }
    }

    const values = form.getValues();
    const now = new Date().toISOString();
    const casePayload: Case = {
      case_id: values.case_id.trim(),
      student_name: values.student_name.trim(),
      company_name: values.company_name.trim(),
      drive_name: values.drive_name.trim(),
      question: values.question.trim(),
      documents,
      created_at: initialCase?.created_at ?? now,
      updated_at: now,
      is_demo: initialCase?.is_demo,
    };

    try {
      saveCase(casePayload, !isEditMode);
    } catch {
      // saveCase reports the storage error; keep the form/draft intact.
      return;
    }
    if (!isEditMode) {
      clearDraft();
      setSavedCaseId(casePayload.case_id);
      void submitResumeIfPresent(casePayload);
    } else {
      toast({
        title: "Case updated",
        description: `${casePayload.case_id} saved with ${documents.length} documents.`,
        variant: "success",
      });
      router.push(`/cases/${encodeURIComponent(casePayload.case_id)}`);
      return;
    }
    toast({
      title: "Case created successfully",
      description: `${casePayload.case_id} saved with ${documents.length} documents.`,
      variant: "success",
    });
  };

  const atDocLimit = documents.length >= MAX_DOCUMENTS_PER_CASE;

  if (savedCaseId) {
    return (
      <div className="max-w-2xl mx-auto py-8 animate-fade-in">
        <Card className="border-emerald-200 dark:border-emerald-800/60">
          <CardHeader className="text-center items-center pb-3">
            <div className="mb-3 flex h-14 w-14 items-center justify-center rounded-full bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-300">
              <CheckCircle2 className="h-8 w-8" />
            </div>
            <CardTitle className="text-xl">Case Saved Successfully</CardTitle>
            <CardDescription>
              <span className="font-mono font-semibold text-foreground">
                {savedCaseId}
              </span>{" "}
              is stored locally with {documents.length} document(s).
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-wrap items-center justify-center gap-3 pt-2">
            <Button
              onClick={() =>
                router.push(`/analysis/${encodeURIComponent(savedCaseId)}`)
              }
            >
              <Sparkles className="h-4 w-4" />
              Analyze now
            </Button>
            <Button
              variant="outline"
              onClick={() =>
                router.push(`/cases/${encodeURIComponent(savedCaseId)}`)
              }
            >
              View Case
            </Button>
            <Button
              variant="ghost"
              onClick={() => {
                setSavedCaseId(null);
                setDraftLoaded(false);
                form.reset({
                  case_id: "",
                  student_name: "",
                  company_name: "",
                  drive_name: "",
                  question: "",
                });
                setDocuments([]);
                setStep(1);
              }}
            >
              Create Another Case
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-4xl mx-auto animate-fade-in">
      <PageHeader
        title={isEditMode ? `Edit Case ${initialCase?.case_id}` : "Create New Case"}
        description={
          isEditMode
            ? "Update student details, eligibility question, or attached evidence records."
            : "Multi-step wizard with autosaved draft, file upload (.txt/.pdf), bulk JSON import, and pre-submission checks."
        }
        actions={
          !isEditMode && draftLoaded ? (
            <Button variant="outline" size="sm" onClick={handleDiscardDraft}>
              Discard Draft
            </Button>
          ) : undefined
        }
      />

      {!isEditMode && draftLoaded && (
        <Alert variant="info" className="py-3">
          <Save className="h-4 w-4" />
          <AlertTitle className="text-xs font-semibold">Draft restored</AlertTitle>
          <AlertDescription className="text-xs">
            Your unsaved progress is autosaved to local storage so refreshing
            won&apos;t lose your work.
          </AlertDescription>
        </Alert>
      )}

      <StepIndicator
        steps={STEPS}
        currentStep={step}
        onStepClick={(s) => {
          const target = s as 1 | 2 | 3;
          // Do not let users skip required case-detail validation.
          if (step === 1 && target > 1) {
            void form.trigger().then((valid) => {
              if (!valid) return;
              setStep(target);
            });
            return;
          }
          setStep(target);
        }}
      />

      {/* Step 1: Case Details */}
      {step === 1 && (
        <Card>
          <CardHeader>
            <CardTitle>Step 1: Case Details</CardTitle>
            <CardDescription>
              Provide unique case identification and the placement eligibility
              question.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="case_id">Case ID *</Label>
                <Input
                  id="case_id"
                  placeholder="CW-2026-001"
                  disabled={isEditMode}
                  aria-invalid={Boolean(form.formState.errors.case_id)}
                  aria-describedby={
                    form.formState.errors.case_id ? "case_id-error" : undefined
                  }
                  {...form.register("case_id")}
                />
                {form.formState.errors.case_id && (
                  <p id="case_id-error" role="alert" className="text-xs text-rose-600">
                    {form.formState.errors.case_id.message}
                  </p>
                )}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="student_name">Student Name *</Label>
                <Input
                  id="student_name"
                  placeholder="e.g., Meera Krishnan"
                  aria-invalid={Boolean(form.formState.errors.student_name)}
                  aria-describedby={
                    form.formState.errors.student_name
                      ? "student_name-error"
                      : undefined
                  }
                  {...form.register("student_name")}
                />
                {form.formState.errors.student_name && (
                  <p id="student_name-error" role="alert" className="text-xs text-rose-600">
                    {form.formState.errors.student_name.message}
                  </p>
                )}
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="company_name">Placement Company *</Label>
                <Input
                  id="company_name"
                  placeholder="e.g., Meridian Systems"
                  aria-invalid={Boolean(form.formState.errors.company_name)}
                  aria-describedby={
                    form.formState.errors.company_name
                      ? "company_name-error"
                      : undefined
                  }
                  {...form.register("company_name")}
                />
                {form.formState.errors.company_name && (
                  <p id="company_name-error" role="alert" className="text-xs text-rose-600">
                    {form.formState.errors.company_name.message}
                  </p>
                )}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="drive_name">Drive Name *</Label>
                <Input
                  id="drive_name"
                  placeholder="e.g., Software Engineer 2026"
                  aria-invalid={Boolean(form.formState.errors.drive_name)}
                  aria-describedby={
                    form.formState.errors.drive_name
                      ? "drive_name-error"
                      : undefined
                  }
                  {...form.register("drive_name")}
                />
                {form.formState.errors.drive_name && (
                  <p id="drive_name-error" role="alert" className="text-xs text-rose-600">
                    {form.formState.errors.drive_name.message}
                  </p>
                )}
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="question">Eligibility Question *</Label>
              <Textarea
                id="question"
                rows={4}
                placeholder="Is this student eligible to sit for the campus placement drive based on the attached policies and official records?"
                aria-invalid={Boolean(form.formState.errors.question)}
                aria-describedby={
                  form.formState.errors.question ? "question-error" : undefined
                }
                {...form.register("question")}
              />
              {form.formState.errors.question && (
                <p id="question-error" role="alert" className="text-xs text-rose-600">
                  {form.formState.errors.question.message}
                </p>
              )}
            </div>

            <div className="flex justify-end pt-3 border-t">
              <Button type="button" onClick={handleNextFromStep1}>
                Continue to Documents
                <ArrowRight className="h-4 w-4" />
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Step 2: Documents */}
      {step === 2 && (
        <Card>
          <CardHeader>
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <CardTitle>Step 2: Evidence Documents</CardTitle>
                <CardDescription>
                  Attach policies, official records, corrections, or messages.
                  Maximum 30 records per case.
                </CardDescription>
              </div>
              <Badge
                variant={atDocLimit ? "danger" : "outline"}
                className="font-mono text-xs px-2.5 py-1 self-start sm:self-auto"
              >
                {documents.length} / {MAX_DOCUMENTS_PER_CASE}
              </Badge>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                disabled={atDocLimit}
                onClick={() => {
                  setEditingDoc(null);
                  setEditorOpen(true);
                }}
              >
                <FilePlus2 className="h-4 w-4" />
                Add Document
              </Button>
              <Button
                type="button"
                variant="outline"
                disabled={atDocLimit}
                onClick={() => setBulkOpen(true)}
              >
                <ClipboardPaste className="h-4 w-4" />
                Bulk Paste JSON
              </Button>
              {atDocLimit && (
                <span className="text-xs font-medium text-rose-600">
                  Maximum limit of 30 documents reached.
                </span>
              )}
            </div>

            {documents.length === 0 ? (
              <div className="rounded-lg border border-dashed p-10 text-center">
                <p className="text-sm font-medium text-foreground">
                  No documents added yet
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  Add records manually, upload .txt/.pdf files, or bulk paste a
                  JSON array of {"[{ id, text }]"}.
                </p>
              </div>
            ) : (
              <div className="space-y-2.5">
                {documents.map((doc) => (
                  <div
                    key={doc.id}
                    className={cn(
                      "rounded-lg border p-3.5 transition-colors bg-card",
                      doc.status === "superseded" && "bg-amber-50/40 dark:bg-amber-950/15"
                    )}
                  >
                    <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                      <div className="space-y-1 min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-mono text-xs font-bold text-navy-800 dark:text-navy-300">
                            {doc.id}
                          </span>
                          <span className="text-sm font-semibold text-foreground">
                            {doc.title}
                          </span>
                          <DocTypeBadge type={doc.type} />
                          <AuthorityBadge level={doc.authority_level} />
                          <DocStatusBadge status={doc.status} />
                          {doc.corrects_document_id && (
                            <Badge variant="indigo">
                              Corrects {doc.corrects_document_id}
                            </Badge>
                          )}
                        </div>
                        <p className="text-xs text-muted-foreground line-clamp-2">
                          {doc.content}
                        </p>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          aria-label={`Edit document ${doc.id}`}
                          onClick={() => {
                            setEditingDoc(doc);
                            setEditorOpen(true);
                          }}
                          className="h-8 w-8"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          aria-label={`Delete document ${doc.id}`}
                          onClick={() => handleDeleteDoc(doc.id)}
                          className="h-8 w-8 text-rose-600 hover:text-rose-700 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="flex items-center justify-between pt-3 border-t">
              <Button
                type="button"
                variant="outline"
                onClick={() => setStep(1)}
              >
                <ArrowLeft className="h-4 w-4" />
                Back
              </Button>
              <Button type="button" onClick={() => setStep(3)}>
                Continue to Review
                <ArrowRight className="h-4 w-4" />
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Step 3: Review */}
      {step === 3 && (
        <Card>
          <CardHeader>
            <CardTitle>Step 3: Review & Submit</CardTitle>
            <CardDescription>
              Inspect the complete case summary and resolve any warnings before
              saving.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            {warnings.length > 0 && (
              <Alert variant="warning">
                <AlertTriangle className="h-4 w-4" />
                <AlertTitle>Review Warnings ({warnings.length})</AlertTitle>
                <AlertDescription>
                  <ul className="mt-1.5 list-disc pl-4 space-y-1 text-xs">
                    {warnings.map((w, idx) => (
                      <li key={`${w.code}-${idx}`}>{w.message}</li>
                    ))}
                  </ul>
                </AlertDescription>
              </Alert>
            )}

            {documents.length === 0 && (
              <Alert variant="warning">
                <AlertTriangle className="h-4 w-4" />
                <AlertTitle>No documents attached</AlertTitle>
                <AlertDescription className="text-xs">
                  You can still save this case as a draft, but at least 1
                  document is required before running eligibility analysis.
                </AlertDescription>
              </Alert>
            )}

            <div className="grid gap-4 sm:grid-cols-2 rounded-lg border bg-muted/30 p-4 text-sm">
              <div>
                <p className="text-xs text-muted-foreground">Case ID</p>
                <p className="font-mono font-semibold text-foreground">
                  {form.getValues("case_id")}
                </p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Student</p>
                <p className="font-semibold text-foreground">
                  {form.getValues("student_name")}
                </p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Company</p>
                <p className="font-medium text-foreground">
                  {form.getValues("company_name")}
                </p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Drive</p>
                <p className="font-medium text-foreground">
                  {form.getValues("drive_name")}
                </p>
              </div>
              <div className="sm:col-span-2">
                <p className="text-xs text-muted-foreground">
                  Eligibility Question
                </p>
                <p className="mt-0.5 text-foreground">
                  {form.getValues("question")}
                </p>
              </div>
            </div>

            <div className="space-y-2">
              <h4 className="text-sm font-semibold text-foreground">
                Attached Documents ({documents.length} / {MAX_DOCUMENTS_PER_CASE})
              </h4>
              {documents.length === 0 ? (
                <p className="text-xs text-muted-foreground">None attached.</p>
              ) : (
                <div className="divide-y rounded-lg border">
                  {documents.map((d) => (
                    <div
                      key={d.id}
                      className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 text-xs"
                    >
                      <div className="flex flex-wrap items-center gap-2 min-w-0">
                        <span className="font-mono font-bold text-foreground">
                          {d.id}
                        </span>
                        <span className="font-medium text-foreground truncate">
                          {d.title}
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <DocTypeBadge type={d.type} />
                        <AuthorityBadge level={d.authority_level} />
                        <DocStatusBadge status={d.status} />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="flex items-center justify-between pt-3 border-t">
              <Button
                type="button"
                variant="outline"
                onClick={() => setStep(2)}
              >
                <ArrowLeft className="h-4 w-4" />
                Back to Documents
              </Button>
              <Button type="button" onClick={() => void handleSubmitFinal()}>
                <CheckCircle2 className="h-4 w-4" />
                {isEditMode ? "Save Changes" : "Submit Case"}
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      <DocumentEditorDialog
        open={editorOpen}
        onOpenChange={setEditorOpen}
        existingDocs={documents}
        editingDoc={editingDoc}
        onSave={handleSaveDoc}
      />
      <BulkPasteDialog
        open={bulkOpen}
        onOpenChange={setBulkOpen}
        existingDocs={documents}
        onImport={handleBulkImport}
      />
    </div>
  );
}
