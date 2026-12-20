"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  Activity,
  CheckCircle2,
  Database,
  FileStack,
  FolderKanban,
  HelpCircle,
  PlusCircle,
  Search,
  Sparkles,
  XCircle,
} from "lucide-react";
import { useApp } from "@/context/AppContext";
import { PageHeader } from "@/components/common/PageHeader";
import { StatCard } from "@/components/common/StatCard";
import { DecisionBadge } from "@/components/common/DecisionBadge";
import { DemoBadge } from "@/components/common/DocTypeBadge";
import { EmptyState } from "@/components/common/EmptyState";
import { LoadingState } from "@/components/common/LoadingState";
import { DataTable, type DataTableColumn } from "@/components/common/DataTable";
import { DecisionChart } from "@/components/overview/DecisionChart";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { formatDate } from "@/utils/format";
import type { Case, Decision } from "@/types";

export default function OverviewPage() {
  const {
    hydrated,
    cases,
    runs,
    activity,
    settings,
    loadDemoCases,
    getLatestDecisionForCase,
    hasDemoData,
  } = useApp();

  const [search, setSearch] = useState("");
  const [decisionFilter, setDecisionFilter] = useState<string>("all");
  const [companyFilter, setCompanyFilter] = useState<string>("all");

  const stats = useMemo(() => {
    const validRuns = runs.filter(
      (r) => r.validation?.valid && r.response?.decision
    );
    const eligible = validRuns.filter(
      (r) => r.response?.decision === "eligible"
    ).length;
    const ineligible = validRuns.filter(
      (r) => r.response?.decision === "ineligible"
    ).length;
    const insufficient = validRuns.filter(
      (r) => r.response?.decision === "insufficient_info"
    ).length;
    const totalDocuments = cases.reduce(
      (sum, c) => sum + c.documents.length,
      0
    );
    return {
      totalCases: cases.length,
      eligible,
      ineligible,
      insufficient,
      totalDocuments,
      validRunsCount: validRuns.length,
    };
  }, [cases, runs]);

  const companies = useMemo(
    () =>
      Array.from(new Set(cases.map((c) => c.company_name))).sort((a, b) =>
        a.localeCompare(b)
      ),
    [cases]
  );

  const filteredCases = useMemo(() => {
    const q = search.trim().toLowerCase();
    return cases.filter((c) => {
      if (companyFilter !== "all" && c.company_name !== companyFilter) {
        return false;
      }
      const decision: Decision | undefined = getLatestDecisionForCase(c.case_id);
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
        c.drive_name.toLowerCase().includes(q)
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
      header: "Company / Drive",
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
      header: "Docs",
      sortable: true,
      sortValue: (c) => c.documents.length,
      render: (c) => (
        <span className="tabular-nums text-xs font-medium">
          {c.documents.length}
        </span>
      ),
    },
    {
      key: "decision",
      header: "Latest Decision",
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
      header: "",
      className: "text-right",
      render: (c) => (
        <Button asChild size="sm" variant="outline" className="h-7 px-2.5 text-xs">
          <Link href={`/analysis/${encodeURIComponent(c.case_id)}`}>
            <Sparkles className="h-3 w-3" />
            Analyze
          </Link>
        </Button>
      ),
    },
  ];

  if (!hydrated) {
    return <LoadingState rows={5} />;
  }

  return (
    <div className="space-y-6 animate-fade-in">
      <PageHeader
        title="Overview"
        description="Monitor campus placement eligibility cases, evidence documents, and verified n8n backend analysis results."
        badge={hasDemoData ? <DemoBadge /> : undefined}
        actions={
          <>
            {cases.length > 0 && !hasDemoData && (
              <Button variant="outline" onClick={loadDemoCases}>
                <Database className="h-4 w-4" />
                Load Demo Cases
              </Button>
            )}
            <Button asChild>
              <Link href="/cases/new">
                <PlusCircle className="h-4 w-4" />
                Create Case
              </Link>
            </Button>
          </>
        }
      />

      {/* Stat Cards */}
      <div className="grid gap-4 grid-cols-1 sm:grid-cols-2 xl:grid-cols-5">
        <StatCard
          title="Total Cases"
          value={stats.totalCases}
          subtitle={hasDemoData ? "Includes DEMO DATA cases" : "Stored locally"}
          icon={FolderKanban}
          tone="navy"
        />
        <StatCard
          title="Eligible"
          value={stats.eligible}
          subtitle="From valid backend runs"
          icon={CheckCircle2}
          tone="emerald"
        />
        <StatCard
          title="Ineligible"
          value={stats.ineligible}
          subtitle="From valid backend runs"
          icon={XCircle}
          tone="rose"
        />
        <StatCard
          title="Insufficient Info"
          value={stats.insufficient}
          subtitle="From valid backend runs"
          icon={HelpCircle}
          tone="amber"
        />
        <StatCard
          title="Total Documents"
          value={stats.totalDocuments}
          subtitle="Across all cases"
          icon={FileStack}
          tone="slate"
        />
      </div>

      {cases.length === 0 ? (
        <EmptyState
          icon={FolderKanban}
          title="No placement eligibility cases yet"
          description="Create your first verification case manually, or load sample DEMO DATA cases to explore the platform. Demo cases contain no fabricated AI decisions."
          action={
            <Button asChild>
              <Link href="/cases/new">
                <PlusCircle className="h-4 w-4" />
                Create First Case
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
          {/* Chart + Activity */}
          <div className="grid gap-6 lg:grid-cols-5">
            <Card className="lg:col-span-3">
              <CardHeader className="pb-2">
                <CardTitle>Decision Distribution</CardTitle>
                <CardDescription>
                  Calculated strictly from stored, schema-valid analysis runs (
                  {stats.validRunsCount} total).
                </CardDescription>
              </CardHeader>
              <CardContent>
                <DecisionChart
                  eligible={stats.eligible}
                  ineligible={stats.ineligible}
                  insufficient={stats.insufficient}
                />
              </CardContent>
            </Card>

            <Card className="lg:col-span-2 flex flex-col">
              <CardHeader className="pb-3">
                <CardTitle className="flex items-center gap-2">
                  <Activity className="h-4 w-4 text-navy-700 dark:text-navy-300" />
                  Recent Activity
                </CardTitle>
                <CardDescription>
                  Latest case, document, and analysis events.
                </CardDescription>
              </CardHeader>
              <CardContent className="flex-1">
                {activity.length === 0 ? (
                  <p className="py-8 text-center text-sm text-muted-foreground">
                    No activity recorded yet.
                  </p>
                ) : (
                  <ul className="divide-y">
                    {activity.slice(0, 6).map((item) => (
                      <li key={item.id} className="py-2.5 first:pt-0 last:pb-0">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-foreground truncate">
                              {item.title}
                            </p>
                            <p className="text-xs text-muted-foreground line-clamp-1">
                              {item.description}
                            </p>
                          </div>
                          <span className="text-[11px] text-muted-foreground shrink-0">
                            {formatDate(item.timestamp, "relative")}
                          </span>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </CardContent>
            </Card>
          </div>

          {/* Recent Cases Table */}
          <Card>
            <CardHeader className="pb-3">
              <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                <div>
                  <CardTitle>Recent Cases</CardTitle>
                  <CardDescription>
                    Filter and jump straight into case review or eligibility
                    analysis.
                  </CardDescription>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <div className="relative w-full sm:w-56">
                    <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                    <Input
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      placeholder="Filter cases..."
                      aria-label="Filter recent cases"
                      className="pl-8 h-8 text-xs"
                    />
                  </div>
                  <Select value={decisionFilter} onValueChange={setDecisionFilter}>
                    <SelectTrigger className="h-8 w-[150px] text-xs" aria-label="Filter by decision">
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
                    <SelectTrigger className="h-8 w-[160px] text-xs" aria-label="Filter by company">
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
            </CardHeader>
            <CardContent className="pt-0">
              <DataTable
                data={filteredCases}
                columns={columns}
                rowKey={(c) => c.case_id}
                pageSize={5}
                defaultSortKey="updated_at"
                defaultSortDir="desc"
                empty={
                  <div className="py-8 text-center text-sm text-muted-foreground">
                    No cases match your current search or filter criteria.
                  </div>
                }
              />
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}
