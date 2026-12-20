export type DocType =
  | "final_policy"
  | "draft_policy"
  | "official_record"
  | "official_correction"
  | "unofficial_message"
  | "other";

export type AuthorityLevel = "high" | "medium" | "low";

export type DocStatus = "active" | "superseded";

export type Decision = "eligible" | "ineligible" | "insufficient_info";

export interface Doc {
  id: string;
  title: string;
  type: DocType;
  content: string;
  authority_level: AuthorityLevel;
  status: DocStatus;
  corrects_document_id?: string;
  related_document_id?: string;
}

export interface Case {
  case_id: string;
  student_name: string;
  company_name: string;
  drive_name: string;
  question: string;
  documents: Doc[];
  created_at: string;
  updated_at: string;
  is_demo?: boolean;
}

export interface AnalysisRequestDocument {
  id: string;
  text: string;
}

export interface AnalysisRequest {
  case_id: string;
  question: string;
  documents: AnalysisRequestDocument[];
}

export interface AnalysisResponse {
  decision: Decision;
  evidence: string[];
  explanations?: Record<string, string>;
}

export interface ValidationResult {
  valid: boolean;
  errors: string[];
}

export type AnalysisErrorType =
  | "network"
  | "timeout"
  | "http"
  | "invalid_json"
  | "invalid_response"
  | "aborted";

export interface AnalysisError {
  type: AnalysisErrorType;
  message: string;
  status?: number;
  rawText?: string;
}

export interface AnalysisRun {
  run_id: string;
  case_id: string;
  case_snapshot?: {
    student_name: string;
    company_name: string;
    drive_name: string;
    question: string;
    document_count: number;
    is_demo?: boolean;
  };
  request: AnalysisRequest;
  response?: AnalysisResponse;
  raw_response?: unknown;
  raw_text?: string;
  validation?: ValidationResult;
  error?: AnalysisError;
  started_at: string;
  finished_at?: string;
  duration_ms?: number;
}

export interface ActivityEvent {
  id: string;
  type:
    | "case_created"
    | "case_updated"
    | "case_deleted"
    | "case_duplicated"
    | "document_updated"
    | "document_deleted"
    | "analysis_completed"
    | "analysis_invalid"
    | "analysis_failed"
    | "demo_loaded"
    | "demo_cleared"
    | "data_imported"
    | "app_reset"
    | "settings_updated";
  title: string;
  description: string;
  href?: string;
  timestamp: string;
  read: boolean;
}

export type ThemeMode = "light" | "dark";
export type TableDensity = "comfortable" | "compact";
export type DateFormatMode = "short" | "relative" | "iso";

export interface UserProfile {
  name: string;
  email: string;
  role: string;
}

export interface AppPreferences {
  theme: ThemeMode;
  tableDensity: TableDensity;
  dateFormat: DateFormatMode;
}

export interface AppSettings {
  profile: UserProfile;
  preferences: AppPreferences;
}

export interface CaseDraft {
  step: 1 | 2 | 3;
  case_id: string;
  student_name: string;
  company_name: string;
  drive_name: string;
  question: string;
  documents: Doc[];
  saved_at: string;
}

export interface AppExportBundle {
  version: 1;
  exported_at: string;
  cases: Case[];
  runs: AnalysisRun[];
  activity: ActivityEvent[];
  settings: AppSettings;
}

export interface ValidatorTestFixture {
  id: string;
  number: string;
  name: string;
  description: string;
  inputDocs: { id: string; text: string }[];
  candidateResponse: unknown;
  expectedValid: boolean;
  expectedErrorHint?: string;
}

export interface LiveScenarioFixture {
  id: string;
  number: string;
  name: string;
  description: string;
  case_id: string;
  question: string;
  documents: { id: string; text: string }[];
  expectedDecision: Decision;
  expectedEvidence: string[];
  notes?: string;
}

export type TestStatus = "NOT_RUN" | "RUNNING" | "PASS" | "FAIL" | "ERROR";

export interface TestExecutionResult {
  testId: string;
  status: TestStatus;
  executedAt?: string;
  duration_ms?: number;
  actualDecision?: string;
  actualEvidence?: string[];
  actualValid?: boolean;
  validationErrors?: string[];
  errorMessage?: string;
  errorType?: AnalysisErrorType;
  decisionScore?: number;
  evidenceScore?: number;
  totalScore?: number;
  rawResponse?: unknown;
  summary?: string;
}

export const DOC_TYPE_LABELS: Record<DocType, string> = {
  final_policy: "Final Policy",
  draft_policy: "Draft Policy",
  official_record: "Official Record",
  official_correction: "Official Correction",
  unofficial_message: "Unofficial Message",
  other: "Other",
};

export const DOC_TYPE_HEADER: Record<DocType, string> = {
  final_policy: "FINAL POLICY",
  draft_policy: "DRAFT POLICY",
  official_record: "OFFICIAL RECORD",
  official_correction: "OFFICIAL CORRECTION",
  unofficial_message: "UNOFFICIAL MESSAGE",
  other: "OTHER",
};

export const DECISION_LABELS: Record<Decision, string> = {
  eligible: "ELIGIBLE",
  ineligible: "INELIGIBLE",
  insufficient_info: "INSUFFICIENT INFORMATION",
};

export const MAX_DOCUMENTS_PER_CASE = 30;
export const MAX_EVIDENCE_ITEMS = 5;
