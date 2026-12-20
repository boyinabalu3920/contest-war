/**
 * Persistence / data-integrity regression tests.
 *
 * Run with: npm test  (uses tsx to load the TypeScript repository directly)
 *
 * These tests simulate browser localStorage and a page refresh by replacing
 * `globalThis.window` and re-importing the repository module with a cache-busting
 * query string. No feature code is mocked.
 */
import assert from "node:assert/strict";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const repoPath = pathToFileURL(
  path.resolve(here, "../services/caseRepository.ts")
).href;

function makeLocalStorage(seed = {}) {
  const store = { ...seed };
  return {
    getItem(key) {
      return Object.prototype.hasOwnProperty.call(store, key) ? store[key] : null;
    },
    setItem(key, value) {
      store[key] = String(value);
    },
    removeItem(key) {
      delete store[key];
    },
    clear() {
      for (const key of Object.keys(store)) delete store[key];
    },
    key(index) {
      return Object.keys(store)[index] ?? null;
    },
    get length() {
      return Object.keys(store).length;
    },
    __store: store,
  };
}

function installWindow(seed = {}) {
  const localStorage = makeLocalStorage(seed);
  globalThis.window = { localStorage };
  return localStorage;
}

async function loadRepo() {
  // Cache-bust to simulate a fresh page load reading the same localStorage.
  const mod = await import(`${repoPath}?bust=${Math.random()}-${Date.now()}`);
  return mod;
}

function sampleCase(id = "CW-1") {
  return {
    case_id: id,
    student_name: "Alice",
    company_name: "Acme",
    drive_name: "SDE",
    question: "Is Alice eligible for the Acme SDE drive?",
    documents: [
      {
        id: "D1",
        title: "Policy",
        type: "final_policy",
        content: "FINAL: CGPA >= 7",
        authority_level: "high",
        status: "active",
      },
      {
        id: "D2",
        title: "Transcript",
        type: "official_record",
        content: "CGPA 8.1",
        authority_level: "high",
        status: "active",
      },
    ],
    created_at: "2026-01-01T00:00:00.000Z",
    updated_at: "2026-01-01T00:00:00.000Z",
  };
}

function sampleRun(runId, caseId) {
  return {
    run_id: runId,
    case_id: caseId,
    started_at: "2026-01-01T00:00:00.000Z",
    request: { case_id: caseId, question: "q", documents: [] },
    response: { decision: "eligible", evidence: ["D1"] },
    validation: { valid: true, errors: [] },
  };
}

let passed = 0;
let failed = 0;

async function test(name, fn) {
  try {
    await fn();
    passed += 1;
    console.log(`PASS: ${name}`);
  } catch (error) {
    failed += 1;
    console.error(`FAIL: ${name}`);
    console.error(error);
  }
}

// Keep expected console.warn output from corrupted-storage reads out of the
// pass/fail summary (it is asserted separately by the corruption test).
const originalWarn = console.warn;
console.warn = () => {};

await test("case CRUD persists and survives a refresh", async () => {
  const ls = installWindow();
  const { caseRepository, STORAGE_KEYS } = await loadRepo();
  caseRepository.saveCase(sampleCase("CW-1"));

  let cases = caseRepository.getCases();
  assert.equal(cases.length, 1);
  assert.equal(cases[0].case_id, "CW-1");
  assert.equal(cases[0].documents.length, 2);

  caseRepository.saveCase({
    ...sampleCase("CW-1"),
    student_name: "Alice Updated",
    updated_at: "2026-01-02T00:00:00.000Z",
  });
  cases = caseRepository.getCases();
  assert.equal(cases[0].student_name, "Alice Updated");
  assert.equal(cases[0].documents.length, 2);

  const { caseRepository: repo2 } = await loadRepo();
  assert.deepEqual(repo2.getCases(), cases);

  repo2.deleteCase("CW-1");
  assert.equal(repo2.getCases().length, 0);
  assert.equal(JSON.parse(ls.__store[STORAGE_KEYS.CASES]).length, 0);
});

await test("document update/delete persists and keeps case association", async () => {
  installWindow();
  const { caseRepository } = await loadRepo();
  caseRepository.saveCase(sampleCase("CW-DOC"));

  caseRepository.updateDocument("CW-DOC", "D2", {
    id: "D2",
    title: "Transcript Updated",
    type: "official_record",
    content: "CGPA 8.5",
    authority_level: "high",
    status: "active",
  });
  let c = caseRepository.getCaseById("CW-DOC");
  assert.equal(c.documents.find((d) => d.id === "D2").content, "CGPA 8.5");
  assert.equal(c.documents.length, 2);

  caseRepository.deleteDocument("CW-DOC", "D1");
  c = caseRepository.getCaseById("CW-DOC");
  assert.deepEqual(
    c.documents.map((d) => d.id),
    ["D2"]
  );

  const { caseRepository: repo2 } = await loadRepo();
  assert.deepEqual(
    repo2.getCaseById("CW-DOC").documents.map((d) => d.id),
    ["D2"]
  );
  const allDocs = repo2.getAllDocuments();
  assert.equal(allDocs.length, 1);
  assert.equal(allDocs[0].case_id, "CW-DOC");
});

await test("updating/deleting a missing case or document fails without losing data", async () => {
  installWindow();
  const { caseRepository, StorageWriteError } = await loadRepo();
  caseRepository.saveCase(sampleCase("CW-MISS"));

  assert.throws(
    () => caseRepository.updateCase("NOPE", (c) => c),
    (e) => e instanceof StorageWriteError && e.code === "invalid_input"
  );
  assert.throws(
    () => caseRepository.updateDocument("CW-MISS", "D404", {
      id: "D404",
      title: "x",
      type: "other",
      content: "",
      authority_level: "low",
      status: "active",
    }),
    (e) => e instanceof StorageWriteError && e.code === "invalid_input"
  );
  assert.throws(
    () => caseRepository.deleteDocument("CW-MISS", "D404"),
    (e) => e instanceof StorageWriteError && e.code === "invalid_input"
  );
  assert.equal(caseRepository.getCaseById("CW-MISS").documents.length, 2);
});

await test("deleting a case removes its analysis runs (no orphan history)", async () => {
  installWindow();
  const { caseRepository } = await loadRepo();
  caseRepository.saveCase(sampleCase("CW-DEL"));
  caseRepository.saveRun(sampleRun("r1", "CW-DEL"));
  caseRepository.saveRun(sampleRun("r2", "OTHER"));
  assert.equal(caseRepository.getRuns().length, 2);

  caseRepository.deleteCase("CW-DEL");
  const runs = caseRepository.getRuns();
  assert.equal(runs.length, 1);
  assert.equal(runs[0].case_id, "OTHER");
});

await test("runs, settings, drafts, activity and test results persist across refresh", async () => {
  installWindow();
  const { caseRepository, DEFAULT_SETTINGS } = await loadRepo();
  caseRepository.saveCase(sampleCase("CW-P"));
  caseRepository.saveRun(sampleRun("run-1", "CW-P"));
  caseRepository.saveSettings({
    ...DEFAULT_SETTINGS,
    preferences: { ...DEFAULT_SETTINGS.preferences, theme: "dark", dateFormat: "iso" },
  });
  caseRepository.saveDraft({
    step: 2,
    case_id: "DRAFT-1",
    student_name: "S",
    company_name: "C",
    drive_name: "D",
    question: "Is this draft question long enough?",
    documents: [
      {
        id: "D1",
        title: "t",
        type: "other",
        content: "c",
        authority_level: "low",
        status: "active",
      },
    ],
    saved_at: "2026-01-04T00:00:00.000Z",
  });
  caseRepository.addActivity({
    id: "a1",
    type: "case_created",
    title: "Case Created",
    description: "d",
    timestamp: "2026-01-01T00:00:00.000Z",
    read: false,
  });
  caseRepository.saveTestResults({
    t1: { testId: "t1", status: "PASS", actualDecision: "eligible" },
  });

  const { caseRepository: repo2 } = await loadRepo();
  assert.equal(repo2.getRuns().length, 1);
  assert.equal(repo2.getRuns()[0].response.decision, "eligible");
  assert.equal(repo2.getSettings().preferences.theme, "dark");
  assert.equal(repo2.getSettings().preferences.dateFormat, "iso");
  assert.equal(repo2.getDraft().case_id, "DRAFT-1");
  assert.equal(repo2.getDraft().documents.length, 1);
  assert.equal(repo2.getActivity().length, 1);
  assert.equal(repo2.getActivity()[0].read, false);
  assert.equal(repo2.getTestResults().t1.status, "PASS");

  repo2.markAllActivityRead();
  const { caseRepository: repo3 } = await loadRepo();
  assert.equal(repo3.getActivity()[0].read, true);

  repo3.clearDraft();
  repo3.clearTestResults();
  const { caseRepository: repo4 } = await loadRepo();
  assert.equal(repo4.getDraft(), null);
  assert.deepEqual(repo4.getTestResults(), {});
});

await test("corrupted storage is recovered safely (raw value preserved and backed up)", async () => {
  const ls = installWindow({
    context_war_cases_v1: "{not json",
    context_war_runs_v1: "[broken",
    context_war_settings_v1: "{bad",
    context_war_activity_v1: "{bad",
    context_war_case_draft_v1: "{bad",
    context_war_test_results_v1: "{bad",
  });
  const { caseRepository, DEFAULT_SETTINGS } = await loadRepo();
  assert.deepEqual(caseRepository.getCases(), []);
  assert.deepEqual(caseRepository.getRuns(), []);
  assert.deepEqual(caseRepository.getActivity(), []);
  assert.deepEqual(caseRepository.getSettings(), DEFAULT_SETTINGS);
  assert.equal(caseRepository.getDraft(), null);
  assert.deepEqual(caseRepository.getTestResults(), {});
  assert.equal(ls.__store.context_war_cases_v1, "{not json");
  assert.equal(ls.__store.context_war_cases_v1__corrupt_backup, "{not json");
});

await test("import validates and rejects invalid payloads without overwriting data", async () => {
  installWindow();
  const { caseRepository, DEFAULT_SETTINGS } = await loadRepo();
  caseRepository.saveCase(sampleCase("KEEP"));
  caseRepository.saveRun(sampleRun("rkeep", "KEEP"));

  assert.throws(() => caseRepository.importAll(null));
  assert.throws(() => caseRepository.importAll([]));
  assert.throws(() => caseRepository.importAll({ foo: "bar" }));
  assert.throws(() => caseRepository.importAll({ cases: {} }));
  assert.throws(() => caseRepository.importAll({ runs: {} }));
  assert.throws(() => caseRepository.importAll({ activity: {} }));
  assert.throws(() => caseRepository.importAll({ settings: [] }));
  // Provided-but-entirely-invalid cases must not wipe existing data.
  assert.throws(() => caseRepository.importAll({ cases: [{ nope: true }] }));

  assert.deepEqual(
    caseRepository.getCases().map((c) => c.case_id),
    ["KEEP"]
  );
  assert.equal(caseRepository.getRuns().length, 1);
  assert.deepEqual(caseRepository.getSettings(), DEFAULT_SETTINGS);
});

await test("export/import round-trip restores all workspace data", async () => {
  installWindow();
  const { caseRepository, DEFAULT_SETTINGS } = await loadRepo();
  caseRepository.saveCase(sampleCase("NEW"));
  caseRepository.saveRun(sampleRun("r1", "NEW"));
  caseRepository.addActivity({
    id: "a1",
    type: "data_imported",
    title: "Imported",
    description: "d",
    timestamp: "2026-01-01T00:00:00.000Z",
    read: false,
  });
  caseRepository.saveSettings({
    ...DEFAULT_SETTINGS,
    profile: { ...DEFAULT_SETTINGS.profile, name: "Imported Name" },
  });

  const bundle = caseRepository.exportAll();
  assert.equal(bundle.version, 1);

  installWindow();
  const { caseRepository: repo2 } = await loadRepo();
  repo2.importAll(bundle);
  assert.deepEqual(
    repo2.getCases().map((c) => c.case_id),
    ["NEW"]
  );
  assert.equal(repo2.getRuns().length, 1);
  assert.equal(repo2.getActivity()[0].id, "a1");
  assert.equal(repo2.getSettings().profile.name, "Imported Name");
});

await test("import reconciles orphan runs and tolerates case-id casing differences", async () => {
  installWindow();
  const { caseRepository } = await loadRepo();
  const result = caseRepository.importAll({
    version: 1,
    cases: [sampleCase("new-case")],
    runs: [
      sampleRun("r-match", "NEW-CASE"),
      {
        ...sampleRun("r-snapshot", "MISSING"),
        case_snapshot: {
          student_name: "S",
          company_name: "C",
          drive_name: "D",
          question: "q",
          document_count: 1,
        },
      },
      sampleRun("r-orphan", "MISSING"),
    ],
  });
  assert.deepEqual(
    result.runs.map((r) => r.run_id).sort(),
    ["r-match", "r-snapshot"]
  );
});

await test("rapid consecutive updates do not lose data", async () => {
  installWindow();
  const { caseRepository } = await loadRepo();
  caseRepository.saveCase(sampleCase("CW-RAPID"));
  for (let i = 0; i < 20; i += 1) {
    caseRepository.updateDocument("CW-RAPID", "D2", {
      id: "D2",
      title: `T${i}`,
      type: "official_record",
      content: `C${i}`,
      authority_level: "high",
      status: "active",
    });
    caseRepository.addActivity({
      id: `act-${i}`,
      type: "document_updated",
      title: `A${i}`,
      description: "d",
      timestamp: new Date().toISOString(),
      read: false,
    });
    caseRepository.saveRun(sampleRun(`run-${i}`, "CW-RAPID"));
  }

  const c = caseRepository.getCaseById("CW-RAPID");
  assert.equal(c.documents.find((d) => d.id === "D2").title, "T19");
  assert.equal(caseRepository.getActivity().length, 20);
  assert.equal(caseRepository.getRuns().length, 20);

  const { caseRepository: repo2 } = await loadRepo();
  assert.equal(
    repo2.getCaseById("CW-RAPID").documents.find((d) => d.id === "D2").content,
    "C19"
  );
  assert.equal(repo2.getRuns().length, 20);
});

await test("duplicate IDs and invalid document links are normalized", async () => {
  installWindow();
  const { caseRepository } = await loadRepo();
  caseRepository.saveCase({
    ...sampleCase("CW-CASE"),
    documents: [
      {
        id: "D1",
        title: "A",
        type: "official_record",
        content: "a",
        authority_level: "high",
        status: "active",
      },
      {
        id: "d1",
        title: "B",
        type: "official_record",
        content: "b",
        authority_level: "high",
        status: "active",
      },
      {
        id: "D2",
        title: "C",
        type: "official_record",
        content: "c",
        authority_level: "high",
        status: "active",
        corrects_document_id: "D404",
      },
    ],
  });
  const c = caseRepository.getCaseById("cw-case");
  assert.equal(c.case_id, "CW-CASE");
  assert.deepEqual(
    c.documents.map((d) => d.id),
    ["D1", "D2"]
  );
  assert.equal(c.documents[1].corrects_document_id, undefined);

  // Saving a new case with the same ID (different casing) must not create a duplicate.
  caseRepository.saveCase({ ...sampleCase("cw-case"), student_name: "Other" });
  assert.equal(caseRepository.getCases().length, 1);
});

await test("storage write errors are surfaced without replacing existing data", async () => {
  const ls = installWindow();
  const { caseRepository, StorageWriteError } = await loadRepo();
  caseRepository.saveCase(sampleCase("EXISTING"));
  const originalSetItem = globalThis.window.localStorage.setItem;
  globalThis.window.localStorage.setItem = (key, value) => {
    if (key === "context_war_cases_v1") {
      const error = new Error("quota");
      error.name = "QuotaExceededError";
      throw error;
    }
    return originalSetItem.call(globalThis.window.localStorage, key, value);
  };

  assert.throws(
    () => caseRepository.saveCase(sampleCase("Q1")),
    (e) => e instanceof StorageWriteError && e.code === "quota"
  );
  const parsed = JSON.parse(ls.__store.context_war_cases_v1);
  assert.deepEqual(
    parsed.map((c) => c.case_id),
    ["EXISTING"]
  );
});

await test("resetAll clears every namespaced key", async () => {
  const ls = installWindow();
  const { caseRepository, STORAGE_KEYS } = await loadRepo();
  caseRepository.saveCase(sampleCase("R1"));
  caseRepository.saveRun(sampleRun("r1", "R1"));
  caseRepository.saveSettings({
    profile: { name: "X", email: "x@y.z", role: "R" },
    preferences: { theme: "dark", tableDensity: "compact", dateFormat: "iso" },
  });
  caseRepository.resetAll();
  for (const key of Object.values(STORAGE_KEYS)) {
    assert.equal(ls.__store[key], undefined);
  }
});

console.warn = originalWarn;
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed === 0 ? 0 : 1);
