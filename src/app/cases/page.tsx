"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  Copy,
  Database,
  Edit3,
  Eye,
  FolderKanban,
  MoreHorizontal,
  PlusCircle,
  Search,
  Sparkles,
  Trash2,
} from "lucide-react";
import { useApp } from "@/context/AppContext";
import { PageHeader } from "@/components/common/PageHeader";
import { DecisionBadge } from "@/components/common/DecisionBadge";
import { DemoBadge } from "@/components/common/DocTypeBadge";
import { EmptyState } from "@/components/common/EmptyState";
import { LoadingState } from "@/components/common/LoadingState";
import { DataTable, type DataTableColumn } from "@/components/common/DataTable";
import { ConfirmDialog } from "@/components/common/ConfirmDialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { formatDate } from "@/utils/format";
import type { Case } from "@/types";

export default function AllCasesPage() {
  const {
    hydrated,
    cases,
    settings,
    deleteCase,
    duplicateCase,
    loadDemoCases,
    getLatestDecisionForCase,
    hasDemoData,
  } = useApp();

  const [search, setSearch] = useState("");
  const [decisionFilter, setDecisionFilter] = useState("all");
  const [companyFilter, setCompanyFilter] = useState("all");
  const [deleteTarget, setDeleteTarget] = useState<Case | null>(null);

  const companies = useMemo(
    () =>
      Array.from(new Set(cases.map((c) => c.company_name))).sort((a, b) =>
        a.localeCompare(b)
      ),
    [cases]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return cases.filter((c) => {
      if (companyFilter !== "all" && c.company_name !== companyFilter) {
        return false;
      }
      const decision = getLatestDecisionForCase(c.case_id);
      if (decisionFilter !== "all") {
        if (decisionFilter === "unanalyzed" && decision) return false;
        if (decisionFilter !== "unanalyzed" && decision !== decisionFilter) {
          return false;
        }
      }
      if (!q) return true;
      return (
        c.case_id.toLowerCase().includes(q) ||
        c.student_name.toLowerCase().includes(q) ||
        c.company_name.toLowerCase().includes(q) ||
        c.drive_name.toLowerCase().includes(q) ||
        c.question.toLowerCase().includes(q)
      );
    });
  }, [cases, search, decisionFilter, companyFilter, getLatestDecisionForCase]);

  const columns: DataTableColumn<Case>[] = [
    {
      key: "case_id",
      header: "Case ID",
      sortable: true,
      sortValue: (c) => c.case_id,
      render: (c) => (
        <div className="flex flex-wrap items-center gap-1.5">
          <Link
            href={`/cases/${encodeURIComponent(c.case_id)}`}
            className="font-mono text-xs font-semibold text-navy-800 hover:underline dark:text-navy-300"
          >
            {c.case_id}
          </Link>
          {c.is_demo && <DemoBadge className="text-[9px] px-1.5 py-0" />}
        </div>
      ),
    },
    {
      key: "student_name",
      header: "Student",
      sortable: true,
      sortValue: (c) => c.student_name,
      render: (c) => (
        <span className="font-medium text-foreground">{c.student_name}</span>
      ),
    },
    {
      key: "company_name",
      header: "Company",
      sortable: true,
      sortValue: (c) => c.company_name,
      render: (c) => (
        <div>
          <p className="font-medium text-foreground">{c.company_name}</p>
          <p className="text-xs text-muted-foreground">{c.drive_name}</p>
        </div>
      ),
    },
    {
      key: "documents",
      header: "Documents",
      sortable: true,
      sortValue: (c) => c.documents.length,
      render: (c) => (
        <span className="tabular-nums font-medium text-xs">
          {c.documents.length} / 30
        </span>
      ),
    },
    {
      key: "decision",
      header: "Decision",
      sortable: true,
      sortValue: (c) => getLatestDecisionForCase(c.case_id) ?? "zzz",
      render: (c) => (
        <DecisionBadge decision={getLatestDecisionForCase(c.case_id)} />
      ),
    },
    {
      key: "updated_at",
      header: "Updated",
      sortable: true,
      sortValue: (c) => new Date(c.updated_at).getTime(),
      render: (c) => (
        <span className="text-xs text-muted-foreground whitespace-nowrap">
          {formatDate(c.updated_at, settings.preferences.dateFormat)}
        </span>
      ),
    },
    {
      key: "actions",
      header: "Actions",
      className: "text-right",
      render: (c) => (
        <div className="flex items-center justify-end gap-1">
          <Button asChild variant="outline" size="sm" className="h-7 px-2 text-xs">
            <Link href={`/analysis/${encodeURIComponent(c.case_id)}`}>
              <Sparkles className="h-3 w-3" />
              Analyze
            </Link>
          </Button>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="h-7 w-7"
                aria-label={`Actions for ${c.case_id}`}
              >
                <MoreHorizontal className="h-4 w-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem asChild>
                <Link href={`/cases/${encodeURIComponent(c.case_id)}`}>
                  <Eye className="h-4 w-4" />
                  View Case
                </Link>
              </DropdownMenuItem>
              <DropdownMenuItem asChild>
                <Link href={`/cases/${encodeURIComponent(c.case_id)}?edit=true`}>
                  <Edit3 className="h-4 w-4" />
                  Edit Case
                </Link>
              </DropdownMenuItem>
              <DropdownMenuItem asChild>
                <Link href={`/analysis/${encodeURIComponent(c.case_id)}`}>
                  <Sparkles className="h-4 w-4" />
                  Analyze Eligibility
                </Link>
              </DropdownMenuItem>
              <DropdownMenuItem asChild>
                <Link href={`/results/${encodeURIComponent(c.case_id)}`}>
                  <FolderKanban className="h-4 w-4" />
                  View Results
                </Link>
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => duplicateCase(c.case_id)}>
                <Copy className="h-4 w-4" />
                Duplicate
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                onClick={() => setDeleteTarget(c)}
                className="text-rose-600 focus:text-rose-600"
              >
                <Trash2 className="h-4 w-4" />
                Delete Case
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      ),
    },
  ];

  if (!hydrated) return <LoadingState rows={6} />;

  return (
    <div className="space-y-6 animate-fade-in">
      <PageHeader
        title="All Cases"
        description="Browse, filter, sort, duplicate, edit, delete, or analyze placement eligibility cases."
        badge={hasDemoData ? <DemoBadge /> : undefined}
        actions={
          <>
            {!hasDemoData && (
              <Button variant="outline" onClick={loadDemoCases}>
                <Database className="h-4 w-4" />
                Load demo cases
              </Button>
            )}
            <Button asChild>
              <Link href="/cases/new">
                <PlusCircle className="h-4 w-4" />
                Create New Case
              </Link>
            </Button>
          </>
        }
      />

      {cases.length === 0 ? (
        <EmptyState
          icon={FolderKanban}
          title="No cases stored"
          description="Create a new placement eligibility case or load sample DEMO DATA cases to get started."
          action={
            <Button asChild>
              <Link href="/cases/new">
                <PlusCircle className="h-4 w-4" />
                Create Case
              </Link>
            </Button>
          }
          secondaryAction={
            <Button variant="outline" onClick={loadDemoCases}>
              <Database className="h-4 w-4" />
              Load demo cases
            </Button>
          }
        />
      ) : (
        <>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="relative w-full sm:max-w-sm">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search by case ID, student, company, or drive..."
                aria-label="Search cases"
                className="pl-9"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Select value={decisionFilter} onValueChange={setDecisionFilter}>
                <SelectTrigger className="w-[170px]" aria-label="Filter by decision">
                  <SelectValue placeholder="Decision" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Decisions</SelectItem>
                  <SelectItem value="eligible">Eligible</SelectItem>
                  <SelectItem value="ineligible">Ineligible</SelectItem>
                  <SelectItem value="insufficient_info">Insufficient Info</SelectItem>
                  <SelectItem value="unanalyzed">Not Analyzed</SelectItem>
                </SelectContent>
              </Select>

              <Select value={companyFilter} onValueChange={setCompanyFilter}>
                <SelectTrigger className="w-[180px]" aria-label="Filter by company">
                  <SelectValue placeholder="Company" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Companies</SelectItem>
                  {companies.map((comp) => (
                    <SelectItem key={comp} value={comp}>
                      {comp}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <DataTable
            data={filtered}
            columns={columns}
            rowKey={(c) => c.case_id}
            pageSize={10}
            defaultSortKey="updated_at"
            defaultSortDir="desc"
            empty={
              <EmptyState
                icon={Search}
                title="No matching cases"
                description="Try adjusting your search query or clearing the active filters."
                action={
                  <Button
                    variant="outline"
                    onClick={() => {
                      setSearch("");
                      setDecisionFilter("all");
                      setCompanyFilter("all");
                    }}
                  >
                    Clear Filters
                  </Button>
                }
              />
            }
          />
        </>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
        title="Delete case?"
        description={`This will permanently remove "${deleteTarget?.case_id ?? ""}" and its attached documents from local storage. Past analysis runs will remain in history.`}
        confirmLabel="Delete Case"
        onConfirm={() => {
          if (deleteTarget) {
            deleteCase(deleteTarget.case_id);
            setDeleteTarget(null);
          }
        }}
      />
    </div>
  );
}
