import type { Decision } from "@/types";

export interface ScoreBreakdown {
  matchingCount: number;
  submittedCount: number;
  expectedCount: number;
  evidenceScore: number;
  decisionScore: number;
  totalScore: number;
}

export function calculateTestScore(
  expectedDecision: Decision,
  expectedEvidence: string[],
  actualDecision: string | undefined,
  actualEvidence: string[] | undefined
): ScoreBreakdown {
  const expectedSet = new Set(expectedEvidence.map((e) => e.trim()));
  const submittedUnique = Array.from(
    new Set((actualEvidence ?? []).map((e) => e.trim()).filter(Boolean))
  );

  let matchingCount = 0;
  for (const id of submittedUnique) {
    if (expectedSet.has(id)) {
      matchingCount += 1;
    }
  }

  const submittedCount = submittedUnique.length;
  const expectedCount = expectedSet.size;
  const denominator = submittedCount + expectedCount;

  const rawEvidenceScore =
    denominator > 0 ? (120 * matchingCount) / denominator : 0;
  const evidenceScore = Math.round(rawEvidenceScore * 100) / 100;
  const decisionScore = actualDecision === expectedDecision ? 40 : 0;
  const totalScore = Math.round((decisionScore + evidenceScore) * 100) / 100;

  return {
    matchingCount,
    submittedCount,
    expectedCount,
    evidenceScore,
    decisionScore,
    totalScore,
  };
}
