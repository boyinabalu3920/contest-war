import bcrypt from "bcryptjs";
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

const RULES = [
  {
    code: "final_policy_precedence",
    title: "Final policy replaces draft",
    body: "When a Final Policy exists, any earlier Draft Policy is superseded and must not override the approved criteria.",
    badge: "Precedence",
    category: "policy",
  },
  {
    code: "official_correction",
    title: "Official correction replaces earlier record",
    body: "An Official Correction supersedes the record it corrects. Superseded records remain stored, visible, and sendable for full auditability.",
    badge: "Audit Trail",
    category: "evidence",
  },
  {
    code: "proven_disqualifier",
    title: "A proven disqualifier is enough for INELIGIBLE",
    body: "If an active, authoritative policy and an official record prove a hard disqualifier, the decision is ineligible even if other facts are missing.",
    badge: "Disqualifier",
    category: "decision",
  },
  {
    code: "missing_or_conflict",
    title: "Missing evidence or conflicts → INSUFFICIENT INFORMATION",
    body: "When required evidence is missing or two equal-authority active records conflict, the decision must be insufficient_info unless a separate proven disqualifier exists.",
    badge: "Conservative",
    category: "decision",
  },
  {
    code: "max_evidence",
    title: "Maximum 5 distinct evidence IDs",
    body: "Responses must cite between 1 and 5 distinct document IDs. Every cited ID must match a document submitted in the request payload.",
    badge: "Hard Limit",
    category: "schema",
  },
  {
    code: "minimal_evidence",
    title: "Choose the smallest evidence set",
    body: "Select the minimal set of authoritative documents necessary to prove the decision. Duplicate IDs and unknown IDs invalidate the response.",
    badge: "Scoring",
    category: "schema",
  },
];

async function main() {
  const email = (process.env.BOOTSTRAP_EMAIL ?? "local@contextwar.local").trim().toLowerCase();
  let user = await prisma.user.findUnique({ where: { email } });
  if (!user) {
    user = await prisma.user.create({
      data: {
        email,
        name: process.env.BOOTSTRAP_NAME ?? "Placement Coordinator",
        passwordHash: await bcrypt.hash(process.env.BOOTSTRAP_PASSWORD ?? "change-me-locally", 12),
        role: "REVIEWER",
      },
    });
  }

  for (const rule of RULES) {
    await prisma.verificationRule.upsert({
      where: { userId_code: { userId: user.id, code: rule.code } },
      create: { ...rule, userId: user.id, active: true },
      update: { title: rule.title, body: rule.body, badge: rule.badge, category: rule.category },
    });
  }

  console.log(`Seeded bootstrap user ${email} and ${RULES.length} verification rules.`);
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
