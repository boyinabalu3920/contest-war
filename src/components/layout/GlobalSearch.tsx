"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { KeyboardEvent as ReactKeyboardEvent } from "react";
import { useRouter } from "next/navigation";
import { FileText, FolderKanban, Search, X } from "lucide-react";
import { useApp } from "@/context/AppContext";
import { Input } from "@/components/ui/input";
import { DocTypeBadge, DemoBadge } from "@/components/common/DocTypeBadge";
import { cn } from "@/lib/utils";

export function GlobalSearch() {
  const { cases } = useApp();
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setOpen(false);
        setActiveIndex(-1);
      }
    };
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
        setActiveIndex(-1);
        setQuery("");
        (document.activeElement as HTMLElement | null)?.blur();
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleKey);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKey);
    };
  }, []);

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return { matchedCases: [], matchedDocs: [] };

    const matchedCases = cases
      .filter(
        (c) =>
          c.case_id.toLowerCase().includes(q) ||
          c.student_name.toLowerCase().includes(q) ||
          c.company_name.toLowerCase().includes(q) ||
          c.drive_name.toLowerCase().includes(q) ||
          c.question.toLowerCase().includes(q)
      )
      .slice(0, 5);

    const matchedDocs = cases
      .flatMap((c) =>
        c.documents.map((doc) => ({
          ...doc,
          case_id: c.case_id,
          student_name: c.student_name,
        }))
      )
      .filter(
        (d) =>
          d.id.toLowerCase().includes(q) ||
          d.title.toLowerCase().includes(q) ||
          d.content.toLowerCase().includes(q) ||
          d.type.toLowerCase().includes(q)
      )
      .slice(0, 6);

    return { matchedCases, matchedDocs };
  }, [cases, query]);

  const hasQuery = query.trim().length > 0;
  const totalMatches = results.matchedCases.length + results.matchedDocs.length;

  const options = useMemo(
    () => [
      ...results.matchedCases.map((c) => ({
        id: "global-search-option-case-" + encodeURIComponent(c.case_id),
        href: `/cases/${encodeURIComponent(c.case_id)}`,
      })),
      ...results.matchedDocs.map((d) => ({
        id:
          "global-search-option-doc-" +
          encodeURIComponent(d.case_id) +
          "-" +
          encodeURIComponent(d.id),
        href: `/documents?search=${encodeURIComponent(d.id)}`,
      })),
    ],
    [results]
  );

  const activeOption =
    open && activeIndex >= 0 ? options[activeIndex] : undefined;

  const go = (href: string) => {
    setOpen(false);
    setActiveIndex(-1);
    setQuery("");
    router.push(href);
  };

  const handleInputKeyDown = (event: ReactKeyboardEvent<HTMLInputElement>) => {
    if (!open || options.length === 0) return;
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setActiveIndex((current) => (current + 1) % options.length);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActiveIndex((current) =>
        current <= 0 ? options.length - 1 : current - 1
      );
    } else if (event.key === "Enter" && activeOption) {
      event.preventDefault();
      go(activeOption.href);
    }
  };

  return (
    <div ref={containerRef} className="relative w-full max-w-md">
      <div className="relative">
        <Search
          className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
          aria-hidden="true"
        />
        <Input
          type="search"
          size={1}
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setOpen(true);
            setActiveIndex(-1);
          }}
          onFocus={() => {
            if (query.trim()) setOpen(true);
          }}
          onKeyDown={handleInputKeyDown}
          placeholder="Search cases, students, docs..."
          aria-label="Global search for cases and documents"
          aria-controls="global-search-results"
          aria-expanded={open && hasQuery}
          aria-activedescendant={activeOption?.id}
          role="combobox"
          autoComplete="off"
          className="pl-9 pr-8 h-9 bg-muted/40 border-border focus:bg-card"
        />
        {query && (
          <button
            type="button"
            onClick={() => {
              setQuery("");
              setOpen(false);
              setActiveIndex(-1);
            }}
            aria-label="Clear search"
            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      {open && hasQuery && (
        <div
          id="global-search-results"
          role="listbox"
          aria-label="Search results"
          className="absolute left-0 right-0 top-11 z-50 max-h-[70vh] overflow-y-auto rounded-lg border bg-popover shadow-xl"
        >
          {totalMatches === 0 ? (
            <div className="px-4 py-6 text-center text-sm text-muted-foreground">
              No cases or documents matched &ldquo;{query.trim()}&rdquo;.
            </div>
          ) : (
            <div className="divide-y">
              {results.matchedCases.length > 0 && (
                <div className="p-2">
                  <p className="px-2 pb-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                    Cases ({results.matchedCases.length})
                  </p>
                  {results.matchedCases.map((c, index) => (
                    <button
                      key={c.case_id}
                      id={options[index]?.id}
                      type="button"
                      role="option"
                      aria-selected={activeIndex === index}
                      tabIndex={-1}
                      onMouseEnter={() => setActiveIndex(index)}
                      onClick={() => go(options[index]!.href)}
                      className={cn(
                        "flex w-full items-start gap-2.5 rounded-md px-2.5 py-2 text-left transition-colors",
                        activeIndex === index
                          ? "bg-accent"
                          : "hover:bg-accent"
                      )}
                    >
                      <FolderKanban className="mt-0.5 h-4 w-4 shrink-0 text-navy-700 dark:text-navy-300" />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-xs font-semibold text-foreground">
                            {c.case_id}
                          </span>
                          {c.is_demo && <DemoBadge className="text-[9px] px-1.5 py-0" />}
                        </div>
                        <p className="truncate text-xs text-muted-foreground">
                          {c.student_name} · {c.company_name} · {c.drive_name}
                        </p>
                      </div>
                    </button>
                  ))}
                </div>
              )}

              {results.matchedDocs.length > 0 && (
                <div className="p-2">
                  <p className="px-2 pb-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                    Documents ({results.matchedDocs.length})
                  </p>
                  {results.matchedDocs.map((d, docIndex) => {
                    const index = results.matchedCases.length + docIndex;
                    return (
                    <button
                      key={`${d.case_id}:${d.id}`}
                      id={options[index]?.id}
                      type="button"
                      role="option"
                      aria-selected={activeIndex === index}
                      tabIndex={-1}
                      onMouseEnter={() => setActiveIndex(index)}
                      onClick={() => go(options[index]!.href)}
                      className={cn(
                        "flex w-full items-start gap-2.5 rounded-md px-2.5 py-2 text-left transition-colors",
                        activeIndex === index
                          ? "bg-accent"
                          : "hover:bg-accent"
                      )}
                    >
                      <FileText className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-mono text-xs font-semibold text-foreground">
                            {d.id}
                          </span>
                          <DocTypeBadge type={d.type} className="text-[9px] px-1.5 py-0" />
                        </div>
                        <p className="truncate text-xs text-foreground">
                          {d.title}
                        </p>
                        <p className="truncate text-[11px] text-muted-foreground">
                          Case {d.case_id} · {d.student_name}
                        </p>
                      </div>
                    </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
