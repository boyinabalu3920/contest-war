"use client";

import {
  AlertTriangle,
  FileCheck2,
  GitCompare,
  Layers,
  Scale,
  ShieldAlert,
} from "lucide-react";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Badge } from "@/components/ui/badge";
import { useApp } from "@/context/AppContext";

const RULES = [
  {
    icon: FileCheck2,
    title: "Final policy replaces draft",
    body: "When a Final Policy exists, any earlier Draft Policy is superseded and must not override the approved criteria.",
    badge: "Precedence",
  },
  {
    icon: GitCompare,
    title: "Official correction replaces earlier record",
    body: "An Official Correction supersedes the record it corrects. Superseded records remain stored, visible, and sendable for full auditability.",
    badge: "Audit Trail",
  },
  {
    icon: ShieldAlert,
    title: "A proven disqualifier is enough for INELIGIBLE",
    body: "If an active, authoritative policy and an official record prove a hard disqualifier (e.g., active backlog, CGPA below minimum, placement ban), the decision is ineligible even if other facts are missing.",
    badge: "Disqualifier",
  },
  {
    icon: AlertTriangle,
    title: "Missing evidence or conflicts → INSUFFICIENT INFORMATION",
    body: "When required evidence is missing or two equal-authority active records conflict, the decision must be insufficient_info unless a separate proven disqualifier exists.",
    badge: "Conservative",
  },
  {
    icon: Layers,
    title: "Maximum 5 distinct evidence IDs",
    body: "Responses must cite between 1 and 5 distinct document IDs. Every cited ID must match a document submitted in the request payload.",
    badge: "Hard Limit",
  },
  {
    icon: Scale,
    title: "Choose the smallest evidence set",
    body: "Select the minimal set of authoritative documents necessary to prove the decision. Duplicate IDs and unknown IDs invalidate the response.",
    badge: "Scoring",
  },
];

export function RulesPanel() {
  const { rulesOpen, setRulesOpen } = useApp();

  return (
    <Sheet open={rulesOpen} onOpenChange={setRulesOpen}>
      <SheetContent side="right" className="max-w-lg">
        <SheetHeader>
          <SheetTitle className="flex items-center gap-2">
            <Scale className="h-5 w-5 text-navy-700 dark:text-navy-300" />
            Verification Rules
          </SheetTitle>
          <SheetDescription>
            Business and schema validation rules enforced across CONTEXT WAR.
            Decision-making is executed exclusively by your connected n8n backend.
          </SheetDescription>
        </SheetHeader>

        <div className="mt-2 space-y-3">
          {RULES.map((rule) => {
            const Icon = rule.icon;
            return (
              <div
                key={rule.title}
                className="rounded-lg border bg-muted/30 p-3.5 space-y-1.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Icon className="h-4 w-4 text-navy-700 dark:text-navy-300 shrink-0" />
                    <h4 className="text-sm font-semibold text-foreground">
                      {rule.title}
                    </h4>
                  </div>
                  <Badge variant="outline" className="text-[10px]">
                    {rule.badge}
                  </Badge>
                </div>
                <p className="text-xs leading-relaxed text-muted-foreground pl-6">
                  {rule.body}
                </p>
              </div>
            );
          })}
        </div>

        <div className="mt-4 rounded-lg border border-navy-200 bg-navy-50/60 p-3.5 dark:border-navy-800 dark:bg-navy-900/40">
          <p className="text-xs font-semibold text-navy-900 dark:text-navy-200">
            Superseded Record Retention
          </p>
          <p className="mt-1 text-xs leading-relaxed text-navy-800/80 dark:text-navy-300/80">
            Marking a document as <span className="font-semibold">Superseded</span>{" "}
            never deletes it. It remains in Document Management and is tagged{" "}
            <code className="font-mono text-[11px]">[STATUS: superseded]</code>{" "}
            when sent to the backend so the judge pipeline can trace the full
            correction chain.
          </p>
        </div>

        <div className="mt-3 rounded-lg border p-3.5 space-y-1.5">
          <p className="text-xs font-semibold text-foreground">
            Test Scoring Formula
          </p>
          <p className="font-mono text-xs text-muted-foreground bg-muted rounded px-2.5 py-1.5">
            Evidence = 120 × matching / (submitted + expected)
            <br />
            Decision = 40 if exact match, else 0
            <br />
            Total = Decision + Evidence (max 100)
          </p>
        </div>
      </SheetContent>
    </Sheet>
  );
}
