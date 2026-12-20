"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowRight, Edit3, GitBranch, Trash2 } from "lucide-react";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { Badge } from "@/components/ui/badge";
import {
  AuthorityBadge,
  DemoBadge,
  DocStatusBadge,
  DocTypeBadge,
} from "@/components/common/DocTypeBadge";
import { DocumentEditorDialog } from "@/components/cases/DocumentEditorDialog";
import { ConfirmDialog } from "@/components/common/ConfirmDialog";
import type { Doc } from "@/types";
import { formatDocumentText } from "@/utils/buildAnalysisRequest";

export interface FlattenedDocument extends Doc {
  case_id: string;
  student_name: string;
  company_name: string;
  is_demo?: boolean;
}

interface DocumentDetailDrawerProps {
  document: FlattenedDocument | null;
  caseDocs: Doc[];
  onClose: () => void;
  onUpdate: (caseId: string, docId: string, updated: Doc) => void;
  onDelete: (caseId: string, docId: string) => void;
}

export function DocumentDetailDrawer({
  document,
  caseDocs,
  onClose,
  onUpdate,
  onDelete,
}: DocumentDetailDrawerProps) {
  const [editOpen, setEditOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);

  if (!document) return null;

  const correctsTarget = document.corrects_document_id
    ? caseDocs.find((d) => d.id === document.corrects_document_id)
    : undefined;
  const correctedBy = caseDocs.filter(
    (d) => d.corrects_document_id === document.id
  );
  const relatedTarget = document.related_document_id
    ? caseDocs.find((d) => d.id === document.related_document_id)
    : undefined;

  return (
    <>
      <Sheet open={Boolean(document)} onOpenChange={(open) => !open && onClose()}>
        <SheetContent side="right" className="max-w-xl">
          <SheetHeader>
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-sm font-bold text-navy-800 dark:text-navy-300 bg-navy-50 dark:bg-navy-900/60 px-2 py-0.5 rounded">
                {document.id}
              </span>
              {document.is_demo && <DemoBadge />}
            </div>
            <SheetTitle className="mt-1">{document.title}</SheetTitle>
            <SheetDescription>
              Case{" "}
              <Link
                href={`/cases/${encodeURIComponent(document.case_id)}`}
                className="font-mono font-semibold text-navy-700 hover:underline dark:text-navy-300"
              >
                {document.case_id}
              </Link>{" "}
              · {document.student_name} · {document.company_name}
            </SheetDescription>
          </SheetHeader>

          <div className="flex flex-wrap items-center gap-1.5 pt-2">
            <DocTypeBadge type={document.type} />
            <AuthorityBadge level={document.authority_level} />
            <DocStatusBadge status={document.status} />
          </div>

          <div className="flex items-center gap-2 pt-2">
            <Button size="sm" onClick={() => setEditOpen(true)}>
              <Edit3 className="h-3.5 w-3.5" />
              Edit Document
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() => setDeleteOpen(true)}
              className="text-rose-600 hover:bg-rose-50 hover:text-rose-700 dark:hover:bg-rose-950/40"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Delete
            </Button>
          </div>

          <Separator className="my-2" />

          {/* Correction chain */}
          {(correctsTarget ||
            document.corrects_document_id ||
            correctedBy.length > 0 ||
            relatedTarget) && (
            <div className="rounded-lg border bg-indigo-50/50 dark:bg-indigo-950/20 p-3.5 space-y-2">
              <p className="flex items-center gap-1.5 text-xs font-semibold text-indigo-900 dark:text-indigo-200">
                <GitBranch className="h-3.5 w-3.5" />
                Correction & Relationship Chain
              </p>

              {document.corrects_document_id && (
                <div className="flex flex-wrap items-center gap-1.5 text-xs">
                  <Badge variant="indigo">{document.id}</Badge>
                  <ArrowRight className="h-3 w-3 text-muted-foreground" />
                  <span className="text-muted-foreground">corrects</span>
                  <Badge variant="warning">
                    {document.corrects_document_id}
                  </Badge>
                  {correctsTarget ? (
                    <span className="text-foreground">
                      {correctsTarget.title}
                    </span>
                  ) : (
                    <span className="text-rose-600">
                      (target document not found)
                    </span>
                  )}
                </div>
              )}

              {correctedBy.map((child) => (
                <div
                  key={child.id}
                  className="flex flex-wrap items-center gap-1.5 text-xs"
                >
                  <Badge variant="indigo">{child.id}</Badge>
                  <ArrowRight className="h-3 w-3 text-muted-foreground" />
                  <span className="text-muted-foreground">corrects</span>
                  <Badge variant="warning">{document.id}</Badge>
                  <span className="text-foreground">{child.title}</span>
                </div>
              ))}

              {relatedTarget && (
                <p className="text-xs text-muted-foreground">
                  Related to{" "}
                  <span className="font-mono font-semibold text-foreground">
                    {relatedTarget.id}
                  </span>{" "}
                  ({relatedTarget.title})
                </p>
              )}
              <p className="text-[11px] text-muted-foreground">
                Original content is preserved for auditability even when marked
                Superseded.
              </p>
            </div>
          )}

          <div className="space-y-1.5">
            <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Full Content
            </p>
            <div className="rounded-md border bg-muted/30 p-3.5 text-sm leading-relaxed whitespace-pre-wrap break-words [overflow-wrap:anywhere] text-foreground">
              {document.content}
            </div>
          </div>

          <div className="space-y-1.5">
            <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Serialized Backend Text Format
            </p>
            <pre className="rounded-md border bg-navy-950 p-3 font-mono text-[11px] leading-relaxed text-slate-200 whitespace-pre-wrap break-words">
              {formatDocumentText(document)}
            </pre>
          </div>
        </SheetContent>
      </Sheet>

      <DocumentEditorDialog
        open={editOpen}
        onOpenChange={setEditOpen}
        existingDocs={caseDocs}
        editingDoc={document}
        onSave={(updated) => {
          try {
            onUpdate(document.case_id, document.id, updated);
            onClose();
          } catch {
            // Context reports persistence errors; keep editor open.
          }
        }}
      />

      <ConfirmDialog
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        title="Delete document?"
        description={`Remove document "${document.id}" (${document.title}) from case ${document.case_id}?`}
        confirmLabel="Delete Document"
        onConfirm={() => {
          try {
            onDelete(document.case_id, document.id);
            setDeleteOpen(false);
            onClose();
          } catch {
            // Context reports persistence errors; keep drawer open.
          }
        }}
      />
    </>
  );
}
