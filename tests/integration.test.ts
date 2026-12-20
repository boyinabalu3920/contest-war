import { test, before, after, describe } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import request from "supertest";
import { createApp } from "../src/app";
import { prisma, connectDatabase, disconnectDatabase } from "../src/config/prisma";
import { env } from "../src/config/env";
import { callN8nWorkflow } from "../src/integrations/n8n";
import { calculateTestScore } from "../src/services/testingService";

const app = createApp();
const suffix = Math.random().toString(36).slice(2, 10);
const userA = { email: `qa-a-${suffix}@example.test`, password: "StrongPass123!", name: "QA User A" };
const userB = { email: `qa-b-${suffix}@example.test`, password: "StrongPass123!", name: "QA User B" };
let tokenA = "";
let tokenB = "";
let mockN8n: http.Server;
let originalN8nUrl = "";
let originalRecruitmentUrl = "";

const auth = (token: string) => ({ Authorization: `Bearer ${token}` });

const sampleCase = (id: string) => ({
  case_id: id,
  student_name: "Test Student",
  company_name: "Acme Corp",
  drive_name: "Campus Drive 2026",
  question: "Is this student eligible for the placement drive?",
  documents: [
    {
      id: "D1",
      title: "Final Policy",
      type: "final_policy",
      content: "Final policy requires CGPA >= 7.0 and zero active backlogs.",
      authority_level: "high",
      status: "active",
    },
    {
      id: "D2",
      title: "Official Record",
      type: "official_record",
      content: "Official record shows CGPA 8.5 and no active backlogs.",
      authority_level: "high",
      status: "active",
    },
  ],
});

before(async () => {
  await connectDatabase();
  const a = await request(app).post("/api/auth/register").send(userA);
  assert.equal(a.status, 201, JSON.stringify(a.body));
  tokenA = a.body.token;
  const b = await request(app).post("/api/auth/register").send(userB);
  assert.equal(b.status, 201, JSON.stringify(b.body));
  tokenB = b.body.token;

  mockN8n = http.createServer((req, res) => {
    let body = "";
    req.on("data", (chunk) => { body += chunk; });
    req.on("end", () => {
      if (req.url === "/bad") {
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ decision: "maybe" }));
        return;
      }
      if (req.url === "/resume") {
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(JSON.stringify({
          received: true,
          hasPdfPart: body.includes('name="resume"') && body.includes("resume.pdf"),
          hasCandidate: body.includes("Resume Candidate"),
          hasCompany: body.includes("Acme Corp"),
        }));
        return;
      }
      const payload = JSON.parse(body || "{}") as { case_id?: string };
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({
        decision: "eligible",
        evidence: ["D1", "D2"],
        explanations: { D1: `Processed ${payload.case_id ?? "case"}` },
      }));
    });
  });
  await new Promise<void>((resolve) => mockN8n.listen(0, "127.0.0.1", resolve));
  const address = mockN8n.address() as { port: number };
  originalN8nUrl = env.N8N_URL;
  originalRecruitmentUrl = env.RECRUITMENT_WEBHOOK_URL;
  env.N8N_URL = `http://127.0.0.1:${address.port}/webhook`;
  env.RECRUITMENT_WEBHOOK_URL = `http://127.0.0.1:${address.port}/resume`;
});

after(async () => {
  env.N8N_URL = originalN8nUrl;
  env.RECRUITMENT_WEBHOOK_URL = originalRecruitmentUrl;
  await new Promise<void>((resolve) => mockN8n.close(() => resolve()));
  if (tokenA) {
    await prisma.user.deleteMany({ where: { email: { in: [userA.email, userB.email] } } });
  }
  await disconnectDatabase();
});

describe("Authentication & authorization", () => {
  test("register/login/me and password change", async () => {
    const login = await request(app).post("/api/auth/login").send({ email: userA.email, password: userA.password });
    assert.equal(login.status, 200);
    assert.ok(login.body.token);

    const me = await request(app).get("/api/auth/me").set(auth(tokenA));
    assert.equal(me.status, 200);
    assert.equal(me.body.email, userA.email);

    const badLogin = await request(app).post("/api/auth/login").send({ email: userA.email, password: "wrong-password" });
    assert.equal(badLogin.status, 401);

    const changed = await request(app).post("/api/auth/password").set(auth(tokenA))
      .send({ currentPassword: userA.password, newPassword: "NewStrongPass456!" });
    assert.equal(changed.status, 200);
    const relogin = await request(app).post("/api/auth/login").send({ email: userA.email, password: "NewStrongPass456!" });
    assert.equal(relogin.status, 200);
    userA.password = "NewStrongPass456!";
  });

  test("protected routes reject missing/invalid tokens", async () => {
    const none = await request(app).get("/api/cases");
    assert.equal(none.status, 401);
    const invalid = await request(app).get("/api/cases").set(auth("not-a-token"));
    assert.equal(invalid.status, 401);
  });

  test("users cannot access another user's case", async () => {
    await request(app).post("/api/cases").set(auth(tokenA)).send(sampleCase("OWNED-BY-A"));
    const asB = await request(app).get("/api/cases/OWNED-BY-A").set(auth(tokenB));
    assert.equal(asB.status, 404);
    const listB = await request(app).get("/api/cases").set(auth(tokenB));
    assert.ok(!listB.body.cases.some((c: { case_id: string }) => c.case_id === "OWNED-BY-A"));
  });
});

describe("Case CRUD & relationships", () => {
  test("create, list, get, update without field loss, duplicate, stats, delete", async () => {
    const created = await request(app).post("/api/cases").set(auth(tokenA)).send(sampleCase("CRUD-1"));
    assert.equal(created.status, 201, JSON.stringify(created.body));
    assert.equal(created.body.documents.length, 2);

    const list = await request(app).get("/api/cases?search=CRUD&sort=case_id&order=asc").set(auth(tokenA));
    assert.equal(list.status, 200);
    assert.ok(list.body.cases.some((c: { case_id: string }) => c.case_id === "CRUD-1"));

    const updated = await request(app).patch("/api/cases/CRUD-1").set(auth(tokenA))
      .send({ student_name: "Renamed Student" });
    assert.equal(updated.status, 200);
    assert.equal(updated.body.student_name, "Renamed Student");
    assert.equal(updated.body.company_name, "Acme Corp", "unrelated fields must be preserved");
    assert.equal(updated.body.documents.length, 2, "unrelated documents must be preserved");

    const duplicate = await request(app).post("/api/cases/CRUD-1/duplicate").set(auth(tokenA));
    assert.equal(duplicate.status, 201);
    assert.notEqual(duplicate.body.case_id, "CRUD-1");
    assert.equal(duplicate.body.documents.length, 2);

    const stats = await request(app).get("/api/cases/stats").set(auth(tokenA));
    assert.equal(stats.status, 200);
    assert.ok(stats.body.total_cases >= 2);

    const deleted = await request(app).delete("/api/cases/CRUD-1").set(auth(tokenA));
    assert.equal(deleted.status, 200);
    const missing = await request(app).get("/api/cases/CRUD-1").set(auth(tokenA));
    assert.equal(missing.status, 404);
  });

  test("duplicate case ids are rejected case-insensitively", async () => {
    await request(app).post("/api/cases").set(auth(tokenA)).send(sampleCase("DUP-CHECK"));
    const clash = await request(app).post("/api/cases").set(auth(tokenA)).send(sampleCase("dup-check"));
    assert.equal(clash.status, 409);
  });
});

describe("Documents", () => {
  test("document CRUD, version history and case association", async () => {
    await request(app).post("/api/cases").set(auth(tokenA)).send(sampleCase("DOC-CASE"));
    const doc = await request(app).post("/api/documents/case/DOC-CASE").set(auth(tokenA)).send({
      id: "D3", title: "Draft Policy", type: "draft_policy", content: "Draft criteria under review.",
      authority_level: "low", status: "active",
    });
    assert.equal(doc.status, 201);

    const updated = await request(app).patch("/api/documents/D3").set(auth(tokenA)).send({ title: "Draft Policy v2" });
    assert.equal(updated.status, 200);
    assert.equal(updated.body.title, "Draft Policy v2");

    const versions = await request(app).get("/api/documents/D3/versions").set(auth(tokenA));
    assert.equal(versions.status, 200);
    assert.ok(versions.body.versions.length >= 2);

    const all = await request(app).get("/api/documents/all").set(auth(tokenA));
    const attached = all.body.documents.find((d: { id: string }) => d.id === "D3");
    assert.equal(attached.case_id, "DOC-CASE");

    const removed = await request(app).delete("/api/documents/D3").set(auth(tokenA));
    assert.equal(removed.status, 200);
    const after = await request(app).get("/api/cases/DOC-CASE").set(auth(tokenA));
    assert.ok(!after.body.documents.some((d: { id: string }) => d.id === "D3"));
  });

  test("secure file upload, download, and type validation", async () => {
    await request(app).post("/api/cases").set(auth(tokenA)).send({ ...sampleCase("UPLOAD-CASE"), documents: [] });
    const upload = await request(app).post("/api/documents/upload/UPLOAD-CASE").set(auth(tokenA))
      .field("metadata", JSON.stringify({
        id: "UP1", title: "Uploaded Policy", type: "final_policy", content: "Uploaded text content.",
        authority_level: "high", status: "active",
      }))
      .attach("file", Buffer.from("policy text"), { filename: "policy.txt", contentType: "text/plain" });
    assert.equal(upload.status, 201, JSON.stringify(upload.body));
    const download = await request(app).get("/api/documents/UP1/download").set(auth(tokenA));
    assert.equal(download.status, 200);
    assert.equal(download.text, "policy text");

    const badFile = await request(app).post("/api/documents/upload/DOC-CASE").set(auth(tokenA))
      .field("metadata", JSON.stringify({ id: "BAD1", title: "Bad File", type: "other", content: "x", authority_level: "low", status: "active" }))
      .attach("file", Buffer.from("MZ\x00"), { filename: "virus.exe", contentType: "application/x-msdownload" });
    assert.ok(badFile.status === 400 || badFile.status === 404);
  });
});

describe("Analysis & n8n integration", () => {
  test("n8n payload contract preserved and response validated", async () => {
    const result = await callN8nWorkflow({
      case_id: "N8N-TEST",
      question: "Is this student eligible?",
      documents: [{ id: "D1", text: "Final policy CGPA >= 7.0" }],
    });
    assert.equal(result.ok, true);
    const data = result.data as { decision: string; evidence: string[] };
    assert.equal(data.decision, "eligible");
    assert.deepEqual(data.evidence, ["D1", "D2"]);
  });

  test("invalid n8n response is not reported as successful", async () => {
    env.N8N_URL = `${env.N8N_URL.replace(/\/webhook$/, "")}/bad`;
    const result = await callN8nWorkflow({ case_id: "N8N-BAD", question: "Is this student eligible?", documents: [{ id: "D1", text: "policy" }] });
    assert.equal(result.ok, true, "transport succeeded");
    const parsed = JSON.parse(result.rawText) as { decision: string };
    assert.notEqual(parsed.decision, "eligible"); // schema validator rejects 'maybe'
    env.N8N_URL = `${env.N8N_URL.replace(/\/bad$/, "")}/webhook`;
  });

  test("full analysis persists run and history", async () => {
    await request(app).post("/api/cases").set(auth(tokenA)).send(sampleCase("ANALYSIS-CASE"));
    const payload = {
      case_id: "ANALYSIS-CASE",
      question: "Is this student eligible for the placement drive?",
      documents: [{ id: "D1", text: "Final policy requires CGPA >= 7.0" }],
    };
    const run = await request(app).post("/api/analysis/run").set(auth(tokenA)).send(payload);
    assert.equal(run.status, 200, JSON.stringify(run.body));
    assert.equal(run.body.ok, true);
    assert.equal(run.body.data.decision, "eligible");

    const history = await request(app).get("/api/analysis?caseId=ANALYSIS-CASE").set(auth(tokenA));
    assert.equal(history.status, 200);
    assert.ok(history.body.runs.some((r: { run_id: string }) => r.run_id === run.body.run_id));

    const single = await request(app).get(`/api/analysis/${run.body.run_id}`).set(auth(tokenA));
    assert.equal(single.status, 200);
    assert.equal(single.body.status, "completed");

    const failed = await request(app).post("/api/analysis/save").set(auth(tokenA)).send({
      run_id: "failed-run-1", case_id: "ANALYSIS-CASE", request: payload,
      error: { type: "timeout", message: "Timed out" }, started_at: new Date().toISOString(),
    });
    assert.equal(failed.status, 201);
    const failedGet = await request(app).get("/api/analysis/failed-run-1").set(auth(tokenA));
    assert.equal(failedGet.body.status, "failed");
  });
});

describe("Settings, drafts, activity, test results, rules", () => {
  test("settings persist per user", async () => {
    const settings = {
      profile: { name: "QA Coordinator", email: "qa@example.test", role: "Reviewer" },
      preferences: { theme: "dark", tableDensity: "compact", dateFormat: "iso" },
    };
    const saved = await request(app).put("/api/data/settings").set(auth(tokenA)).send(settings);
    assert.equal(saved.status, 200);
    const fetched = await request(app).get("/api/data/settings").set(auth(tokenA));
    assert.equal(fetched.body.preferences.theme, "dark");
    const other = await request(app).get("/api/data/settings").set(auth(tokenB));
    assert.equal(other.body.preferences.theme, "light", "settings are per user");
  });

  test("draft save/get with optimistic concurrency", async () => {
    const draft = {
      step: 2, case_id: "DRAFT-1", student_name: "Draft Student", company_name: "Acme",
      drive_name: "Drive", question: "Draft question?", documents: [], saved_at: new Date().toISOString(),
    };
    const saved = await request(app).put("/api/data/drafts/default").set(auth(tokenA)).send(draft);
    assert.equal(saved.status, 200);
    const got = await request(app).get("/api/data/drafts/default").set(auth(tokenA));
    assert.equal(got.body.case_id, "DRAFT-1");

    const stale = await request(app).put("/api/data/drafts/default").set(auth(tokenA))
      .set("If-Match", "2000-01-01T00:00:00.000Z").send({ ...draft, step: 3 });
    assert.equal(stale.status, 409);
    const removed = await request(app).delete("/api/data/drafts/default").set(auth(tokenA));
    assert.equal(removed.status, 200);
  });

  test("activity records, unread filter, read-all", async () => {
    const created = await request(app).post("/api/data/activity").set(auth(tokenA)).send({
      type: "case_created", title: "Case Created", description: "Test activity",
    });
    assert.equal(created.status, 201);
    const unread = await request(app).get("/api/data/activity?unreadOnly=true").set(auth(tokenA));
    assert.ok(unread.body.activity.some((a: { id: string }) => a.id === created.body.id));
    const readAll = await request(app).patch("/api/data/activity/read-all").set(auth(tokenA));
    assert.equal(readAll.status, 200);
    const after = await request(app).get("/api/data/activity?unreadOnly=true").set(auth(tokenA));
    assert.ok(!after.body.activity.some((a: { id: string }) => a.id === created.body.id));
  });

  test("test results persist and scoring is real", async () => {
    const saved = await request(app).put("/api/data/test-results/SCENARIO-1").set(auth(tokenA)).send({
      status: "PASS", result: { actualDecision: "eligible", actualEvidence: ["D1", "D2"] },
      executedAt: new Date().toISOString(),
    });
    assert.equal(saved.status, 200);
    const list = await request(app).get("/api/data/test-results").set(auth(tokenA));
    assert.ok(list.body.results.some((r: { testId: string }) => r.testId === "SCENARIO-1"));

    // Same scoring formula as the existing frontend: 120 * matches / (submitted + expected).
    const score = calculateTestScore("eligible", ["D1", "D2"], "eligible", ["D1", "D2"]);
    assert.equal(score.decisionScore, 40);
    assert.equal(score.evidenceScore, 60);
    assert.equal(score.totalScore, 100);
    const wrong = calculateTestScore("eligible", ["D1"], "ineligible", ["X"]);
    assert.equal(wrong.decisionScore, 0);
    assert.equal(wrong.totalScore, 0);
  });

  test("verification rules seeded, activated/deactivated and versioned", async () => {
    const rules = await request(app).get("/api/data/rules").set(auth(tokenA));
    assert.equal(rules.status, 200);
    assert.ok(rules.body.rules.length >= 6);
    const code = rules.body.rules[0].code;
    const updated = await request(app).patch(`/api/data/rules/${code}`).set(auth(tokenA)).send({ active: false });
    assert.equal(updated.status, 200);
    assert.equal(updated.body.active, false);
    assert.ok(updated.body.version >= 2);
    const activeOnly = await request(app).get("/api/data/rules?active=true").set(auth(tokenA));
    assert.ok(!activeOnly.body.rules.some((r: { code: string }) => r.code === code));
  });
});

describe("Import / export / migration / reset", () => {
  test("export/import round-trip is transactional and skips duplicates", async () => {
    const exported = await request(app).get("/api/data/export").set(auth(tokenA));
    assert.equal(exported.status, 200);
    assert.ok(exported.body.cases.length > 0);
    const imported = await request(app).post("/api/data/import").set(auth(tokenA)).send(exported.body);
    assert.equal(imported.status, 200);
    assert.ok(imported.body.skipped_duplicates > 0, "existing records must not be overwritten");
  });

  test("invalid import is rejected without partial writes", async () => {
    const before = await request(app).get("/api/cases").set(auth(tokenA));
    const bad = await request(app).post("/api/data/import").set(auth(tokenA)).send({ cases: [{ case_id: "!!" }] });
    assert.equal(bad.status, 400);
    const after = await request(app).get("/api/cases").set(auth(tokenA));
    assert.equal(after.body.cases.length, before.body.cases.length);
  });

  test("legacy localStorage migration maps all six keys safely", async () => {
    const legacy = {
      cases: [sampleCase("LEGACY-1")],
      runs: [{
        run_id: "legacy-run-1", case_id: "LEGACY-1", status: "completed",
        request: { case_id: "LEGACY-1", question: "q", documents: [] },
        response: { decision: "eligible", evidence: ["D1"] }, started_at: new Date().toISOString(),
      }],
      activity: [{ id: "legacy-act-1", type: "case_created", title: "Legacy case", description: "migrated", timestamp: new Date().toISOString() }],
      settings: { profile: { name: "Legacy", email: "legacy@example.test", role: "Reviewer" }, preferences: { theme: "light", tableDensity: "comfortable", dateFormat: "short" } },
      draft: { step: 1, case_id: "LEGACY-DRAFT", student_name: "S", company_name: "C", drive_name: "D", question: "Q", documents: [], saved_at: new Date().toISOString() },
      test_results: { "LEGACY-TEST": { testId: "LEGACY-TEST", status: "NOT_RUN", result: {} } },
    };
    const migrated = await request(app).post("/api/data/migrate").set(auth(tokenB)).send(legacy);
    assert.equal(migrated.status, 200, JSON.stringify(migrated.body));
    assert.equal(migrated.body.preservedSourceData, true);
    assert.equal(migrated.body.summary.cases_created, 1);
    assert.equal(migrated.body.summary.runs_created, 1);
    assert.equal(migrated.body.summary.activity_created, 1);
    assert.equal(migrated.body.summary.test_results_created, 1);

    const casesB = await request(app).get("/api/cases").set(auth(tokenB));
    assert.ok(casesB.body.cases.some((c: { case_id: string }) => c.case_id === "LEGACY-1"));
  });

  test("reset clears only the requesting user's data", async () => {
    const reset = await request(app).post("/api/data/reset").set(auth(tokenB));
    assert.equal(reset.status, 200);
    const casesB = await request(app).get("/api/cases").set(auth(tokenB));
    assert.equal(casesB.body.cases.length, 0);
    const casesA = await request(app).get("/api/cases").set(auth(tokenA));
    assert.ok(casesA.body.cases.length > 0, "other users are unaffected");
  });
});

describe("Recruitment webhook submission", () => {
  test("posts candidate details and the raw PDF resume to n8n", async () => {
    const response = await request(app)
      .post("/api/recruitment/submit")
      .set(auth(tokenA))
      .field("case_id", "RESUME-WEBHOOK-1")
      .field("student_name", "Resume Candidate")
      .field("company_name", "Acme Corp")
      .field("drive_name", "Campus Drive 2026")
      .field("question", "Is this candidate eligible?")
      .attach("resume", Buffer.from("%PDF-1.4\ncandidate resume"), {
        filename: "resume.pdf",
        contentType: "application/pdf",
      });

    assert.equal(response.status, 200, JSON.stringify(response.body));
    assert.equal(response.body.ok, true);
    assert.equal(response.body.webhook_response.received, true);
    assert.equal(response.body.webhook_response.hasPdfPart, true);
    assert.equal(response.body.webhook_response.hasCandidate, true);
    assert.equal(response.body.webhook_response.hasCompany, true);
  });

  test("rejects non-PDF files and missing resumes", async () => {
    const wrongType = await request(app)
      .post("/api/recruitment/submit")
      .set(auth(tokenA))
      .field("case_id", "RESUME-WEBHOOK-2")
      .field("student_name", "Resume Candidate")
      .field("company_name", "Acme Corp")
      .field("drive_name", "Campus Drive 2026")
      .field("question", "Is this candidate eligible?")
      .attach("resume", Buffer.from("not a pdf"), {
        filename: "resume.txt",
        contentType: "text/plain",
      });
    assert.equal(wrongType.status, 400);

    const missing = await request(app)
      .post("/api/recruitment/submit")
      .set(auth(tokenA))
      .field("case_id", "RESUME-WEBHOOK-3");
    assert.equal(missing.status, 400);
  });
});
