"use client";

import { useEffect, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Database,
  Download,
  Loader2,
  PlugZap,
  RotateCcw,
  Save,
  Trash2,
  Upload,
  User,
} from "lucide-react";
import { useApp } from "@/context/AppContext";
import { PageHeader } from "@/components/common/PageHeader";
import { ConfirmDialog } from "@/components/common/ConfirmDialog";
import { LoadingState } from "@/components/common/LoadingState";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { testBackendConnection } from "@/services/analysisService";
import { api } from "@/services/apiClient";
import { caseRepository, STORAGE_KEYS } from "@/services/caseRepository";
import { downloadJson } from "@/utils/format";
import type {
  AppExportBundle,
  DateFormatMode,
  TableDensity,
  ThemeMode,
} from "@/types";

type ConnectionState =
  | { status: "idle" }
  | { status: "testing" }
  | { status: "connected"; message: string; duration_ms: number }
  | { status: "not_configured"; message: string }
  | { status: "error"; message: string; errorType: string };

export default function SettingsPage() {
  const {
    hydrated,
    settings,
    updateSettings,
    hasDemoData,
    clearDemoData,
    exportAllData,
    importAllData,
    resetApplication,
    backendOnline,
    toast,
  } = useApp();

  const [name, setName] = useState(settings.profile.name);
  const [email, setEmail] = useState(settings.profile.email);
  const [role, setRole] = useState(settings.profile.role);

  const [connection, setConnection] = useState<ConnectionState>({ status: "idle" });
  const [confirmClearDemo, setConfirmClearDemo] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);
  const [migration, setMigration] = useState<{ status: "idle" | "running" | "done" | "error"; message: string }>({ status: "idle", message: "" });

  const handleMigrateLegacy = async () => {
    setMigration({ status: "running", message: "Validating and migrating browser data…" });
    try {
      const payload = {
        cases: caseRepository.getCases(),
        runs: caseRepository.getRuns(),
        activity: caseRepository.getActivity(),
        settings: caseRepository.getSettings(),
        draft: caseRepository.getDraft(),
        test_results: caseRepository.getTestResults(),
      };
      const count = Object.values(STORAGE_KEYS).filter((key) => {
        try { return window.localStorage.getItem(key) !== null; } catch { return false; }
      }).length;
      if (count === 0) {
        setMigration({ status: "idle", message: "No browser-stored Context War data was found." });
        return;
      }
      const result = await api.migrateLegacy(payload);
      const s = result.summary;
      setMigration({
        status: "done",
        message: `Migrated ${s.cases_created} case(s), ${s.documents_created} document(s), ${s.runs_created} run(s), ${s.activity_created} activity event(s), ${s.test_results_created} test result(s). ${s.skipped_duplicates} duplicate(s) kept unchanged. Browser data was preserved.`,
      });
      toast({ title: "Migration complete", description: "PostgreSQL is now the primary source of truth.", variant: "success" });
    } catch (error) {
      setMigration({ status: "error", message: error instanceof Error ? error.message : "Migration failed." });
    }
  };

  useEffect(() => {
    setName(settings.profile.name);
    setEmail(settings.profile.email);
    setRole(settings.profile.role);
  }, [settings.profile]);

  if (!hydrated) return <LoadingState rows={4} />;

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    updateSettings({
      ...settings,
      profile: {
        name: name.trim() || "Placement Coordinator",
        email: email.trim(),
        role: role.trim() || "Eligibility Reviewer",
      },
    });
  };

  const handlePreferenceChange = (
    key: "theme" | "tableDensity" | "dateFormat",
    value: ThemeMode | TableDensity | DateFormatMode
  ) => {
    updateSettings({
      ...settings,
      preferences: {
        ...settings.preferences,
        [key]: value,
      },
    });
  };

  const handleTestConnection = async () => {
    setConnection({ status: "testing" });
    const res = await testBackendConnection();
    if (res.ok) {
      setConnection({
        status: "connected",
        message: `Backend responded with a schema-valid result (${res.data.decision.toUpperCase()}).`,
        duration_ms: res.duration_ms,
      });
      return;
    }

    const msg = res.error.message;
    if (
      res.error.type === "http" &&
      res.error.status === 503 &&
      msg.toLowerCase().includes("not configured")
    ) {
      setConnection({
        status: "not_configured",
        message: msg,
      });
      return;
    }

    setConnection({
      status: "error",
      errorType: res.error.type,
      message: msg,
    });
  };

  const handleExportAll = async () => {
    try {
      const bundle = backendOnline ? await api.exportAll() : exportAllData();
      downloadJson(
        `context-war-backup-${new Date().toISOString().slice(0, 10)}.json`,
        bundle
      );
      toast({
        title: "Backup exported",
        description: `Exported ${bundle.cases.length} cases and ${bundle.runs.length} analysis runs from ${backendOnline ? "the database" : "browser storage"}.`,
        variant: "success",
      });
    } catch (error) {
      toast({
        title: "Backup export failed",
        description: error instanceof Error ? error.message : "The backup could not be created.",
        variant: "error",
      });
    }
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setImportError(null);
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as unknown;
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
        setImportError("File does not contain a valid JSON backup object.");
        return;
      }
      importAllData(parsed);
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : "Failed to import backup. The existing data was left unchanged.";
      setImportError(message);
    }
  };

  return (
    <div className="space-y-6 max-w-4xl mx-auto animate-fade-in">
      <PageHeader
        title="Settings"
        description="Manage local profile details, display preferences, n8n proxy connectivity, and workspace backups."
      />

      {/* User Profile */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <User className="h-4 w-4 text-navy-700 dark:text-navy-300" />
            User Profile
          </CardTitle>
          <CardDescription>
            Stored locally in your browser. No authentication server is used.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSaveProfile} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="profile-name">Full Name</Label>
                <Input
                  id="profile-name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="profile-email">Email</Label>
                <Input
                  id="profile-email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </div>
            </div>
            <div className="space-y-1.5 max-w-sm">
              <Label htmlFor="profile-role">Role</Label>
              <Input
                id="profile-role"
                value={role}
                onChange={(e) => setRole(e.target.value)}
              />
            </div>
            <Button type="submit" size="sm">
              <Save className="h-4 w-4" />
              Save Profile
            </Button>
          </form>
        </CardContent>
      </Card>

      {/* Account Preferences */}
      <Card>
        <CardHeader>
          <CardTitle>Display & Table Preferences</CardTitle>
          <CardDescription>
            Customize appearance, table density, and timestamp formatting across
            every route.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-5 sm:grid-cols-3">
          <div className="space-y-1.5">
            <Label>Theme</Label>
            <Select
              value={settings.preferences.theme}
              onValueChange={(v) =>
                handlePreferenceChange("theme", v as ThemeMode)
              }
            >
              <SelectTrigger aria-label="Theme preference">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="light">Light (Navy & White)</SelectItem>
                <SelectItem value="dark">Dark (Midnight Navy)</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5">
            <Label>Table Density</Label>
            <Select
              value={settings.preferences.tableDensity}
              onValueChange={(v) =>
                handlePreferenceChange("tableDensity", v as TableDensity)
              }
            >
              <SelectTrigger aria-label="Table density preference">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="comfortable">Comfortable</SelectItem>
                <SelectItem value="compact">Compact</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5">
            <Label>Date Format</Label>
            <Select
              value={settings.preferences.dateFormat}
              onValueChange={(v) =>
                handlePreferenceChange("dateFormat", v as DateFormatMode)
              }
            >
              <SelectTrigger aria-label="Date format preference">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="short">Short (Dec 19, 2026)</SelectItem>
                <SelectItem value="relative">Relative (5m ago)</SelectItem>
                <SelectItem value="iso">ISO 8601 (YYYY-MM-DD)</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </CardContent>
      </Card>

      {/* n8n Integration */}
      <Card id="integration">
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle className="flex items-center gap-2">
                <PlugZap className="h-4 w-4 text-navy-700 dark:text-navy-300" />
                n8n Integration
              </CardTitle>
              <CardDescription>
                Requests are forwarded by the server proxy route{" "}
                <code className="font-mono">/api/context-war</code> using{" "}
                <code className="font-mono">process.env.N8N_URL</code>. No
                webhook URL or secret is ever exposed to the browser.
              </CardDescription>
            </div>
            {connection.status === "connected" && (
              <Badge variant="success">Connected</Badge>
            )}
            {connection.status === "not_configured" && (
              <Badge variant="warning">Not configured</Badge>
            )}
            {connection.status === "error" && (
              <Badge variant="danger">Error</Badge>
            )}
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-wrap items-center gap-3">
            <Button
              type="button"
              onClick={handleTestConnection}
              disabled={connection.status === "testing"}
            >
              {connection.status === "testing" ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Testing Connection...
                </>
              ) : (
                <>
                  <PlugZap className="h-4 w-4" />
                  Test connection
                </>
              )}
            </Button>
            <span className="text-xs text-muted-foreground">
              Sends a minimal harmless ping case to{" "}
              <code className="font-mono">POST /api/context-war</code>.
            </span>
          </div>

          {connection.status === "connected" && (
            <Alert variant="success">
              <CheckCircle2 className="h-4 w-4" />
              <AlertTitle>Connected ({connection.duration_ms} ms)</AlertTitle>
              <AlertDescription className="text-xs">
                {connection.message}
              </AlertDescription>
            </Alert>
          )}

          {connection.status === "not_configured" && (
            <Alert variant="warning">
              <AlertCircle className="h-4 w-4" />
              <AlertTitle>Not configured</AlertTitle>
              <AlertDescription className="text-xs">
                {connection.message}
              </AlertDescription>
            </Alert>
          )}

          {connection.status === "error" && (
            <Alert variant="destructive">
              <AlertCircle className="h-4 w-4" />
              <AlertTitle>Error ({connection.errorType})</AlertTitle>
              <AlertDescription className="text-xs">
                {connection.message}
              </AlertDescription>
            </Alert>
          )}
        </CardContent>
      </Card>

      {/* Application Settings */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Database className="h-4 w-4 text-navy-700 dark:text-navy-300" />
            Application Data Management
          </CardTitle>
          <CardDescription>
            Cases, documents, runs, and preferences are stored in PostgreSQL through the backend API.
            Browser <code className="font-mono">localStorage</code> is retained only as a migration source and backup.
            <span className="ml-2 inline-flex items-center gap-1">
              <Badge variant={backendOnline ? "default" : "danger"}>
                {backendOnline ? "Database connected" : "Offline browser fallback"}
              </Badge>
            </span>
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {importError && (
            <Alert variant="destructive" className="py-2.5">
              <AlertCircle className="h-4 w-4" />
              <AlertDescription className="text-xs">{importError}</AlertDescription>
            </Alert>
          )}

          <div className="rounded-md border border-dashed bg-muted/30 p-3 text-xs space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <Database className="h-4 w-4 text-navy-700 dark:text-navy-300" />
              <span className="font-medium">Migrate browser data to PostgreSQL</span>
              <Button size="sm" variant="outline" onClick={handleMigrateLegacy} disabled={migration.status === "running"}>
                {migration.status === "running" ? <Loader2 className="mr-1 h-3.5 w-3.5 animate-spin" /> : <Database className="mr-1 h-3.5 w-3.5" />}
                Migrate local data
              </Button>
            </div>
            <p className="text-muted-foreground">
              Validates all six legacy storage keys before writing. Existing browser data is never deleted or overwritten, and duplicate server records are skipped.
            </p>
            {migration.status !== "idle" && (
              <p className={migration.status === "error" ? "text-destructive" : "text-emerald-600 dark:text-emerald-400"}>
                {migration.message}
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <Button variant="outline" onClick={handleExportAll}>
              <Download className="h-4 w-4" />
              Export All Data (JSON)
            </Button>

            <label className="inline-flex cursor-pointer items-center gap-2 rounded-md border border-input bg-card px-4 py-2 text-sm font-medium shadow-sm transition-colors hover:bg-accent focus-within:outline-none focus-within:ring-2 focus-within:ring-ring focus-within:ring-offset-2">
              <Upload className="h-4 w-4" />
              <span>Import Data (JSON)</span>
              <input
                type="file"
                accept=".json,application/json"
                onChange={handleImportFile}
                className="sr-only"
              />
            </label>

            <Button
              variant="outline"
              disabled={!hasDemoData}
              onClick={() => setConfirmClearDemo(true)}
            >
              <Trash2 className="h-4 w-4" />
              Clear Demo Data
            </Button>

            <Button
              variant="destructive"
              onClick={() => setConfirmReset(true)}
            >
              <RotateCcw className="h-4 w-4" />
              Reset App
            </Button>
          </div>
        </CardContent>
      </Card>

      <ConfirmDialog
        open={confirmClearDemo}
        onOpenChange={setConfirmClearDemo}
        title="Clear DEMO DATA?"
        description="Removes all cases tagged DEMO DATA and their associated analysis runs. Your own cases will remain untouched."
        confirmLabel="Clear Demo Data"
        onConfirm={() => {
          clearDemoData();
          setConfirmClearDemo(false);
        }}
      />

      <ConfirmDialog
        open={confirmReset}
        onOpenChange={setConfirmReset}
        title="Reset entire application?"
        description="This will permanently clear all cases, documents, analysis runs, activity logs, drafts, and settings from browser localStorage."
        confirmLabel="Reset Everything"
        onConfirm={() => {
          resetApplication();
          setConfirmReset(false);
        }}
      />
    </div>
  );
}
