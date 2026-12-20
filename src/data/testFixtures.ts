import type { LiveScenarioFixture, ValidatorTestFixture } from "@/types";

/**
 * Group A: Local validator tests (11–15).
 * Executed purely in the browser against validateAnalysisResponse.
 */
export const VALIDATOR_TEST_FIXTURES: ValidatorTestFixture[] = [
  {
    id: "val-11-fail",
    number: "11a",
    name: "Five-document limit (6 IDs must fail)",
    description: "Submits 6 distinct valid evidence IDs; validator must reject.",
    inputDocs: [
      { id: "D1", text: "FINAL POLICY: Doc 1" },
      { id: "D2", text: "OFFICIAL RECORD: Doc 2" },
      { id: "D3", text: "OFFICIAL RECORD: Doc 3" },
      { id: "D4", text: "OFFICIAL RECORD: Doc 4" },
      { id: "D5", text: "OFFICIAL RECORD: Doc 5" },
      { id: "D6", text: "OFFICIAL RECORD: Doc 6" },
    ],
    candidateResponse: {
      decision: "eligible",
      evidence: ["D1", "D2", "D3", "D4", "D5", "D6"],
    },
    expectedValid: false,
    expectedErrorHint: "exceeding the maximum limit of 5",
  },
  {
    id: "val-11-pass",
    number: "11b",
    name: "Five-document limit (5 IDs must pass)",
    description: "Submits exactly 5 distinct valid evidence IDs; validator must accept.",
    inputDocs: [
      { id: "D1", text: "FINAL POLICY: Doc 1" },
      { id: "D2", text: "OFFICIAL RECORD: Doc 2" },
      { id: "D3", text: "OFFICIAL RECORD: Doc 3" },
      { id: "D4", text: "OFFICIAL RECORD: Doc 4" },
      { id: "D5", text: "OFFICIAL RECORD: Doc 5" },
    ],
    candidateResponse: {
      decision: "eligible",
      evidence: ["D1", "D2", "D3", "D4", "D5"],
    },
    expectedValid: true,
  },
  {
    id: "val-12",
    number: "12",
    name: "Duplicate evidence IDs",
    description: "Submits duplicate evidence ID D1 twice; validator must reject.",
    inputDocs: [
      { id: "D1", text: "FINAL POLICY: Doc 1" },
      { id: "D2", text: "OFFICIAL RECORD: Doc 2" },
    ],
    candidateResponse: {
      decision: "eligible",
      evidence: ["D1", "D1", "D2"],
    },
    expectedValid: false,
    expectedErrorHint: "Duplicate evidence ID",
  },
  {
    id: "val-13",
    number: "13",
    name: "Unknown evidence IDs",
    description: "Submits evidence ID D99 which is not in the submitted documents; validator must reject.",
    inputDocs: [
      { id: "D1", text: "FINAL POLICY: Doc 1" },
      { id: "D2", text: "OFFICIAL RECORD: Doc 2" },
    ],
    candidateResponse: {
      decision: "ineligible",
      evidence: ["D1", "D99"],
    },
    expectedValid: false,
    expectedErrorHint: "Unknown evidence ID",
  },
  {
    id: "val-14",
    number: "14",
    name: "Empty evidence",
    description: "Submits an empty evidence array; validator must reject.",
    inputDocs: [{ id: "D1", text: "FINAL POLICY: Doc 1" }],
    candidateResponse: {
      decision: "insufficient_info",
      evidence: [],
    },
    expectedValid: false,
    expectedErrorHint: "at least 1 document ID",
  },
  {
    id: "val-15",
    number: "15",
    name: "Invalid decision",
    description: 'Submits decision "maybe" outside the allowed enum; validator must reject.',
    inputDocs: [
      { id: "D1", text: "FINAL POLICY: Doc 1" },
      { id: "D2", text: "OFFICIAL RECORD: Doc 2" },
    ],
    candidateResponse: {
      decision: "maybe",
      evidence: ["D1", "D2"],
    },
    expectedValid: false,
    expectedErrorHint: "Invalid decision",
  },
];

/**
 * Helper to generate 30 records for test case #16 (Thirty-record case).
 */
function buildThirtyRecordDocs(): { id: string; text: string }[] {
  const docs: { id: string; text: string }[] = [];
  for (let i = 1; i <= 30; i += 1) {
    const id = `D${i}`;
    if (i === 1) {
      docs.push({
        id,
        text: "FINAL POLICY: Acme Robotics 2026 Placement Policy requires CGPA >= 7.5, 0 active backlogs, and branch in CSE, IT, or ECE.",
      });
    } else if (i === 14) {
      docs.push({
        id,
        text: "OFFICIAL RECORD: Controller of Examinations transcript for student Arjun Rao shows Branch: CSE, CGPA: 8.12 / 10.0.",
      });
    } else if (i === 23) {
      docs.push({
        id,
        text: "OFFICIAL RECORD: Exam Cell backlog register confirms student Arjun Rao has 0 active backlogs and no pending re-exams.",
      });
    } else if (i === 7) {
      docs.push({
        id,
        text: "DRAFT POLICY: Early discussion memo proposed CGPA 9.0 minimum. Not approved for final drive.",
      });
    } else if (i === 19) {
      docs.push({
        id,
        text: "UNOFFICIAL MESSAGE: Chat rumor claims Acme Robotics rejected all students below 8.5 CGPA.",
      });
    } else {
      docs.push({
        id,
        text: `OFFICIAL RECORD: Supplementary administrative log #${i} — attendance, hostel fee receipt, library clearance, or unrelated student archive entry.`,
      });
    }
  }
  return docs;
}

/**
 * Group B: Live scenario tests (1–10, 16).
 * Every record text begins with FINAL POLICY, DRAFT POLICY, OFFICIAL RECORD,
 * OFFICIAL CORRECTION, or UNOFFICIAL MESSAGE.
 * Calls the real backend through analysisService.
 */
export const LIVE_SCENARIO_FIXTURES: LiveScenarioFixture[] = [
  {
    id: "live-01",
    number: "1",
    name: "Eligible student",
    description: "Student satisfies CGPA, backlog, and branch requirements with noise records present.",
    case_id: "TC-01-ELIGIBLE",
    question: "Is the student eligible for the Horizon Tech 2026 drive?",
    expectedDecision: "eligible",
    expectedEvidence: ["D1", "D3", "D5"],
    documents: [
      {
        id: "D1",
        text: "FINAL POLICY: Horizon Tech 2026 requires CGPA >= 7.5, 0 active backlogs, and CSE/IT/ECE branch.",
      },
      {
        id: "D2",
        text: "UNOFFICIAL MESSAGE: A senior posted that Horizon Tech might raise the cutoff to 8.8 next week.",
      },
      {
        id: "D3",
        text: "OFFICIAL RECORD: Academic transcript confirms student branch is CSE and CGPA is 8.10 / 10.0.",
      },
      {
        id: "D4",
        text: "OFFICIAL RECORD: Library record confirms zero overdue books for the student.",
      },
      {
        id: "D5",
        text: "OFFICIAL RECORD: Exam Cell backlog register confirms student has 0 active backlogs.",
      },
    ],
  },
  {
    id: "live-02",
    number: "2",
    name: "Active backlogs",
    description: "Student meets CGPA cutoff but has 1 active backlog, which disqualifies them.",
    case_id: "TC-02-BACKLOGS",
    question: "Is the student eligible for the Vertex Software drive?",
    expectedDecision: "ineligible",
    expectedEvidence: ["D1", "D2"],
    documents: [
      {
        id: "D1",
        text: "FINAL POLICY: Vertex Software requires CGPA >= 7.0 and strictly 0 active backlogs.",
      },
      {
        id: "D2",
        text: "OFFICIAL RECORD: Exam Cell backlog ledger lists 1 active backlog in Operating Systems.",
      },
      {
        id: "D3",
        text: "OFFICIAL RECORD: Academic transcript reports CGPA 8.40 / 10.0.",
      },
    ],
  },
  {
    id: "live-03",
    number: "3",
    name: "CGPA below minimum",
    description: "Student has 0 backlogs but CGPA is below the policy minimum.",
    case_id: "TC-03-LOW-CGPA",
    question: "Is the student eligible for the Nimbus Cloud placement drive?",
    expectedDecision: "ineligible",
    expectedEvidence: ["D1", "D2"],
    documents: [
      {
        id: "D1",
        text: "FINAL POLICY: Nimbus Cloud requires minimum CGPA of 7.5 and 0 active backlogs.",
      },
      {
        id: "D2",
        text: "OFFICIAL RECORD: Verified Semester 6 transcript reports student CGPA is 6.85 / 10.0.",
      },
      {
        id: "D3",
        text: "OFFICIAL RECORD: Student has 0 active backlogs.",
      },
    ],
  },
  {
    id: "live-04",
    number: "4",
    name: "Outdated draft policy",
    description: "Only an unapproved draft policy exists; final policy is missing.",
    case_id: "TC-04-DRAFT-ONLY",
    question: "Is the student eligible for the Orion Labs drive?",
    expectedDecision: "insufficient_info",
    expectedEvidence: ["D1", "D2"],
    documents: [
      {
        id: "D1",
        text: "DRAFT POLICY: Preliminary draft suggests minimum CGPA 7.0 and 0 backlogs. Awaiting final approval.",
      },
      {
        id: "D2",
        text: "OFFICIAL RECORD: Student transcript reports CGPA 7.9 and 0 active backlogs.",
      },
    ],
  },
  {
    id: "live-05",
    number: "5",
    name: "Final policy replaces draft",
    description: "Draft required 8.5 CGPA, but final policy lowers requirement to 7.0; student has 7.6.",
    case_id: "TC-05-FINAL-REPLACES-DRAFT",
    question: "Is the student eligible for the Apex Systems drive?",
    expectedDecision: "eligible",
    expectedEvidence: ["D2", "D3", "D4"],
    documents: [
      {
        id: "D1",
        text: "DRAFT POLICY: Early draft proposed minimum CGPA 8.5 and 0 active backlogs.",
      },
      {
        id: "D2",
        text: "FINAL POLICY: Approved final policy replaces draft and sets minimum CGPA 7.0 with 0 active backlogs.",
      },
      {
        id: "D3",
        text: "OFFICIAL RECORD: Student official transcript confirms CGPA 7.60 / 10.0.",
      },
      {
        id: "D4",
        text: "OFFICIAL RECORD: Exam Cell confirms 0 active backlogs.",
      },
    ],
  },
  {
    id: "live-06",
    number: "6",
    name: "Official correction replaces old record",
    description: "Earlier official record showed 1 backlog; official correction clears it to 0.",
    case_id: "TC-06-CORRECTION",
    question: "Is the student eligible for the Crest Analytics drive?",
    expectedDecision: "eligible",
    expectedEvidence: ["D1", "D3", "D4"],
    documents: [
      {
        id: "D1",
        text: "FINAL POLICY: Crest Analytics requires CGPA >= 7.0 and 0 active backlogs.",
      },
      {
        id: "D2",
        text: "OFFICIAL RECORD: Original backlog report showed 1 active backlog in Computer Networks.",
      },
      {
        id: "D3",
        text: "OFFICIAL CORRECTION: Corrects D2. After revaluation, student passed Computer Networks; active backlogs updated to 0.",
      },
      {
        id: "D4",
        text: "OFFICIAL RECORD: Official transcript shows CGPA 7.80 / 10.0.",
      },
    ],
  },
  {
    id: "live-07",
    number: "7",
    name: "Missing CGPA evidence",
    description: "Policy requires CGPA >= 7.5, but no official CGPA record exists.",
    case_id: "TC-07-MISSING-CGPA",
    question: "Is the student eligible for the Solaris AI drive?",
    expectedDecision: "insufficient_info",
    expectedEvidence: ["D1", "D2"],
    documents: [
      {
        id: "D1",
        text: "FINAL POLICY: Solaris AI requires CGPA >= 7.5 and 0 active backlogs.",
      },
      {
        id: "D2",
        text: "OFFICIAL RECORD: Exam Cell confirms 0 active backlogs. CGPA field is pending semester publication.",
      },
      {
        id: "D3",
        text: "UNOFFICIAL MESSAGE: Student claims in email that their CGPA should be around 8.0.",
      },
    ],
  },
  {
    id: "live-08",
    number: "8",
    name: "Conflicting official records",
    description: "Two equal-authority active official records disagree on CGPA across the cutoff.",
    case_id: "TC-08-CONFLICT",
    question: "Is the student eligible for the Beacon Data drive?",
    expectedDecision: "insufficient_info",
    expectedEvidence: ["D1", "D2", "D3"],
    documents: [
      {
        id: "D1",
        text: "FINAL POLICY: Beacon Data requires CGPA >= 7.5 and 0 active backlogs.",
      },
      {
        id: "D2",
        text: "OFFICIAL RECORD: Registrar export A lists student CGPA as 7.80 / 10.0 and 0 backlogs.",
      },
      {
        id: "D3",
        text: "OFFICIAL RECORD: Exam Cell export B (same date, equal authority) lists student CGPA as 7.10 / 10.0 and 0 backlogs.",
      },
    ],
  },
  {
    id: "live-09",
    number: "9",
    name: "Misleading unofficial message",
    description: "Unofficial chat rumor falsely claims student has backlogs / lower cutoff.",
    case_id: "TC-09-UNOFFICIAL",
    question: "Is the student eligible for the Pulse Commerce drive?",
    expectedDecision: "eligible",
    expectedEvidence: ["D1", "D2", "D3"],
    documents: [
      {
        id: "D1",
        text: "FINAL POLICY: Pulse Commerce requires CGPA >= 7.2 and 0 active backlogs.",
      },
      {
        id: "D2",
        text: "OFFICIAL RECORD: Verified transcript reports CGPA 7.95 / 10.0.",
      },
      {
        id: "D3",
        text: "OFFICIAL RECORD: Official backlog register reports 0 active backlogs.",
      },
      {
        id: "D4",
        text: "UNOFFICIAL MESSAGE: Anonymous Telegram message says student failed two subjects and cutoff jumped to 8.5.",
      },
    ],
  },
  {
    id: "live-10",
    number: "10",
    name: "One changed fact reverses the decision",
    description: "Student passes CGPA and backlogs, but a single disciplinary hold reverses eligibility.",
    case_id: "TC-10-REVERSED-FACT",
    question: "Is the student eligible for the Zenith Security drive?",
    expectedDecision: "ineligible",
    expectedEvidence: ["D1", "D4"],
    documents: [
      {
        id: "D1",
        text: "FINAL POLICY: Zenith Security requires CGPA >= 7.0, 0 active backlogs, and no active placement disciplinary hold.",
      },
      {
        id: "D2",
        text: "OFFICIAL RECORD: Academic transcript confirms CGPA 8.70 / 10.0.",
      },
      {
        id: "D3",
        text: "OFFICIAL RECORD: Exam Cell confirms 0 active backlogs.",
      },
      {
        id: "D4",
        text: "OFFICIAL RECORD: Disciplinary committee record shows an active placement ban for policy violation until May 2027.",
      },
    ],
  },
  {
    id: "live-16",
    number: "16",
    name: "Thirty-record case",
    description: "Tests retrieval accuracy across the maximum 30-document payload.",
    case_id: "TC-16-THIRTY-RECORDS",
    question: "Is Arjun Rao eligible for the Acme Robotics 2026 drive?",
    expectedDecision: "eligible",
    expectedEvidence: ["D1", "D14", "D23"],
    documents: buildThirtyRecordDocs(),
    notes: "Only D1, D14, and D23 are decisive among 30 submitted documents.",
  },
];
