import path from "node:path";
import dotenv from "dotenv";
import { z } from "zod";

// Resolve .env from the project root both in dev (src/config) and built (dist/src/config) layouts.
dotenv.config({ path: path.resolve(process.cwd(), ".env") });
dotenv.config({ path: path.resolve(__dirname, "../../.env") });

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().positive().default(4000),
  CORS_ORIGIN: z.string().default("http://localhost:3000"),
  DATABASE_URL: z.string().min(1, "DATABASE_URL is required"),
  JWT_SECRET: z.string().min(16, "JWT_SECRET must be at least 16 characters"),
  JWT_EXPIRES_IN: z.string().default("7d"),
  N8N_URL: z.string().default(""),
  N8N_API_KEY: z.string().default(""),
  N8N_TIMEOUT_MS: z.coerce.number().int().positive().default(25000),
  N8N_MAX_RETRIES: z.coerce.number().int().min(0).max(3).default(1),
  // Separate webhook for candidate resume submission (distinct from eligibility analysis).
  RECRUITMENT_WEBHOOK_URL: z
    .string()
    .default("http://localhost:5678/webhook-test/Recruitment-Agent"),
  UPLOAD_DIR: z.string().default("./storage/uploads"),
  MAX_UPLOAD_BYTES: z.coerce.number().int().positive().default(5242880),
  BOOTSTRAP_EMAIL: z.string().email().default("local@contextwar.local"),
  BOOTSTRAP_PASSWORD: z.string().min(8).default("change-me-locally"),
  BOOTSTRAP_NAME: z.string().default("Placement Coordinator"),
});

const parsed = envSchema.safeParse(process.env);
if (!parsed.success) {
  const details = parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ");
  throw new Error(`Invalid backend environment configuration: ${details}`);
}

export const env = parsed.data;
export const isProduction = env.NODE_ENV === "production";
