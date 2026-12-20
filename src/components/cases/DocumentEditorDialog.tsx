"use client";

import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { AlertCircle, FileUp, Loader2 } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { type DocInput, docSchema } from "@/utils/validation";
import { extractTextFromPdf } from "@/utils/pdfExtract";
import {
  type AuthorityLevel,
  type Doc,
  type DocStatus,
  type DocType,
  DOC_TYPE_LABELS,
} from "@/types";

interface DocumentEditorDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  existingDocs: Doc[];
  editingDoc?: Doc | null;
  /** The second argument is the raw PDF selected for upload, when applicable. */
  onSave: (doc: Doc, resumeFile?: File) => void;
}

function suggestNextDocId(existingDocs: Doc[]): string {
  const existing = new Set(existingDocs.map((d) => d.id.toUpperCase()));
  for (let i = 1; i <= 99; i += 1) {
    const candidate = `D${i}`;
    if (!existing.has(candidate)) return candidate;
  }
  return `D${Date.now().toString().slice(-4)}`;
}

export function DocumentEditorDialog({
  open,
  onOpenChange,
  existingDocs,
  editingDoc,
  onSave,
}: DocumentEditorDialogProps) {
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [extracting, setExtracting] = useState(false);
  const [uploadedPdf, setUploadedPdf] = useState<File | null>(null);

  const form = useForm<DocInput>({
    resolver: zodResolver(docSchema),
    defaultValues: {
      id: "",
      title: "",
      type: "official_record",
      content: "",
      authority_level: "high",
      status: "active",
      related_document_id: "",
      corrects_document_id: "",
    },
  });

  useEffect(() => {
    if (!open) return;
    setUploadError(null);
    setExtracting(false);
    setUploadedPdf(null);
    if (editingDoc) {
      form.reset({
        id: editingDoc.id,
        title: editingDoc.title,
        type: editingDoc.type,
        content: editingDoc.content,
        authority_level: editingDoc.authority_level,
        status: editingDoc.status,
        related_document_id: editingDoc.related_document_id ?? "",
        corrects_document_id: editingDoc.corrects_document_id ?? "",
      });
    } else {
      form.reset({
        id: suggestNextDocId(existingDocs),
        title: "",
        type: "official_record",
        content: "",
        authority_level: "high",
        status: "active",
        related_document_id: "",
        corrects_document_id: "",
      });
    }
  }, [open, editingDoc, existingDocs, form]);

  const currentDocId = form.watch("id").trim();
  const otherDocOptions = existingDocs.filter((d) =>
    editingDoc ? d.id !== editingDoc.id : d.id !== currentDocId
  );

  const handleFileUpload = async (
    event: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setUploadError(null);
    setUploadedPdf(null);

    const lower = file.name.toLowerCase();
    if (!form.getValues("title")) {
      form.setValue("title", file.name.replace(/\.(txt|pdf)$/i, ""), {
        shouldValidate: true,
      });
    }

    if (lower.endsWith(".txt")) {
      try {
        const text = await file.text();
        if (!text.trim()) {
          setUploadError("The uploaded .txt file is empty.");
          return;
        }
        form.setValue("content", text.trim(), { shouldValidate: true });
      } catch {
        setUploadError("Could not read the .txt file. Paste content manually.");
      }
      return;
    }

    if (lower.endsWith(".pdf")) {
      setExtracting(true);
      const result = await extractTextFromPdf(file);
      setExtracting(false);
      if (result.ok) {
        form.setValue("content", result.text, { shouldValidate: true });
        setUploadedPdf(file);
      } else {
        setUploadError(result.error);
      }
      return;
    }

    setUploadError("Unsupported file type. Upload a .txt or .pdf file.");
  };

  const onSubmit = form.handleSubmit((values) => {
    const trimmedId = values.id.trim();
    const conflict = existingDocs.some(
      (d) =>
        d.id.trim().toLowerCase() === trimmedId.toLowerCase() &&
        (!editingDoc || d.id !== editingDoc.id)
    );
    if (conflict) {
      form.setError("id", {
        type: "manual",
        message: `Document ID "${trimmedId}" is already used in this case.`,
      });
      return;
    }

    if (
      values.corrects_document_id &&
      values.corrects_document_id.trim() === trimmedId
    ) {
      form.setError("corrects_document_id", {
        type: "manual",
        message: "A document cannot correct itself.",
      });
      return;
    }

    onSave({
      id: trimmedId,
      title: values.title.trim(),
      type: values.type,
      content: values.content.trim(),
      authority_level: values.authority_level,
      status: values.status,
      related_document_id: values.related_document_id?.trim() || undefined,
      corrects_document_id: values.corrects_document_id?.trim() || undefined,
    }, uploadedPdf ?? undefined);
    onOpenChange(false);
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>
            {editingDoc ? `Edit Document ${editingDoc.id}` : "Add Document"}
          </DialogTitle>
          <DialogDescription>
            Enter metadata and content manually, or upload a .txt / .pdf file to
            populate the text area.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={onSubmit} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="doc-id">Document ID *</Label>
              <Input
                id="doc-id"
                placeholder="D1"
                aria-invalid={Boolean(form.formState.errors.id)}
                aria-describedby={
                  form.formState.errors.id ? "doc-id-error" : undefined
                }
                {...form.register("id")}
                disabled={Boolean(editingDoc)}
              />
              {form.formState.errors.id && (
                <p id="doc-id-error" role="alert" className="text-xs text-rose-600">
                  {form.formState.errors.id.message}
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="doc-title">Title *</Label>
              <Input
                id="doc-title"
                placeholder="e.g., Official Transcript Semester 6"
                aria-invalid={Boolean(form.formState.errors.title)}
                aria-describedby={
                  form.formState.errors.title ? "doc-title-error" : undefined
                }
                {...form.register("title")}
              />
              {form.formState.errors.title && (
                <p id="doc-title-error" role="alert" className="text-xs text-rose-600">
                  {form.formState.errors.title.message}
                </p>
              )}
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div className="space-y-1.5">
              <Label>Type *</Label>
              <Select
                value={form.watch("type")}
                onValueChange={(v) => form.setValue("type", v as DocType)}
              >
                <SelectTrigger aria-label="Document type">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {Object.entries(DOC_TYPE_LABELS).map(([value, label]) => (
                    <SelectItem key={value} value={value}>
                      {label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label>Authority Level *</Label>
              <Select
                value={form.watch("authority_level")}
                onValueChange={(v) =>
                  form.setValue("authority_level", v as AuthorityLevel)
                }
              >
                <SelectTrigger aria-label="Authority level">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="high">High</SelectItem>
                  <SelectItem value="medium">Medium</SelectItem>
                  <SelectItem value="low">Low</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label>Status *</Label>
              <Select
                value={form.watch("status")}
                onValueChange={(v) => form.setValue("status", v as DocStatus)}
              >
                <SelectTrigger aria-label="Document status">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="active">Active</SelectItem>
                  <SelectItem value="superseded">Superseded</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label>Corrects Document ID</Label>
              <Select
                value={form.watch("corrects_document_id") || "__none__"}
                onValueChange={(v) =>
                  form.setValue(
                    "corrects_document_id",
                    v === "__none__" ? "" : v,
                    { shouldValidate: true }
                  )
                }
              >
                <SelectTrigger
                  aria-label="Corrects document ID"
                  aria-invalid={Boolean(form.formState.errors.corrects_document_id)}
                  aria-describedby={
                    form.formState.errors.corrects_document_id
                      ? "doc-corrects-error"
                      : undefined
                  }
                >
                  <SelectValue placeholder="None" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="__none__">None</SelectItem>
                  {otherDocOptions.map((d) => (
                    <SelectItem key={d.id} value={d.id}>
                      {d.id} — {d.title}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {form.formState.errors.corrects_document_id && (
                <p id="doc-corrects-error" role="alert" className="text-xs text-rose-600">
                  {form.formState.errors.corrects_document_id.message}
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label>Related Document ID</Label>
              <Select
                value={form.watch("related_document_id") || "__none__"}
                onValueChange={(v) =>
                  form.setValue(
                    "related_document_id",
                    v === "__none__" ? "" : v
                  )
                }
              >
                <SelectTrigger aria-label="Related document ID">
                  <SelectValue placeholder="None" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="__none__">None</SelectItem>
                  {otherDocOptions.map((d) => (
                    <SelectItem key={d.id} value={d.id}>
                      {d.id} — {d.title}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Label htmlFor="doc-content">Content *</Label>
              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border bg-muted/40 px-2.5 py-1 text-xs font-medium text-foreground transition-colors hover:bg-muted focus-within:outline-none focus-within:ring-2 focus-within:ring-ring focus-within:ring-offset-2">
                {extracting ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <FileUp className="h-3.5 w-3.5" />
                )}
                <span>{extracting ? "Extracting PDF..." : "Upload .txt / .pdf"}</span>
                <input
                  type="file"
                  accept=".txt,.pdf,text/plain,application/pdf"
                  onChange={handleFileUpload}
                  className="sr-only"
                  disabled={extracting}
                />
              </label>
            </div>

            {uploadError && (
              <Alert variant="warning" className="py-2.5">
                <AlertCircle className="h-4 w-4" />
                <AlertDescription className="text-xs">{uploadError}</AlertDescription>
              </Alert>
            )}

            <Textarea
              id="doc-content"
              rows={6}
              placeholder="Paste the full text of the policy, official record, correction, or message..."
              aria-invalid={Boolean(form.formState.errors.content)}
              aria-describedby={
                form.formState.errors.content ? "doc-content-error" : undefined
              }
              {...form.register("content")}
            />
            {form.formState.errors.content && (
              <p id="doc-content-error" role="alert" className="text-xs text-rose-600">
                {form.formState.errors.content.message}
              </p>
            )}
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={extracting}>
              {editingDoc ? "Save Changes" : "Add Document"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
