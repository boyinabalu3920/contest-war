"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import type {
  ActivityEvent,
  AnalysisRun,
  AppExportBundle,
  AppSettings,
  Case,
  CaseDraft,
  Decision,
  Doc,
} from "@/types";
import { caseRepository, DEFAULT_SETTINGS, StorageWriteError } from "@/services/caseRepository";
import { api, ApiError } from "@/services/apiClient";
import { getDemoCases } from "@/data/demoData";
import { createId } from "@/utils/id";

export interface ToastMessage {
  id: string;
  title: string;
  description?: string;
  variant?: "default" | "success" | "warning" | "error";
}

interface AppContextValue {
  hydrated: boolean;
  cases: Case[];
  runs: AnalysisRun[];
  activity: ActivityEvent[];
  settings: AppSettings;
  toasts: ToastMessage[];
  rulesOpen: boolean;
  setRulesOpen: (open: boolean) => void;
  backendOnline: boolean;

  getCaseById: (caseId: string) => Case | undefined;
  getLatestRunForCase: (caseId: string) => AnalysisRun | undefined;
  getLatestDecisionForCase: (caseId: string) => Decision | undefined;
  getRunsForCase: (caseId: string) => AnalysisRun[];
  hasDemoData: boolean;
  unreadActivityCount: number;

  saveCase: (caseData: Case, isNew?: boolean) => void;
  deleteCase: (caseId: string) => void;
  duplicateCase: (caseId: string) => Case | undefined;

  updateDocument: (caseId: string, docId: string, updated: Doc) => void;
  deleteDocument: (caseId: string, docId: string) => void;

  recordRun: (run: AnalysisRun) => void;
  markAllActivityRead: () => void;

  updateSettings: (settings: AppSettings, options?: { silent?: boolean }) => void;
  loadDemoCases: () => void;
  clearDemoData: () => void;
  exportAllData: () => AppExportBundle;
  importAllData: (bundle: unknown) => void;
  resetApplication: () => void;

  getDraft: () => CaseDraft | null;
  saveDraft: (draft: CaseDraft) => void;
  clearDraft: () => void;

  toast: (t: Omit<ToastMessage, "id">) => void;
  dismissToast: (id: string) => void;
}

const AppContext = createContext<AppContextValue | null>(null);

function normalizeCaseList(value: unknown): Case[] {
  return Array.isArray(value) ? (value as Case[]) : [];
}
function normalizeRunList(value: unknown): AnalysisRun[] {
  return Array.isArray(value) ? (value as AnalysisRun[]) : [];
}

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [hydrated, setHydrated] = useState(false);
  const [backendOnline, setBackendOnline] = useState(true);
  const [cases, setCases] = useState<Case[]>([]);
  const [runs, setRuns] = useState<AnalysisRun[]>([]);
  const [activity, setActivity] = useState<ActivityEvent[]>([]);
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [rulesOpen, setRulesOpen] = useState(false);
  const draftCache = useRef<CaseDraft | null>(null);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const toast = useCallback((input: Omit<ToastMessage, "id">) => {
    const id = createId("toast");
    setToasts((prev) => [...prev.slice(-3), { ...input, id }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  }, []);

  const reportError = useCallback(
    (error: unknown, fallback: string) => {
      const message =
        error instanceof StorageWriteError || error instanceof ApiError
          ? error.message
          : error instanceof Error
            ? error.message
            : fallback;
      toast({ title: "Could not save data", description: message, variant: "error" });
    },
    [toast]
  );

  // Hydrate from PostgreSQL via the API; fall back to localStorage only if the backend is unreachable.
  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const [apiCases, apiRuns, apiActivity, apiSettings, apiDraft] = await Promise.all([
          api.getCases(),
          api.getRuns(),
          api.getActivity(),
          api.getSettings(),
          api.getDraft().catch(() => null),
        ]);
        if (!active) return;
        setCases(normalizeCaseList(apiCases));
        setRuns(normalizeRunList(apiRuns));
        setActivity(Array.isArray(apiActivity) ? apiActivity : []);
        setSettings(apiSettings ?? DEFAULT_SETTINGS);
        draftCache.current = apiDraft;
        setBackendOnline(true);

        // Safe one-time migration of legacy localStorage data (never deletes the source).
        const legacyCases = caseRepository.getCases();
        if (apiCases.length === 0 && legacyCases.length > 0) {
          api
            .migrateLegacy({
              cases: legacyCases,
              runs: caseRepository.getRuns(),
              activity: caseRepository.getActivity(),
              settings: caseRepository.getSettings(),
              draft: caseRepository.getDraft(),
              test_results: caseRepository.getTestResults(),
            })
            .then(async () => {
              if (!active) return;
              const [c, r, a] = await Promise.all([api.getCases(), api.getRuns(), api.getActivity()]);
              setCases(c);
              setRuns(r);
              setActivity(a);
              toast({
                title: "Local data migrated",
                description: `${c.length} case(s) and ${r.length} analysis run(s) migrated to the database. Your browser storage was preserved.`,
                variant: "success",
              });
            })
            .catch(() => {
              // Migration failure is non-blocking; legacy data remains untouched.
            });
        }
      } catch {
        if (!active) return;
        setBackendOnline(false);
        setCases(caseRepository.getCases());
        setRuns(caseRepository.getRuns());
        setActivity(caseRepository.getActivity());
        setSettings(caseRepository.getSettings());
        draftCache.current = caseRepository.getDraft();
        toast({
          title: "Backend unavailable",
          description: "Working from browser storage until the backend is reachable. Existing data is unchanged.",
          variant: "warning",
        });
      } finally {
        if (active) setHydrated(true);
      }
    })();
    return () => {
      active = false;
    };
  }, [toast]);

  useEffect(() => {
    if (!hydrated) return;
    const root = document.documentElement;
    root.classList.toggle("dark", settings.preferences.theme === "dark");
  }, [settings.preferences.theme, hydrated]);

  const refreshAll = useCallback(async () => {
    try {
      const [c, r, a, s] = await Promise.all([
        api.getCases(),
        api.getRuns(),
        api.getActivity(),
        api.getSettings(),
      ]);
      setCases(c);
      setRuns(r);
      setActivity(a);
      setSettings(s);
      setBackendOnline(true);
    } catch {
      // Keep current state; errors are reported by the triggering mutation.
    }
  }, []);

  const pushActivity = useCallback(
    (type: ActivityEvent["type"], title: string, description: string, href?: string) => {
      const event: ActivityEvent = {
        id: createId("act"),
        type,
        title,
        description,
        href,
        timestamp: new Date().toISOString(),
        read: false,
      };
      setActivity((prev) => [event, ...prev].slice(0, 100));
      api.addActivity(event).catch(() => {
        // Activity logging is non-blocking.
      });
    },
    []
  );

  const saveCase = useCallback(
    (caseData: Case, isNew = false) => {
      if (!backendOnline) {
        try {
          const next = caseRepository.saveCase(caseData);
          setCases(next);
        } catch (error) {
          reportError(error, "The case could not be saved.");
          throw error;
        }
      } else {
        setCases((prev) => {
          const other = prev.filter((c) => c.case_id.toLowerCase() !== caseData.case_id.toLowerCase());
          return [caseData, ...other];
        });
        api.saveCase(caseData)
          .then((saved) => {
            setCases((prev) => prev.map((c) => (c.case_id === caseData.case_id ? saved : c)));
          })
          .catch((error) => {
            reportError(error, "The case could not be saved.");
            void refreshAll();
          });
      }
      pushActivity(
        isNew ? "case_created" : "case_updated",
        isNew ? "Case Created" : "Case Updated",
        `${caseData.case_id} — ${caseData.student_name} (${caseData.company_name})`,
        `/cases/${encodeURIComponent(caseData.case_id)}`
      );
    },
    [backendOnline, pushActivity, refreshAll, reportError]
  );

  const deleteCase = useCallback(
    (caseId: string) => {
      const existing = cases.find((c) => c.case_id.toLowerCase() === caseId.toLowerCase());
      if (!backendOnline) {
        try {
          setCases(caseRepository.deleteCase(caseId));
          setRuns(caseRepository.getRuns());
        } catch (error) {
          reportError(error, "The case could not be deleted.");
          throw error;
        }
      } else {
        setCases((prev) => prev.filter((c) => c.case_id.toLowerCase() !== caseId.toLowerCase()));
        setRuns((prev) => prev.filter((r) => r.case_id.toLowerCase() !== caseId.toLowerCase()));
        api.deleteCase(caseId).catch((error) => {
          reportError(error, "The case could not be deleted.");
          void refreshAll();
        });
      }
      pushActivity(
        "case_deleted",
        "Case Deleted",
        existing ? `${existing.case_id} (${existing.student_name}) was removed.` : `${caseId} was removed.`
      );
      toast({ title: "Case deleted", description: `${caseId} and its associated analysis runs were removed.` });
    },
    [backendOnline, cases, pushActivity, refreshAll, reportError, toast]
  );

  const duplicateCase = useCallback(
    (caseId: string): Case | undefined => {
      const source = cases.find((c) => c.case_id.toLowerCase() === caseId.toLowerCase());
      if (!source) return undefined;
      if (!backendOnline) {
        try {
          const existingIds = new Set(caseRepository.getCases().map((c) => c.case_id.toLowerCase()));
          let suffix = 1;
          let newId = `${source.case_id}-COPY`;
          while (existingIds.has(newId.toLowerCase())) {
            suffix += 1;
            newId = `${source.case_id}-COPY-${suffix}`;
          }
          const now = new Date().toISOString();
          const copy: Case = {
            ...source,
            case_id: newId,
            documents: source.documents.map((d) => ({ ...d })),
            created_at: now,
            updated_at: now,
            is_demo: false,
          };
          setCases(caseRepository.saveCase(copy));
          pushActivity("case_duplicated", "Case Duplicated", `Created ${newId} from ${source.case_id}`, `/cases/${encodeURIComponent(newId)}`);
          toast({ title: "Case duplicated", description: `Created ${newId} with ${copy.documents.length} documents.`, variant: "success" });
          return copy;
        } catch (error) {
          reportError(error, "The case could not be duplicated.");
          return undefined;
        }
      }
      api.duplicateCase(caseId)
        .then((copy) => {
          setCases((prev) => [copy, ...prev]);
          pushActivity("case_duplicated", "Case Duplicated", `Created ${copy.case_id} from ${source.case_id}`, `/cases/${encodeURIComponent(copy.case_id)}`);
          toast({ title: "Case duplicated", description: `Created ${copy.case_id} with ${copy.documents.length} documents.`, variant: "success" });
        })
        .catch((error) => reportError(error, "The case could not be duplicated."));
      return source;
    },
    [backendOnline, cases, pushActivity, reportError, toast]
  );

  const updateDocument = useCallback(
    (caseId: string, docId: string, updated: Doc) => {
      if (!backendOnline) {
        try {
          setCases(caseRepository.updateDocument(caseId, docId, updated));
        } catch (error) {
          reportError(error, "The document could not be updated.");
          throw error;
        }
      } else {
        setCases((prev) =>
          prev.map((c) =>
            c.case_id.toLowerCase() === caseId.toLowerCase()
              ? { ...c, documents: c.documents.map((d) => (d.id.toLowerCase() === docId.toLowerCase() ? updated : d)) }
              : c
          )
        );
        api.updateDocument(caseId, docId, updated)
          .then((freshCase) => setCases((prev) => prev.map((c) => (c.case_id.toLowerCase() === caseId.toLowerCase() ? freshCase : c))))
          .catch((error) => {
            reportError(error, "The document could not be updated.");
            void refreshAll();
          });
      }
      pushActivity("document_updated", "Document Updated", `${updated.id} (${updated.title}) in ${caseId}`, "/documents");
      toast({ title: "Document updated", description: `${updated.id} saved in ${caseId}.`, variant: "success" });
    },
    [backendOnline, pushActivity, refreshAll, reportError, toast]
  );

  const deleteDocument = useCallback(
    (caseId: string, docId: string) => {
      if (!backendOnline) {
        try {
          setCases(caseRepository.deleteDocument(caseId, docId));
        } catch (error) {
          reportError(error, "The document could not be deleted.");
          throw error;
        }
      } else {
        setCases((prev) =>
          prev.map((c) =>
            c.case_id.toLowerCase() === caseId.toLowerCase()
              ? { ...c, documents: c.documents.filter((d) => d.id.toLowerCase() !== docId.toLowerCase()) }
              : c
          )
        );
        api.deleteDocument(caseId, docId).catch((error) => {
          reportError(error, "The document could not be deleted.");
          void refreshAll();
        });
      }
      pushActivity("document_deleted", "Document Deleted", `Removed ${docId} from ${caseId}`, `/cases/${encodeURIComponent(caseId)}`);
      toast({ title: "Document deleted", description: `${docId} removed from ${caseId}.` });
    },
    [backendOnline, pushActivity, refreshAll, reportError, toast]
  );

  const recordRun = useCallback(
    (run: AnalysisRun) => {
      setRuns((prev) => [run, ...prev.filter((r) => r.run_id !== run.run_id)].slice(0, 500));
      if (backendOnline) {
        api.saveRun(run).catch((error) => reportError(error, "The analysis result could not be saved."));
      } else {
        try {
          caseRepository.saveRun(run);
        } catch (error) {
          reportError(error, "The analysis result could not be saved to browser storage.");
        }
      }
      if (run.error) {
        if (run.error.type === "invalid_response") {
          pushActivity("analysis_invalid", "Analysis Response Invalid", `${run.case_id} returned a response that failed schema validation.`, `/results/${encodeURIComponent(run.case_id)}`);
        } else if (run.error.type === "aborted") {
          pushActivity("analysis_failed", "Analysis Cancelled", `${run.case_id}: Request was cancelled before completion.`, `/analysis/${encodeURIComponent(run.case_id)}`);
        } else {
          pushActivity("analysis_failed", "Analysis Failed", `${run.case_id}: ${run.error.message}`, `/analysis/${encodeURIComponent(run.case_id)}`);
        }
      } else if (run.response) {
        pushActivity("analysis_completed", "Analysis Completed", `${run.case_id} → ${run.response.decision.toUpperCase()} (${run.response.evidence.length} evidence docs)`, `/results/${encodeURIComponent(run.case_id)}`);
      }
    },
    [backendOnline, pushActivity, reportError]
  );

  const markAllActivityRead = useCallback(() => {
    setActivity((prev) => prev.map((e) => ({ ...e, read: true })));
    if (backendOnline) {
      api.markAllActivityRead().catch(() => undefined);
    } else {
      try {
        setActivity(caseRepository.markAllActivityRead());
      } catch {
        // Keep optimistic state.
      }
    }
  }, [backendOnline]);

  const updateSettings = useCallback(
    (nextSettings: AppSettings, options?: { silent?: boolean }) => {
      setSettings(nextSettings);
      if (!backendOnline) {
        try {
          caseRepository.saveSettings(nextSettings);
        } catch (error) {
          reportError(error, "Settings could not be saved.");
          throw error;
        }
      } else {
        api.saveSettings(nextSettings).catch((error) => {
          reportError(error, "Settings could not be saved.");
          void refreshAll();
        });
      }
      if (options?.silent) return;
      pushActivity("settings_updated", "Settings Updated", "Profile or application preferences were saved.");
      toast({ title: "Settings saved", description: "Your preferences have been updated.", variant: "success" });
    },
    [backendOnline, pushActivity, refreshAll, reportError, toast]
  );

  const loadDemoCases = useCallback(() => {
    const demoCases = getDemoCases();
    const existingIds = new Set(cases.map((c) => c.case_id.toLowerCase()));
    const additions = demoCases.filter((d) => !existingIds.has(d.case_id.toLowerCase()));
    if (additions.length === 0) {
      toast({ title: "Demo cases already present", description: "All demo cases are already in your workspace." });
      return;
    }
    setCases((prev) => [...additions, ...prev]);
    if (!backendOnline) {
      for (const demo of additions) caseRepository.saveCase(demo);
      setCases(caseRepository.getCases());
    } else {
      Promise.all(additions.map((d) => api.saveCase(d)))
        .then(() => void refreshAll())
        .catch((error) => reportError(error, "Demo cases could not be loaded."));
    }
    pushActivity("demo_loaded", "Demo Cases Loaded", `Loaded ${additions.length} clearly labelled DEMO DATA cases (no fabricated AI decisions).`, "/cases");
    toast({
      title: "Demo cases loaded",
      description: `Added ${additions.length} sample cases labelled DEMO DATA.`,
      variant: "success",
    });
  }, [backendOnline, cases, pushActivity, refreshAll, reportError, toast]);

  const clearDemoData = useCallback(() => {
    if (!backendOnline) {
      const result = caseRepository.clearDemoData();
      setCases(result.cases);
      setRuns(result.runs);
    } else {
      setCases((prev) => prev.filter((c) => !c.is_demo));
      setRuns((prev) => prev.filter((r) => !r.case_snapshot?.is_demo));
      api.clearDemo()
        .then(() => void refreshAll())
        .catch((error) => {
          reportError(error, "Demo data could not be cleared.");
          void refreshAll();
        });
    }
    pushActivity("demo_cleared", "Demo Data Cleared", "All DEMO DATA cases and associated runs were removed.");
    toast({ title: "Demo data cleared", description: "Removed all sample DEMO DATA records." });
  }, [backendOnline, pushActivity, refreshAll, reportError, toast]);

  const exportAllData = useCallback(
    (): AppExportBundle => ({
      version: 1,
      exported_at: new Date().toISOString(),
      cases,
      runs,
      activity,
      settings,
    }),
    [cases, runs, activity, settings]
  );

  const importAllData = useCallback(
    (bundle: unknown) => {
      if (!backendOnline) {
        try {
          const result = caseRepository.importAll(bundle);
          setCases(result.cases);
          setRuns(result.runs);
          setActivity(result.activity);
          setSettings(result.settings);
        } catch (error) {
          reportError(error, "The backup file could not be imported.");
          throw error;
        }
      } else {
        api.importAll(bundle, "merge")
          .then(async (summary) => {
            await refreshAll();
            pushActivity("data_imported", "Data Imported", `Imported ${summary.cases_created} case(s) and ${summary.runs_created} run(s) from JSON.`);
            toast({
              title: "Data imported",
              description: `Imported ${summary.cases_created} case(s), ${summary.runs_created} run(s); ${summary.skipped_duplicates} duplicate(s) skipped.`,
              variant: "success",
            });
          })
          .catch((error) => reportError(error, "The backup file could not be imported."));
      }
    },
    [backendOnline, pushActivity, refreshAll, reportError, toast]
  );

  const resetApplication = useCallback(() => {
    if (!backendOnline) {
      try {
        caseRepository.resetAll();
        setCases([]);
        setRuns([]);
        setActivity([]);
        setSettings(DEFAULT_SETTINGS);
        draftCache.current = null;
      } catch (error) {
        setCases(caseRepository.getCases());
        setRuns(caseRepository.getRuns());
        setActivity(caseRepository.getActivity());
        setSettings(caseRepository.getSettings());
        reportError(error, "The application could not be fully reset.");
      }
    } else {
      api.reset()
        .then(() => {
          setCases([]);
          setRuns([]);
          setActivity([]);
          setSettings(DEFAULT_SETTINGS);
          draftCache.current = null;
        })
        .catch((error) => reportError(error, "The application could not be fully reset."));
    }
    toast({ title: "Application reset", description: "All workspace data has been cleared." });
  }, [backendOnline, reportError, toast]);

  const getCaseById = useCallback((caseId: string) => cases.find((c) => c.case_id === caseId), [cases]);

  const getRunsForCase = useCallback(
    (caseId: string) =>
      runs
        .filter((r) => r.case_id === caseId)
        .sort((a, b) => new Date(b.started_at).getTime() - new Date(a.started_at).getTime()),
    [runs]
  );

  const getLatestRunForCase = useCallback((caseId: string) => getRunsForCase(caseId)[0], [getRunsForCase]);

  const getLatestDecisionForCase = useCallback(
    (caseId: string): Decision | undefined =>
      getRunsForCase(caseId).find((r) => r.validation?.valid && r.response?.decision)?.response?.decision,
    [getRunsForCase]
  );

  const hasDemoData = useMemo(() => cases.some((c) => c.is_demo === true), [cases]);
  const unreadActivityCount = useMemo(() => activity.filter((a) => !a.read).length, [activity]);

  const value = useMemo<AppContextValue>(
    () => ({
      hydrated,
      cases,
      runs,
      activity,
      settings,
      toasts,
      rulesOpen,
      setRulesOpen,
      backendOnline,
      getCaseById,
      getLatestRunForCase,
      getLatestDecisionForCase,
      getRunsForCase,
      hasDemoData,
      unreadActivityCount,
      saveCase,
      deleteCase,
      duplicateCase,
      updateDocument,
      deleteDocument,
      recordRun,
      markAllActivityRead,
      updateSettings,
      loadDemoCases,
      clearDemoData,
      exportAllData,
      importAllData,
      resetApplication,
      getDraft: () => draftCache.current,
      saveDraft: (draft) => {
        draftCache.current = draft;
        if (backendOnline) {
          api.saveDraft(draft).catch(() => undefined);
        } else {
          try {
            caseRepository.saveDraft(draft);
          } catch {
            // Best-effort autosave.
          }
        }
      },
      clearDraft: () => {
        draftCache.current = null;
        if (backendOnline) {
          api.clearDraft().catch(() => undefined);
        } else {
          try {
            caseRepository.clearDraft();
          } catch (error) {
            reportError(error, "Draft could not be cleared.");
          }
        }
      },
      toast,
      dismissToast,
    }),
    [
      hydrated, cases, runs, activity, settings, toasts, rulesOpen, backendOnline,
      getCaseById, getLatestRunForCase, getLatestDecisionForCase, getRunsForCase,
      hasDemoData, unreadActivityCount, saveCase, deleteCase, duplicateCase,
      updateDocument, deleteDocument, recordRun, markAllActivityRead, updateSettings,
      loadDemoCases, clearDemoData, exportAllData, importAllData, resetApplication,
      reportError, toast, dismissToast,
    ]
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error("useApp must be used inside AppProvider");
  return ctx;
}
