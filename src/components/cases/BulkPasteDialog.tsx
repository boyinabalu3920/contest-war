"use client";

import { useState } from "react";
import { AlertCircle, ClipboardPaste } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { type Doc, type DocType, MAX_DOCUMENTS_PER_CASE } from "@/types";

interface BulkPasteDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  existingDocs: Doc[];
  onImport: (docs: Doc[]) => void;
}

function inferDocType(text: string): DocType {
  const upper = text.trim().toUpperCase();
  if (upper.startsWith("FINAL POLICY") || upper.includes("[TYPE: FINAL POLICY]")) {
    return "final_policy";
  }
  if (upper.startsWith("DRAFT POLICY") || upper.includes("[TYPE: DRAFT POLICY]")) {
    return "draft_policy";
  }
  if (
    upper.startsWith("OFFICIAL CORRECTION") ||
    upper.includes("[TYPE: OFFICIAL CORRECTION]")
  ) {
    return "official_correction";
  }
  if (
    upper.startsWith("UNOFFICIAL MESSAGE") ||
    upper.includes("[TYPE: UNOFFICIAL MESSAGE]")
  ) {
    return "unofficial_message";
  }
  if (
    upper.startsWith("OFFICIAL RECORD") ||
    upper.includes("[TYPE: OFFICIAL RECORD]")
  ) {
    return "official_record";
  }
  return "other";
}

export function BulkPasteDialog({
  open,
  onOpenChange,
  existingDocs,
  onImport,
}: BulkPasteDialogProps) {
  const [raw, setRaw] = useState("");
  const [error, setError] = useState<string | null>(null);

  const handleImport = () => {
    setError(null);
    let parsed: unknown;
    try {
      parsed = JSON.parse(raw);
    } catch {
      setError("Invalid JSON. Expected an array like [{ \"id\": \"D1\", \"text\": \"...\" }].");
      return;
    }

    if (!Array.isArray(parsed) || parsed.length === 0) {
      setError("JSON must be a non-empty array of { id, text } objects.");
      return;
    }

    const remainingSlots = MAX_DOCUMENTS_PER_CASE - existingDocs.length;
    if (parsed.length > remainingSlots) {
      setError(
        `Cannot import ${parsed.length} documents: only ${remainingSlots} slot(s) remaining (limit is ${MAX_DOCUMENTS_PER_CASE}).`
      );
      return;
    }

    const seenIds = new Set(existingDocs.map((d) => d.id.toLowerCase()));
    const newDocs: Doc[] = [];

    for (let i = 0; i < parsed.length; i += 1) {
      const item = parsed[i] as Record<string, unknown> | null;
      if (
        !item ||
        typeof item !== "object" ||
        typeof item.id !== "string" ||
        typeof item.text !== "string"
      ) {
        setError(`Item at index ${i} must have string "id" and "text" fields.`);
        return;
      }
      const id = item.id.trim();
      const text = item.text.trim();
      if (!id || !text) {
        setError(`Item at index ${i} has an empty "id" or "text".`);
        return;
      }
      if (seenIds.has(id.toLowerCase())) {
        setError(`Duplicate document ID "${id}" detected.`);
        return;
      }
      seenIds.add(id.toLowerCase());

      const inferredType = inferDocType(text);
      const authority_level =
        inferredType === "unofficial_message" || inferredType === "draft_policy"
          ? "low"
          : inferredType === "other"
            ? "medium"
            : "high";

      newDocs.push({
        id,
        title: `Imported Document ${id}`,
        type: inferredType,
        content: text,
        authority_level,
        status: inferredType === "draft_policy" ? "superseded" : "active",
      });
    }

    onImport(newDocs);
    setRaw("");
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <ClipboardPaste className="h-4 w-4" />
            Bulk Import Documents from JSON
          </DialogTitle>
          <DialogDescription>
            Paste a JSON array of <code>{`[{ "id": "D1", "text": "..." }]`}</code>{" "}
            records. Document types are inferred from header prefixes when
            possible.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3">
          {error && (
            <Alert variant="destructive" className="py-2.5">
              <AlertCircle className="h-4 w-4" />
              <AlertDescription className="text-xs">{error}</AlertDescription>
            </Alert>
          )}
          <Textarea
            rows={10}
            value={raw}
            onChange={(e) => setRaw(e.target.value)}
            placeholder={`[\n  {\n    "id": "D1",\n    "text": "FINAL POLICY: Minimum CGPA 7.5 and 0 active backlogs."\n  },\n  {\n    "id": "D2",\n    "text": "OFFICIAL RECORD: Student CGPA is 8.2 with 0 backlogs."\n  }\n]`}
            className="font-mono text-xs"
          />
        </div>

        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
          >
            Cancel
          </Button>
          <Button type="button" onClick={handleImport}>
            Import Documents
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
