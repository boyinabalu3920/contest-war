"use client";

import { Suspense, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Eye, FileStack, GitBranch, PlusCircle, Search } from "lucide-react";
import { useApp } from "@/context/AppContext";
import { PageHeader } from "@/components/common/PageHeader";
import {
  AuthorityBadge,
  DemoBadge,
  DocStatusBadge,
  DocTypeBadge,
} from "@/components/common/DocTypeBadge";
import { EmptyState } from "@/components/common/EmptyState";
import { LoadingState } from "@/components/common/LoadingState";
import { DataTable, type DataTableColumn } from "@/components/common/DataTable";
import {
  DocumentDetailDrawer,
  type FlattenedDocument,
} from "@/components/documents/DocumentDetailDrawer";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { DOC_TYPE_LABELS } from "@/types";
import { truncate } from "@/utils/format";

function DocumentsView() {
  const searchParams = useSearchParams();
  const initialSearch = searchParams.get("search") ?? "";

  const { hydrated, cases, updateDocument, deleteDocument, hasDemoData } = useApp();

  const [search, setSearch] = useState(initialSearch);
  const [typeFilter, setTypeFilter] = useState("all");
  const [authorityFilter, setAuthorityFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [selectedDoc, setSelectedDoc] = useState<FlattenedDocument | null>(null);

  useEffect(() => {
    if (initialSearch) setSearch(initialSearch);
  }, [initialSearch]);

  const allDocs = useMemo<FlattenedDocument[]>(
    () =>
      cases.flatMap((c) =>
        c.documents.map((d) => ({
          ...d,
          case_id: c.case_id,
          student_name: c.student_name,
          company_name: c.company_name,
          is_demo: c.is_demo,
        }))
      ),
    [cases]
  );

  // Map of case_id -> doc_id -> list of correcting doc IDs
  const correctionLookup = useMemo(() => {
    const map = new Map<string, string[]>();
    for (const doc of allDocs) {
      if (doc.corrects_document_id) {
        const key = `${doc.case_id}:${doc.corrects_document_id}`;
        const list = map.get(key) ?? [];
        list.push(doc.id);
        map.set(key, list);
      }
    }
    return map;
  }, [allDocs]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allDocs.filter((d) => {
      if (typeFilter !== "all" && d.type !== typeFilter) return false;
      if (authorityFilter !== "all" && d.authority_level !== authorityFilter) {
        return false;
      }
      if (statusFilter !== "all" && d.status !== statusFilter) return false;
      if (!q) return true;
      return (
        d.id.toLowerCase().includes(q) ||
        d.title.toLowerCase().includes(q) ||
        d.content.toLowerCase().includes(q) ||
        d.case_id.toLowerCase().includes(q) ||
        d.student_name.toLowerCase().includes(q)
      );
    });
  }, [allDocs, search, typeFilter, authorityFilter, statusFilter]);

  const columns: DataTableColumn<FlattenedDocument>[] = [
    {
      key: "id",
      header: "Doc ID",
      sortable: true,
      sortValue: (d) => d.id,
      render: (d) => (
        <span className="font-mono text-xs font-bold text-navy-800 dark:text-navy-300">
          {d.id}
        </span>
      ),
    },
    {
      key: "title",
      header: "Title & Excerpt",
      sortable: true,
      sortValue: (d) => d.title,
      render: (d) => (
        <div className="max-w-xs">
          <p className="font-medium text-foreground truncate">{d.title}</p>
          <p className="text-xs text-muted-foreground truncate">
            {truncate(d.content, 65)}
          </p>
        </div>
      ),
    },
    {
      key: "case_id",
      header: "Case",
      sortable: true,
      sortValue: (d) => d.case_id,
      render: (d) => (
        <div className="space-y-0.5">
          <Link
            href={`/cases/${encodeURIComponent(d.case_id)}`}
            onClick={(e) => e.stopPropagation()}
            className="font-mono text-xs font-semibold text-navy-700 hover:underline dark:text-navy-300"
          >
            {d.case_id}
          </Link>
          <p className="text-[11px] text-muted-foreground truncate max-w-[140px]">
            {d.student_name}
          </p>
        </div>
      ),
    },
    {
      key: "type",
      header: "Type",
      sortable: true,
      sortValue: (d) => d.type,
      render: (d) => <DocTypeBadge type={d.type} />,
    },
    {
      key: "authority",
      header: "Authority",
      sortable: true,
      sortValue: (d) => d.authority_level,
      render: (d) => <AuthorityBadge level={d.authority_level} />,
    },
    {
      key: "status",
      header: "Status",
      sortable: true,
      sortValue: (d) => d.status,
      render: (d) => <DocStatusBadge status={d.status} />,
    },
    {
      key: "chain",
      header: "Correction Chain",
      render: (d) => {
        const correctedBy =
          correctionLookup.get(`${d.case_id}:${d.id}`) ?? [];
        if (!d.corrects_document_id && correctedBy.length === 0) {
          return <span className="text-xs text-muted-foreground">—</span>;
        }
        return (
          <div className="flex flex-col gap-1 text-[11px]">
            {d.corrects_document_id && (
              <span className="inline-flex items-center gap-1 text-indigo-700 dark:text-indigo-300">
                <GitBranch className="h-3 w-3" />
                Corrects <strong className="font-mono">{d.corrects_document_id}</strong>
              </span>
            )}
            {correctedBy.length > 0 && (
              <span className="inline-flex items-center gap-1 text-amber-700 dark:text-amber-300">
                <GitBranch className="h-3 w-3" />
                Replaced by <strong className="font-mono">{correctedBy.join(", ")}</strong>
              </span>
            )}
          </div>
        );
      },
    },
    {
      key: "actions",
      header: "",
      className: "text-right",
      render: (d) => (
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="h-7 px-2 text-xs"
          onClick={(e) => {
            e.stopPropagation();
            setSelectedDoc(d);
          }}
        >
          <Eye className="h-3 w-3" />
          Inspect
        </Button>
      ),
    },
  ];

  const selectedCaseDocs = useMemo(() => {
    if (!selectedDoc) return [];
    return cases.find((c) => c.case_id === selectedDoc.case_id)?.documents ?? [];
  }, [selectedDoc, cases]);

  if (!hydrated) return <LoadingState rows={6} />;

  return (
    <div className="space-y-6 animate-fade-in">
      <PageHeader
        title="Document Management"
        description="Inspect, filter, edit, and trace correction chains across every record attached to your cases. Superseded records are preserved and never deleted."
        badge={hasDemoData ? <DemoBadge /> : undefined}
        actions={
          <Button asChild>
            <Link href="/cases/new">
              <PlusCircle className="h-4 w-4" />
              New Case with Docs
            </Link>
          </Button>
        }
      />

      {/* Legend */}
      <div className="flex flex-wrap items-center gap-2 rounded-lg border bg-card p-3 text-xs">
        <span className="font-semibold text-muted-foreground mr-1">Badge Key:</span>
        <DocTypeBadge type="final_policy" />
        <DocTypeBadge type="draft_policy" />
        <DocTypeBadge type="official_record" />
        <DocTypeBadge type="official_correction" />
        <DocTypeBadge type="unofficial_message" />
        <Badge variant="warning">Superseded Record</Badge>
      </div>

      {allDocs.length === 0 ? (
        <EmptyState
          icon={FileStack}
          title="No documents available"
          description="Create a case and attach policies, transcripts, or corrections to manage them here."
          action={
            <Button asChild>
              <Link href="/cases/new">Create New Case</Link>
            </Button>
          }
        />
      ) : (
        <>
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div className="relative w-full lg:max-w-sm">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search by doc ID, title, content, or case..."
                aria-label="Search documents"
                className="pl-9"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Select value={typeFilter} onValueChange={setTypeFilter}>
                <SelectTrigger className="w-[175px]" aria-label="Filter by document type">
                  <SelectValue placeholder="Type" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Types</SelectItem>
                  {Object.entries(DOC_TYPE_LABELS).map(([k, v]) => (
                    <SelectItem key={k} value={k}>
                      {v}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              <Select value={authorityFilter} onValueChange={setAuthorityFilter}>
                <SelectTrigger className="w-[155px]" aria-label="Filter by authority">
                  <SelectValue placeholder="Authority" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Authorities</SelectItem>
                  <SelectItem value="high">High Authority</SelectItem>
                  <SelectItem value="medium">Medium Authority</SelectItem>
                  <SelectItem value="low">Low Authority</SelectItem>
                </SelectContent>
              </Select>

              <Select value={statusFilter} onValueChange={setStatusFilter}>
                <SelectTrigger className="w-[145px]" aria-label="Filter by status">
                  <SelectValue placeholder="Status" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Statuses</SelectItem>
                  <SelectItem value="active">Active</SelectItem>
                  <SelectItem value="superseded">Superseded</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <DataTable
            data={filtered}
            columns={columns}
            rowKey={(d) => `${d.case_id}:${d.id}`}
            pageSize={12}
            onRowClick={(d) => setSelectedDoc(d)}
            empty={
              <EmptyState
                icon={Search}
                title="No matching documents"
                description="Try modifying your search or clearing the active filters."
                action={
                  <Button
                    variant="outline"
                    onClick={() => {
                      setSearch("");
                      setTypeFilter("all");
                      setAuthorityFilter("all");
                      setStatusFilter("all");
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

      <DocumentDetailDrawer
        document={selectedDoc}
        caseDocs={selectedCaseDocs}
        onClose={() => setSelectedDoc(null)}
        onUpdate={updateDocument}
        onDelete={deleteDocument}
      />
    </div>
  );
}

export default function DocumentsPage() {
  return (
    <Suspense fallback={<LoadingState rows={6} />}>
      <DocumentsView />
    </Suspense>
  );
}
