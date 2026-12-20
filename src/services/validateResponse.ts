import {
  type Decision,
  MAX_EVIDENCE_ITEMS,
  type ValidationResult,
} from "@/types";

const VALID_DECISIONS = new Set<Decision>([
  "eligible",
  "ineligible",
  "insufficient_info",
]);

type DocIdInput = string | { id: string };

export function validateAnalysisResponse(
  response: unknown,
  inputDocs: DocIdInput[]
): ValidationResult {
  const errors: string[] = [];

  if (response === null || typeof response !== "object" || Array.isArray(response)) {
    return {
      valid: false,
      errors: ["Response must be a JSON object."],
    };
  }

  const record = response as Record<string, unknown>;

  // 1. Validate decision
  if (typeof record.decision !== "string") {
    errors.push(
      `Missing or non-string "decision" field. Expected one of: eligible, ineligible, insufficient_info.`
    );
  } else if (!VALID_DECISIONS.has(record.decision as Decision)) {
    errors.push(
      `Invalid decision "${record.decision}". Must be one of: eligible, ineligible, insufficient_info.`
    );
  }

  // 2. Validate evidence array
  const validDocIds = new Set(
    inputDocs.map((d) => (typeof d === "string" ? d.trim() : d.id.trim()))
  );

  if (!Array.isArray(record.evidence)) {
    errors.push(`Missing or non-array "evidence" field.`);
  } else {
    const evidence = record.evidence as unknown[];

    if (evidence.length === 0) {
      errors.push("Evidence array must contain at least 1 document ID.");
    } else if (evidence.length > MAX_EVIDENCE_ITEMS) {
      errors.push(
        `Evidence array contains ${evidence.length} items, exceeding the maximum limit of ${MAX_EVIDENCE_ITEMS}.`
      );
    }

    const seen = new Set<string>();
    evidence.forEach((item, index) => {
      if (typeof item !== "string") {
        errors.push(`Evidence item at index ${index} must be a string.`);
        return;
      }
      const trimmed = item.trim();
      if (!trimmed) {
        errors.push(`Evidence item at index ${index} is empty.`);
        return;
      }
      if (seen.has(trimmed)) {
        errors.push(`Duplicate evidence ID "${trimmed}" is not allowed.`);
      } else {
        seen.add(trimmed);
      }
      if (!validDocIds.has(trimmed)) {
        errors.push(
          `Unknown evidence ID "${trimmed}" does not exist in submitted documents.`
        );
      }
    });
  }

  // 3. Validate optional explanations map
  if (record.explanations !== undefined) {
    if (
      record.explanations === null ||
      typeof record.explanations !== "object" ||
      Array.isArray(record.explanations)
    ) {
      errors.push(
        `Optional "explanations" field must be an object mapping document IDs to strings.`
      );
    } else {
      for (const [key, value] of Object.entries(
        record.explanations as Record<string, unknown>
      )) {
        if (typeof value !== "string") {
          errors.push(`Explanation for "${key}" must be a string.`);
        }
      }
    }
  }

  return {
    valid: errors.length === 0,
    errors,
  };
}
